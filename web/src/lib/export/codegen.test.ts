import { describe, expect, it } from 'vitest';
import type { MachineDocument } from '../editor/document.ts';
import { generate, LANGUAGES } from './codegen.ts';
import { highlight } from './highlight.ts';
import { EXAMPLES, buildExample } from '../examples/examples.ts';
import { ignoreMissing, modelOf, runModel, samplesOf, symbolsOf } from './model.ts';
import type { ExportModel } from './model.ts';
import { camelName, snakeName, stateIdents, symbolIdents } from './names.ts';
import { allWords, awkward, checkout, endsWith01, load, typeErrors, words } from './testing.ts';

const modelFrom = (doc: MachineDocument): ExportModel => {
	const outcome = modelOf(doc);
	if (!outcome.ok) throw new Error(outcome.key);
	return outcome.model;
};

describe('modelOf', () => {
	it('reads a complete DFSM into a table', () => {
		const model = modelFrom(endsWith01());
		expect(model.complete).toBe(true);
		expect(model.charSymbols).toBe(true);
		expect(model.delta).toEqual([
			[1, 0],
			[1, 2],
			[1, 0]
		]);
	});

	it('marks the missing transitions of a partial DFSM', () => {
		const model = modelFrom(checkout());
		expect(model.complete).toBe(false);
		expect(model.charSymbols).toBe(false);
		expect(model.delta[2]).toEqual([-1, -1, -1, -1]);
	});

	it('refuses what is not a DFSM with a start state', () => {
		const doc = endsWith01();
		expect(modelOf({ ...doc, kind: 'ndfsm' })).toEqual({
			ok: false,
			key: 'export.reason_needs_dfsm'
		});
		expect(modelOf({ ...doc, start: null })).toMatchObject({ key: 'export.reason_no_start' });
		expect(modelOf({ ...doc, states: [] })).toMatchObject({ key: 'export.reason_empty' });
		expect(modelOf({ ...doc, alphabet: [] })).toMatchObject({ key: 'export.reason_no_alphabet' });
		const epsilon = { ...doc, transitions: [...doc.transitions, { from: 0, on: null, to: 1 }] };
		expect(modelOf(epsilon)).toMatchObject({ key: 'export.reason_needs_dfsm' });
	});
});

describe('runModel', () => {
	it('stops at a symbol that is not in the alphabet, and at a missing transition', () => {
		const model = modelFrom(checkout());
		expect(runModel(model, 'SUBMIT PAY_SUCCESS')).toEqual({
			path: [0, 1, 2],
			accepted: true,
			stop: null
		});
		expect(runModel(model, 'SUBMIT CANCEL').stop).toEqual({
			kind: 'unknown_symbol',
			at: 1,
			symbol: 'CANCEL'
		});
		expect(runModel(model, 'PAY_SUCCESS').stop).toEqual({
			kind: 'missing',
			at: 0,
			symbol: 'PAY_SUCCESS'
		});
	});

	it('reads one character per symbol when every symbol is one character', () => {
		const model = modelFrom(awkward());
		expect(symbolsOf(model, 'é😀')).toEqual(['é', '😀']);
	});
});

describe('samplesOf', () => {
	it.each([endsWith01, checkout, awkward])(
		'gives strings that the machine really accepts and rejects',
		(make) => {
			const model = modelFrom(make());
			const { accepted, rejected } = samplesOf(model);
			const text = (w: readonly string[]) => w.join(model.charSymbols ? '' : ' ');
			expect(accepted.length).toBeGreaterThan(0);
			expect(rejected.length).toBeGreaterThan(0);
			for (const w of accepted) expect(runModel(model, text(w)).accepted).toBe(true);
			for (const w of rejected) expect(runModel(model, text(w)).accepted).toBe(false);
		}
	);
});

describe('the TypeScript file', () => {
	it.each([
		['complete', endsWith01, 7],
		['partial, symbols of words', checkout, 4],
		['awkward names', awkward, 4]
	])(
		'type-checks strictly and agrees with the machine on every short string (%s)',
		(_, make, max) => {
			const model = modelFrom(make());
			const file = generate(model, 'ts', words, { link: 'https://tebea.example/sandbox#m1=abc' });
			expect(typeErrors(file.code)).toEqual([]);
			const { accepts, transition } = load(file.code) as unknown as {
				accepts: (input: string | string[]) => boolean;
				transition: (state: string, symbol: string) => string | null;
			};
			for (const w of allWords(model.alphabet, max)) {
				const expected = runModel(model, model.charSymbols ? w.join('') : w.join(' ')).accepted;
				expect(accepts(model.charSymbols ? w.join('') : w)).toBe(expected);
			}
			model.delta.forEach((row, i) =>
				row.forEach((to, j) =>
					expect(transition(model.states[i]!.name, model.alphabet[j]!)).toBe(
						to === -1 ? null : model.states[to]!.name
					)
				)
			);
			// A symbol that is not in the alphabet is refused, never read as another one.
			if (model.charSymbols) expect(accepts('x')).toBe(false);
		}
	);

	it('is total for a complete machine and nullable for a partial one', () => {
		expect(generate(modelFrom(endsWith01()), 'ts', words).code).toContain(
			'transition(state: State, symbol: Sym): State {'
		);
		expect(generate(modelFrom(checkout()), 'ts', words).code).toContain(
			'transition(state: State, symbol: Sym): State | null {'
		);
	});

	it('writes the link back to the diagram in the first lines', () => {
		const file = generate(modelFrom(endsWith01()), 'ts', words, {
			link: 'https://x/sandbox#m1=abc'
		});
		expect(file.name).toBe('berakhiran01.ts');
		expect(file.code.split('\n').slice(0, 3).join('\n')).toContain('https://x/sandbox#m1=abc');
	});
});

describe('the other languages', () => {
	it('writes an exhaustive Rust match with no catch-all for a complete machine', () => {
		const { name, code } = generate(modelFrom(endsWith01()), 'rust', words, { checks: true });
		expect(name).toBe('berakhiran_01.rs');
		expect(code).toContain('pub const fn transition(state: State, symbol: Symbol) -> State {');
		expect(code).toContain('(State::Q0, Symbol::D0) => State::Q1,');
		expect(code).not.toContain('_ => None,\n    }\n}');
		expect(code).toContain('assert!(accepts("01"));');
	});

	it('writes Option and a catch-all for a partial Rust machine', () => {
		const { code } = generate(modelFrom(checkout()), 'rust', words);
		expect(code).toContain('-> Option<State> {');
		expect(code).toContain('(State::Idle, Symbol::Submit) => Some(State::Pending),');
		expect(code).toContain(
			"pub fn accepts<'a>(symbols: impl IntoIterator<Item = &'a str>) -> bool {"
		);
	});

	it('writes a Python table, with asserts of the samples', () => {
		const { name, code } = generate(modelFrom(endsWith01()), 'python', words, { checks: true });
		expect(name).toBe('berakhiran_01.py');
		expect(code).toContain('("q0", "0"): "q1",');
		expect(code).toContain('    assert accepts("01")');
		expect(code).not.toContain('Optional');
	});

	it('writes a constexpr C++ table checked at compile time', () => {
		const { name, code } = generate(modelFrom(endsWith01()), 'cpp', words, { checks: true });
		expect(name).toBe('berakhiran_01.hpp');
		expect(code).toContain('namespace berakhiran_01 {');
		expect(code).toContain('static_assert(accepts("01"));');
		expect(code).toContain('{{State::Q1, State::Q0}}, /* q0 */');
	});

	it('reads non-ASCII symbols in C++ as a list, never byte by byte', () => {
		const { code } = generate(modelFrom(awkward()), 'cpp', words, { checks: true });
		expect(code).toContain(
			'constexpr bool accepts(std::initializer_list<std::string_view> symbols) {'
		);
		expect(code).not.toContain('case ');
	});

	it('never lets a name close a C++ block comment', () => {
		const { code } = generate(modelFrom(awkward()), 'cpp', words, { checks: true });
		// The header block holds the title and is closed once; after it, every '*/' closes a '/*' of its line.
		const lines = code.split('\n');
		const header = lines.indexOf(' */');
		expect(lines.slice(0, header).join('\n')).not.toContain('*/');
		lines.slice(header + 1).forEach((line) => {
			expect(line.split('*/').length).toBe(line.split('/*').length);
		});
	});

	it('is the same text for the same machine', () => {
		for (const language of LANGUAGES) {
			const a = generate(modelFrom(checkout()), language, words, { checks: true }).code;
			const b = generate(modelFrom(checkout()), language, words, { checks: true }).code;
			expect(a).toBe(b);
		}
	});
});

describe('names', () => {
	it('makes unique identifiers from any name', () => {
		expect(stateIdents(['q0', '{q0, q1}', '0', '!!', 'Q0', 'self', 'Self'])).toEqual([
			'Q0',
			'Q0Q1',
			'S0',
			'S3',
			'Q02',
			'Self2',
			'Self3'
		]);
		expect(symbolIdents(['a', 'A', '0', '+', 'num'])).toEqual(['A', 'A2', 'D0', 'U2B', 'Num']);
	});

	it('names files and modules from the title', () => {
		expect(camelName('Pembayaran tiket')).toBe('pembayaranTiket');
		expect(camelName('')).toBe('machine');
		expect(snakeName('Pembayaran Tiket!')).toBe('pembayaran_tiket');
		expect(snakeName('class')).toBe('class_fsm');
		expect(snakeName('3 state')).toBe('m_3_state');
	});
});

describe('highlight', () => {
	it.each(LANGUAGES)('keeps every character of the code (%s)', (language) => {
		const { code } = generate(modelFrom(awkward()), language, words, { checks: true });
		const lines = highlight(code, language);
		expect(lines.map((tokens) => tokens.map((t) => t.text).join('')).join('\n')).toBe(code);
	});

	it('colors keywords, strings, comments and types', () => {
		const [tokens] = highlight('export const START: State = "q0"; // start', 'ts');
		const kinds = Object.fromEntries(tokens!.map((t) => [t.text.trim(), t.kind]));
		expect(kinds['export']).toBe('keyword');
		expect(kinds['State']).toBe('type');
		expect(kinds['"q0"']).toBe('string');
		expect(kinds['// start']).toBe('comment');
	});
});

describe('the lines of a run', () => {
	it.each(LANGUAGES)('point at the code that does each step (%s)', (language) => {
		for (const make of [endsWith01, checkout, awkward]) {
			const model = modelFrom(make());
			const { code, lines } = generate(model, language, words, { checks: true });
			const at = (n: number) => code.split('\n')[n - 1] ?? '';
			const states = stateIdents(model.states.map((s) => s.name));
			expect(at(lines.start)).toMatch(/START|kStart/u);
			expect(at(lines.accept)).toMatch(/ACCEPTING|is_accepting/u);
			model.delta.forEach((row, i) =>
				row.forEach((to, j) => {
					const line = at(lines.pairs[i]![j]!);
					if (to === -1) {
						expect(line, `${language} missing ${i},${j}`).toMatch(/null|None|nullopt/u);
					} else if (language === 'ts') {
						expect(line).toContain(JSON.stringify(model.states[to]!.name));
					} else if (language === 'python') {
						expect(line).toContain(
							`(${JSON.stringify(model.states[i]!.name)}, ${JSON.stringify(model.alphabet[j]!)})`
						);
					} else {
						expect(line).toContain(`State::${states[language === 'cpp' ? to : i]}`);
					}
				})
			);
		}
	});
});

describe('ignoreMissing', () => {
	it('makes a missing transition a loop, so an unknown event leaves the state as it is', () => {
		const model = ignoreMissing(modelFrom(checkout()));
		expect(model.complete).toBe(true);
		expect(model.ignored).toBe(12);
		expect(runModel(model, 'SUBMIT PAY_SUCCESS TIMEOUT').accepted).toBe(true);
		expect(runModel(model, 'RETRY SUBMIT PAY_SUCCESS').path).toEqual([0, 0, 1, 2]);
	});

	it('leaves a complete machine as it is', () => {
		const model = modelFrom(endsWith01());
		expect(ignoreMissing(model)).toBe(model);
	});

	it.each(LANGUAGES)(
		'says so at the top of the file, and the code stays in the state (%s)',
		(language) => {
			const { code } = generate(ignoreMissing(modelFrom(checkout())), language, words);
			expect(code).toContain('ignored {"count":12}');
			expect(code).not.toMatch(/Optional|Option<State>|std::optional<State>|State \| null/u);
		}
	);

	it('gives TypeScript that ignores the event and still type-checks', () => {
		const model = ignoreMissing(modelFrom(checkout()));
		const { code } = generate(model, 'ts', words);
		expect(typeErrors(code)).toEqual([]);
		const { accepts } = load(code) as unknown as { accepts: (s: string[]) => boolean };
		for (const w of allWords(model.alphabet, 4)) {
			expect(accepts(w)).toBe(runModel(model, w.join(' ')).accepted);
		}
	});
});

describe('the examples that a developer starts from', () => {
	it.each(['alur-pembayaran', 'lexer-literal-angka'])(
		'accept and reject what they say (%s)',
		(id) => {
			const example = EXAMPLES.find((e) => e.id === id)!;
			const model = modelFrom(buildExample(example, 'id').doc);
			for (const s of example.accept) expect(runModel(model, s).accepted, s).toBe(true);
			for (const s of example.reject) expect(runModel(model, s).accepted, s).toBe(false);
		}
	);
});
