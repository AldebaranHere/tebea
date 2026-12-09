// "Ekspor ke kode": a DFSM written as a small file of code with no dependency, in TypeScript, Rust,
// Python or C++. Every file has the same two functions:
//
//   - `transition(state, symbol)`: one step, typed so that only the states and symbols of the machine
//     can be passed. It is total when the machine is complete, and says "none" on a missing transition.
//   - `accepts(input)`: the whole run, one step per symbol, so it is O(n) and never backtracks.
//
// The generators are plain functions of the table (model.ts) and a link back to the diagram: the
// same table always gives the same text. The comments are written in the language of the page, through
// `words`, so that the generators hold no sentence of their own.
import type { ExportModel } from './model.ts';
import { missingCount, samplesOf } from './model.ts';
import { camelName, snakeName, stateIdents, symbolIdents } from './names.ts';

export type Language = 'ts' | 'rust' | 'python' | 'cpp';
export const LANGUAGES: readonly Language[] = ['ts', 'rust', 'python', 'cpp'];

/** The sentences of the comments: `export.code.<word>` in the messages. */
export type CodeWord =
	| 'header'
	| 'link'
	| 'complete'
	| 'partial'
	| 'ignored'
	| 'tokens'
	| 'transition'
	| 'accepts'
	| 'symbol'
	| 'checks';
export type Words = (word: CodeWord, params?: Record<string, string | number>) => string;

export interface CodeOptions {
	/** The share link of the machine, written at the top so the diagram can be opened again. */
	link?: string | null;
	/** Add self-checks: Rust unit tests, Python asserts, C++ static_asserts. */
	checks?: boolean;
}

/**
 * Where the code does each step of a run (line numbers from 1), so that the dialog can light the line
 * of the step that a student is looking at.
 */
export interface CodeLines {
	/** The line that names the start state. */
	readonly start: number;
	/** The line that stops the run at a symbol that is not in the alphabet. */
	readonly unknown: number;
	/** `pairs[i][j]`: the line that reads symbol `j` in state `i` (for a missing pair, the line that stops). */
	readonly pairs: readonly (readonly number[])[];
	/** The line that gives the verdict at the end of the input. */
	readonly accept: number;
}

export interface GeneratedFile {
	readonly name: string;
	readonly code: string;
	readonly lines: CodeLines;
}

/** A table of line numbers, one per pair (state, symbol), filled while the code is written. */
const pairTable = (model: ExportModel) => model.delta.map((row) => row.map(() => 0));

const quote = (text: string) => JSON.stringify(text);
/** A character literal of Rust or C++. */
const charLiteral = (c: string) => `'${c === "'" || c === '\\' ? '\\' + c : c}'`;
/** Text that cannot close a block comment. */
const safeComment = (text: string) => text.replaceAll('*/', '* /');

function headerLines(model: ExportModel, words: Words, options: CodeOptions, none: string) {
	const lines = [
		words('header', {
			title: model.title || '—',
			states: model.states.length,
			symbols: model.alphabet.length
		})
	];
	if (options.link) lines.push(`${words('link')} ${options.link}`);
	lines.push(
		model.ignored > 0
			? words('ignored', { count: model.ignored })
			: model.complete
				? words('complete')
				: words('partial', { count: missingCount(model), none })
	);
	if (!model.charSymbols) lines.push(words('tokens'));
	return lines;
}

/** For each target state, the symbols (by index) of a row that lead to it, in the order of the alphabet. */
function groups(row: readonly number[]): Map<number, number[]> {
	const found = new Map<number, number[]>();
	row.forEach((to, j) => {
		if (to === -1) return;
		const list = found.get(to);
		if (list) list.push(j);
		else found.set(to, [j]);
	});
	return found;
}

/** The target that most symbols of a row lead to (the first one on a tie), for a complete row. */
function mostCommon(byTarget: Map<number, number[]>): number {
	let best = -1;
	let size = 0;
	for (const [to, list] of byTarget) {
		if (list.length > size) {
			best = to;
			size = list.length;
		}
	}
	return best;
}

// ---- TypeScript ----

function typescript(model: ExportModel, words: Words, options: CodeOptions): GeneratedFile {
	const name = (i: number) => quote(model.states[i]!.name);
	const nullable = !model.complete;
	const out: string[] = headerLines(model, words, options, 'null').map((l) => `// ${l}`);
	const pairs = pairTable(model);
	out.push('');
	out.push(`export type State = ${model.states.map((s) => quote(s.name)).join(' | ')};`);
	out.push(`export type Sym = ${model.alphabet.map(quote).join(' | ')};`);
	out.push('');
	out.push(`export const START: State = ${name(model.start)};`);
	const start = out.length;
	const accepting = model.states.filter((s) => s.accepting).map((s) => quote(s.name));
	out.push(
		`export const ACCEPTING: ReadonlySet<State> = new Set<State>([${accepting.join(', ')}]);`
	);
	out.push(
		`const SYMBOLS: ReadonlySet<string> = new Set<Sym>([${model.alphabet.map(quote).join(', ')}]);`
	);
	out.push('');
	out.push(`/** ${words('symbol', { none: 'false' })} */`);
	out.push('export function isSym(value: string): value is Sym {');
	out.push('\treturn SYMBOLS.has(value);');
	out.push('}');
	out.push('');
	out.push(`/** ${words('transition')} */`);
	out.push(
		`export function transition(state: State, symbol: Sym): State${nullable ? ' | null' : ''} {`
	);
	out.push('\tswitch (state) {');
	model.delta.forEach((row, i) => {
		out.push(`\t\tcase ${name(i)}:`);
		const byTarget = groups(row);
		const fallback = nullable ? -1 : mostCommon(byTarget);
		const arms = [...byTarget].filter(([to]) => to !== fallback);
		const last = fallback === -1 ? 'null' : name(fallback);
		const mark = (js: readonly number[]) => js.forEach((j) => (pairs[i]![j] = out.length));
		const rest = row.flatMap((_, j) => (arms.some(([, js]) => js.includes(j)) ? [] : [j]));
		if (arms.length === 0) {
			out.push(`\t\t\treturn ${last};`);
			mark(rest);
			return;
		}
		const test = (js: number[]) =>
			js.map((j) => `symbol === ${quote(model.alphabet[j]!)}`).join(' || ');
		const parts = arms.map(([to, js]) => `${test(js)} ? ${name(to)}`);
		const oneLine = `\t\t\treturn ${parts.join(' : ')} : ${last};`;
		if (oneLine.length <= 96) {
			out.push(oneLine);
			mark(row.map((_, j) => j));
		} else {
			out.push(`\t\t\treturn ${parts[0]}`);
			mark(arms[0]![1]);
			arms.slice(1).forEach(([, js], k) => {
				out.push(`\t\t\t\t: ${parts[k + 1]}`);
				mark(js);
			});
			out.push(`\t\t\t\t: ${last};`);
			mark(rest);
		}
	});
	out.push('\t}');
	out.push('}');
	out.push('');
	out.push(`/** ${words('accepts')} */`);
	out.push(
		model.charSymbols
			? 'export function accepts(input: string): boolean {'
			: 'export function accepts(symbols: Iterable<string>): boolean {'
	);
	out.push('\tlet state: State = START;');
	out.push(`\tfor (const symbol of ${model.charSymbols ? 'input' : 'symbols'}) {`);
	out.push('\t\tif (!isSym(symbol)) return false;');
	const unknown = out.length;
	if (nullable) {
		out.push('\t\tconst next = transition(state, symbol);');
		out.push('\t\tif (next === null) return false;');
		out.push('\t\tstate = next;');
	} else {
		out.push('\t\tstate = transition(state, symbol);');
	}
	out.push('\t}');
	out.push('\treturn ACCEPTING.has(state);');
	const accept = out.length;
	out.push('}');
	return {
		name: `${camelName(model.title)}.ts`,
		code: out.join('\n') + '\n',
		lines: { start, unknown, pairs, accept }
	};
}

// ---- Rust ----

function rust(model: ExportModel, words: Words, options: CodeOptions): GeneratedFile {
	const states = stateIdents(model.states.map((s) => s.name));
	const symbols = symbolIdents(model.alphabet);
	const st = (i: number) => `State::${states[i]}`;
	const sy = (j: number) => `Symbol::${symbols[j]}`;
	const partial = !model.complete;
	const out = headerLines(model, words, options, 'None').map((l) => `//! ${l}`);
	const pairs = pairTable(model);
	out.push('');
	out.push('#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]');
	out.push('pub enum State {');
	model.states.forEach((s, i) =>
		out.push(`    /// \`${s.name.replaceAll('`', "'")}\``, `    ${states[i]},`)
	);
	out.push('}');
	out.push('');
	out.push('#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]');
	out.push('pub enum Symbol {');
	model.alphabet.forEach((s, j) =>
		out.push(`    /// \`${s.replaceAll('`', "'")}\``, `    ${symbols[j]},`)
	);
	out.push('}');
	out.push('');
	out.push('impl State {');
	out.push(`    pub const START: State = ${st(model.start)};`);
	const start = out.length;
	out.push('');
	out.push('    pub const fn is_accepting(self) -> bool {');
	const accepting = model.states.flatMap((s, i) => (s.accepting ? [st(i)] : []));
	out.push(
		accepting.length === 0 ? '        false' : `        matches!(self, ${accepting.join(' | ')})`
	);
	out.push('    }');
	out.push('');
	out.push("    pub const fn name(self) -> &'static str {");
	out.push('        match self {');
	model.states.forEach((s, i) => out.push(`            ${st(i)} => ${quote(s.name)},`));
	out.push('        }');
	out.push('    }');
	out.push('}');
	out.push('');
	out.push('impl Symbol {');
	out.push(`    /// ${words('symbol', { none: 'None' })}`);
	if (model.charSymbols) {
		out.push('    pub const fn from_char(c: char) -> Option<Symbol> {');
		out.push('        match c {');
		model.alphabet.forEach((s, j) => out.push(`            ${charLiteral(s)} => Some(${sy(j)}),`));
	} else {
		out.push('    pub fn parse(text: &str) -> Option<Symbol> {');
		out.push('        match text {');
		model.alphabet.forEach((s, j) => out.push(`            ${quote(s)} => Some(${sy(j)}),`));
	}
	out.push('            _ => None,');
	out.push('        }');
	out.push('    }');
	out.push('}');
	out.push('');
	out.push(`/// ${words('transition')}`);
	out.push(
		`pub const fn transition(state: State, symbol: Symbol) -> ${partial ? 'Option<State>' : 'State'} {`
	);
	out.push('    match (state, symbol) {');
	const wrap = (text: string) => (partial ? `Some(${text})` : text);
	model.delta.forEach((row, i) => {
		const byTarget = groups(row);
		if (byTarget.size === 1 && row.every((to) => to !== -1)) {
			out.push(`        (${st(i)}, _) => ${wrap(st(row[0]!))},`);
			row.forEach((_, j) => (pairs[i]![j] = out.length));
			return;
		}
		for (const [to, js] of byTarget) {
			out.push(`        (${st(i)}, ${js.map(sy).join(' | ')}) => ${wrap(st(to))},`);
			js.forEach((j) => (pairs[i]![j] = out.length));
		}
	});
	if (partial) {
		out.push('        _ => None,');
		pairs.forEach((row) => row.forEach((line, j) => (row[j] = line || out.length)));
	}
	out.push('    }');
	out.push('}');
	out.push('');
	out.push(`/// ${words('accepts')}`);
	if (model.charSymbols) {
		out.push('pub fn accepts(input: &str) -> bool {');
		out.push('    let mut state = State::START;');
		out.push('    for c in input.chars() {');
		out.push('        let Some(symbol) = Symbol::from_char(c) else { return false };');
	} else {
		out.push("pub fn accepts<'a>(symbols: impl IntoIterator<Item = &'a str>) -> bool {");
		out.push('    let mut state = State::START;');
		out.push('    for text in symbols {');
		out.push('        let Some(symbol) = Symbol::parse(text) else { return false };');
	}
	const unknown = out.length;
	if (partial) {
		out.push('        let Some(next) = transition(state, symbol) else { return false };');
		out.push('        state = next;');
	} else {
		out.push('        state = transition(state, symbol);');
	}
	out.push('    }');
	out.push('    state.is_accepting()');
	const accept = out.length;
	out.push('}');
	if (options.checks) {
		const samples = samplesOf(model);
		const arg = (word: readonly string[]) =>
			model.charSymbols ? quote(word.join('')) : `[${word.map(quote).join(', ')}]`;
		out.push('');
		out.push(`// ${words('checks')}`);
		out.push('#[cfg(test)]');
		out.push('mod tests {');
		out.push('    use super::*;');
		out.push('');
		out.push('    #[test]');
		out.push('    fn accepts_the_samples() {');
		for (const w of samples.accepted) out.push(`        assert!(accepts(${arg(w)}));`);
		for (const w of samples.rejected) out.push(`        assert!(!accepts(${arg(w)}));`);
		out.push('    }');
		out.push('}');
	}
	return {
		name: `${snakeName(model.title)}.rs`,
		code: out.join('\n') + '\n',
		lines: { start, unknown, pairs, accept }
	};
}

// ---- Python ----

function python(model: ExportModel, words: Words, options: CodeOptions): GeneratedFile {
	const partial = !model.complete;
	const out = headerLines(model, words, options, 'None').map((l) => `# ${l}`);
	const pairs = pairTable(model);
	const imports = [
		'Final',
		...(model.charSymbols ? [] : ['Iterable']),
		'Literal',
		...(partial ? ['Optional'] : [])
	];
	out.push('from __future__ import annotations');
	out.push('');
	out.push(`from typing import ${imports.join(', ')}`);
	out.push('');
	out.push(`State = Literal[${model.states.map((s) => quote(s.name)).join(', ')}]`);
	out.push(`Symbol = Literal[${model.alphabet.map(quote).join(', ')}]`);
	out.push('');
	out.push(`START: Final[State] = ${quote(model.states[model.start]!.name)}`);
	const start = out.length;
	const accepting = model.states.filter((s) => s.accepting).map((s) => quote(s.name));
	out.push(
		`ACCEPTING: Final[frozenset[str]] = ${accepting.length === 0 ? 'frozenset()' : `frozenset({${accepting.join(', ')}})`}`
	);
	out.push('');
	out.push('_DELTA: Final[dict[tuple[str, str], State]] = {');
	model.delta.forEach((row, i) => {
		row.forEach((to, j) => {
			if (to === -1) return;
			const from = quote(model.states[i]!.name);
			out.push(`    (${from}, ${quote(model.alphabet[j]!)}): ${quote(model.states[to]!.name)},`);
			pairs[i]![j] = out.length;
		});
	});
	out.push('}');
	out.push('');
	out.push('');
	out.push(
		`def transition(state: State, symbol: Symbol) -> ${partial ? 'Optional[State]' : 'State'}:`
	);
	out.push(`    """${words('transition')}"""`);
	out.push(
		partial ? '    return _DELTA.get((state, symbol))' : '    return _DELTA[(state, symbol)]'
	);
	out.push('');
	out.push('');
	out.push(
		model.charSymbols
			? 'def accepts(text: str) -> bool:'
			: 'def accepts(symbols: Iterable[str]) -> bool:'
	);
	out.push(`    """${words('accepts')}"""`);
	out.push('    state: str = START');
	out.push(`    for symbol in ${model.charSymbols ? 'text' : 'symbols'}:`);
	out.push('        next_state = _DELTA.get((state, symbol))');
	out.push('        if next_state is None:');
	// A missing pair and a symbol that is not in the alphabet both stop here: the table has no entry.
	const unknown = out.length;
	pairs.forEach((row) => row.forEach((line, j) => (row[j] = line || unknown)));
	out.push('            return False');
	out.push('        state = next_state');
	out.push('    return state in ACCEPTING');
	const accept = out.length;
	if (options.checks) {
		const samples = samplesOf(model);
		const arg = (word: readonly string[]) =>
			model.charSymbols ? quote(word.join('')) : `[${word.map(quote).join(', ')}]`;
		out.push('');
		out.push('');
		out.push(`# ${words('checks')}`);
		out.push('if __name__ == "__main__":');
		for (const w of samples.accepted) out.push(`    assert accepts(${arg(w)})`);
		for (const w of samples.rejected) out.push(`    assert not accepts(${arg(w)})`);
		out.push('    print("ok")');
	}
	return {
		name: `${snakeName(model.title)}.py`,
		code: out.join('\n') + '\n',
		lines: { start, unknown, pairs, accept }
	};
}

// ---- C++ ----

/** C++ reads a string byte by byte: only symbols that are one ASCII character can be read that way. */
const asciiChars = (model: ExportModel) =>
	model.charSymbols && model.alphabet.every((s) => /^[\x20-\x7e]$/u.test(s));

function cpp(model: ExportModel, words: Words, options: CodeOptions): GeneratedFile {
	const states = stateIdents(model.states.map((s) => s.name));
	const symbols = symbolIdents(model.alphabet);
	const partial = !model.complete;
	const chars = asciiChars(model);
	const header = headerLines(model, words, options, 'std::nullopt');
	if (model.charSymbols && !chars) header.push(words('tokens'));
	// Block comments: a C++ line comment that ends with a backslash would swallow the next line.
	const out = ['/*', ...header.map((l) => ` * ${safeComment(l)}`), ' */'];
	out.push('#pragma once');
	out.push('');
	out.push('#include <array>');
	out.push('#include <cstddef>');
	if (!chars) out.push('#include <initializer_list>');
	out.push('#include <optional>');
	out.push('#include <string_view>');
	out.push('');
	const space = snakeName(model.title);
	out.push(`namespace ${space} {`);
	out.push('');
	out.push(`enum class State { ${states.join(', ')} };`);
	out.push(`enum class Symbol { ${symbols.join(', ')} };`);
	out.push('');
	out.push(`inline constexpr State kStart = State::${states[model.start]};`);
	const start = out.length;
	const pairs = pairTable(model);
	out.push(`inline constexpr std::size_t kStateCount = ${model.states.length};`);
	out.push(`inline constexpr std::size_t kSymbolCount = ${model.alphabet.length};`);
	out.push('');
	out.push('inline constexpr std::array<bool, kStateCount> kAccepting = {');
	model.states.forEach((s) => out.push(`    ${s.accepting}, /* ${safeComment(s.name)} */`));
	out.push('};');
	out.push('');
	const cell = partial ? 'std::optional<State>' : 'State';
	out.push(
		`inline constexpr std::array<std::array<${cell}, kSymbolCount>, kStateCount> kDelta = {{`
	);
	out.push(`    /* ${model.alphabet.map((s) => safeComment(s)).join(', ')} */`);
	model.delta.forEach((row, i) => {
		const cells = row.map((to) => (to === -1 ? 'std::nullopt' : `State::${states[to]}`));
		out.push(`    {{${cells.join(', ')}}}, /* ${safeComment(model.states[i]!.name)} */`);
		row.forEach((_, j) => (pairs[i]![j] = out.length));
	});
	out.push('}};');
	out.push('');
	out.push('constexpr bool is_accepting(State state) {');
	out.push('    return kAccepting[static_cast<std::size_t>(state)];');
	out.push('}');
	out.push('');
	out.push(`// ${words('symbol', { none: 'std::nullopt' })}`);
	if (chars) {
		out.push('constexpr std::optional<Symbol> to_symbol(char c) {');
		out.push('    switch (c) {');
		model.alphabet.forEach((s, j) =>
			out.push(`        case ${charLiteral(s)}: return Symbol::${symbols[j]};`)
		);
		out.push('        default: return std::nullopt;');
		out.push('    }');
	} else {
		out.push('constexpr std::optional<Symbol> to_symbol(std::string_view text) {');
		model.alphabet.forEach((s, j) =>
			out.push(`    if (text == ${quote(s)}) return Symbol::${symbols[j]};`)
		);
		out.push('    return std::nullopt;');
	}
	out.push('}');
	out.push('');
	out.push(`// ${words('transition')}`);
	out.push(`constexpr ${cell} transition(State state, Symbol symbol) {`);
	out.push('    return kDelta[static_cast<std::size_t>(state)][static_cast<std::size_t>(symbol)];');
	out.push('}');
	out.push('');
	out.push(`// ${words('accepts')}`);
	out.push(
		chars
			? 'constexpr bool accepts(std::string_view input) {'
			: 'constexpr bool accepts(std::initializer_list<std::string_view> symbols) {'
	);
	out.push('    State state = kStart;');
	out.push(chars ? '    for (char c : input) {' : '    for (std::string_view text : symbols) {');
	out.push(`        const std::optional<Symbol> symbol = to_symbol(${chars ? 'c' : 'text'});`);
	out.push('        if (!symbol) return false;');
	const unknown = out.length;
	if (partial) {
		out.push('        const std::optional<State> next = transition(state, *symbol);');
		out.push('        if (!next) return false;');
		out.push('        state = *next;');
	} else {
		out.push('        state = transition(state, *symbol);');
	}
	out.push('    }');
	out.push('    return is_accepting(state);');
	const accept = out.length;
	out.push('}');
	if (options.checks) {
		const samples = samplesOf(model);
		const arg = (word: readonly string[]) =>
			chars ? quote(word.join('')) : `{${word.map(quote).join(', ')}}`;
		out.push('');
		out.push(`// ${words('checks')}`);
		for (const w of samples.accepted) out.push(`static_assert(accepts(${arg(w)}));`);
		for (const w of samples.rejected) out.push(`static_assert(!accepts(${arg(w)}));`);
	}
	out.push('');
	out.push(`}  // namespace ${space}`);
	return {
		name: `${space}.hpp`,
		code: out.join('\n') + '\n',
		lines: { start, unknown, pairs, accept }
	};
}

/**
 * A few lines that show how to call the file: the import, and `call` on samples that the machine
 * accepts and rejects. `call` is `accepts` for the machine and `matches` for a pattern.
 */
export function usageSnippet(
	language: Language,
	file: { readonly name: string },
	samples: { word: string; accepted: boolean; list?: readonly string[] }[],
	call: 'accepts' | 'matches'
): string {
	const module = file.name.replace(/\.[a-z]+$/u, '');
	const arg = (s: (typeof samples)[number]) => {
		if (!s.list) return quote(s.word);
		const items = s.list.map(quote).join(', ');
		return language === 'rust' ? `[${items}]` : language === 'cpp' ? `{${items}}` : `[${items}]`;
	};
	const lines = (comment: string, t: string, f: string) =>
		samples.map((s) => `${call}(${arg(s)}); ${comment} ${s.accepted ? t : f}`);
	switch (language) {
		case 'ts':
			return [`import { ${call} } from './${module}';`, '', ...lines('//', 'true', 'false')].join(
				'\n'
			);
		case 'rust':
			return [
				`mod ${module};`,
				`use ${module}::${call};`,
				'',
				...lines('//', 'true', 'false')
			].join('\n');
		case 'python':
			return [
				`from ${module} import ${call}`,
				'',
				...lines('#', 'True', 'False').map((l) => l.replace(/; #/u, '  #'))
			].join('\n');
		case 'cpp':
			return [
				`#include "${file.name}"`,
				'',
				...lines('//', 'true', 'false').map((l) => `${module}::${l}`)
			].join('\n');
	}
}

/** The file of `model` in `language`. */
export function generate(
	model: ExportModel,
	language: Language,
	words: Words,
	options: CodeOptions = {}
): GeneratedFile {
	switch (language) {
		case 'ts':
			return typescript(model, words, options);
		case 'rust':
			return rust(model, words, options);
		case 'python':
			return python(model, words, options);
		case 'cpp':
			return cpp(model, words, options);
	}
}
