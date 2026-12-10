// The machine that "Ekspor ke kode" writes as code: a DFSM, read from a document into a plain table.
// Code is written only from a deterministic machine (an NDFSM is first determinized by the engine, in
// the dialog), so every pair (state, symbol) has at most one next state. A pair that has none is a
// missing transition: the code rejects there, as a DFSM with a dead state would.
//
// Nothing here calls the engine or the DOM: the same table drives the generators (codegen.ts) and the
// "Uji kode" try-out of the dialog, so what the page shows is what the code does.
import type { MessageKey } from '#lib/i18n/id.ts';
import type { MachineDocument } from '../editor/document.ts';

export interface ExportState {
	readonly id: number;
	readonly name: string;
	readonly accepting: boolean;
}

export interface ExportModel {
	/** The title of the document, or '' when it has none. */
	readonly title: string;
	/** In the order of the document (sorted by id); the start state is not moved. */
	readonly states: readonly ExportState[];
	/** In the order that the user wrote it. */
	readonly alphabet: readonly string[];
	readonly start: number;
	/** `delta[i][j]` is the index (in `states`) of the next state from state `i` on symbol `j`, or -1. */
	readonly delta: readonly (readonly number[])[];
	/** Every pair has a next state. */
	readonly complete: boolean;
	/** Every symbol is one character (one code point), so a plain string can be read symbol by symbol. */
	readonly charSymbols: boolean;
	/** How many missing transitions `ignoreMissing` turned into "stay in the same state". */
	readonly ignored: number;
}

export type ModelOutcome = { ok: true; model: ExportModel } | { ok: false; key: MessageKey };

/** The table of a DFSM document, or why it cannot be written as code (yet). */
export function modelOf(doc: MachineDocument): ModelOutcome {
	if (doc.states.length === 0) return { ok: false, key: 'export.reason_empty' };
	if (doc.start === null) return { ok: false, key: 'export.reason_no_start' };
	if (doc.alphabet.length === 0) return { ok: false, key: 'export.reason_no_alphabet' };
	if (doc.kind !== 'dfsm') return { ok: false, key: 'export.reason_needs_dfsm' };
	const index = new Map(doc.states.map((s, i) => [s.id, i]));
	const symbol = new Map(doc.alphabet.map((s, j) => [s, j]));
	const delta = doc.states.map(() => doc.alphabet.map(() => -1));
	for (const t of doc.transitions) {
		const i = index.get(t.from);
		const to = index.get(t.to);
		const j = t.on === null ? undefined : symbol.get(t.on);
		// A DFSM document has no ε and no second transition on a pair; one that has is not written.
		if (i === undefined || to === undefined || j === undefined || delta[i]![j] !== -1) {
			return { ok: false, key: 'export.reason_needs_dfsm' };
		}
		delta[i]![j] = to;
	}
	const accepting = new Set(doc.accepting);
	return {
		ok: true,
		model: {
			title: doc.title,
			states: doc.states.map((s) => ({ id: s.id, name: s.name, accepting: accepting.has(s.id) })),
			alphabet: [...doc.alphabet],
			start: index.get(doc.start)!,
			delta,
			complete: delta.every((row) => row.every((to) => to !== -1)),
			charSymbols: doc.alphabet.every((s) => [...s].length === 1),
			ignored: 0
		}
	};
}

/** The number of transitions that are missing (pairs with no next state). */
export const missingCount = (model: ExportModel): number =>
	model.delta.reduce((sum, row) => sum + row.filter((to) => to === -1).length, 0);

/**
 * The machine as an app treats it: an event with no transition is ignored, so the state stays. Each
 * missing transition becomes a loop, the machine becomes complete, and `ignored` counts the loops.
 * This changes the language (a string that took a missing transition was rejected), which is what
 * an app wants: `TIMEOUT` after `Paid` does nothing, it does not break the flow.
 */
export function ignoreMissing(model: ExportModel): ExportModel {
	const ignored = missingCount(model);
	if (ignored === 0) return model;
	return {
		...model,
		delta: model.delta.map((row, i) => row.map((to) => (to === -1 ? i : to))),
		complete: true,
		ignored
	};
}

/** One run of the machine, as the generated `accepts` makes it. */
export interface ModelRun {
	/** The states visited, as indices in `model.states`, starting with the start state. */
	readonly path: readonly number[];
	readonly accepted: boolean;
	/** Why the run stopped early: a symbol that is not in the alphabet, or a missing transition. */
	readonly stop: { kind: 'unknown_symbol' | 'missing'; at: number; symbol: string } | null;
}

/**
 * Splits an input into symbols. Symbols of one character are read character by character; longer
 * symbols are separated by spaces (as in the Simulasi tab).
 */
export function symbolsOf(model: ExportModel, input: string): string[] {
	if (model.charSymbols) return [...input];
	return input.split(/\s+/u).filter((part) => part !== '');
}

/** Strings that the generated self-checks assert, each a list of symbols. */
export interface Samples {
	readonly accepted: readonly (readonly string[])[];
	readonly rejected: readonly (readonly string[])[];
}

/**
 * Short strings that the machine accepts and rejects (at most `count` of each), shortest first. A
 * breadth-first walk that visits each state once, by the shortest string that reaches it, so the walk
 * stays small on any machine; a missing transition gives a rejected string as well.
 */
export function samplesOf(model: ExportModel, count = 3): Samples {
	const accepted: string[][] = [];
	const rejected: string[][] = [];
	// A missing transition rejects the strings that take it: the shortest such string is a sample too.
	const seen = new Set<number>([model.start]);
	let level: { state: number; word: string[] }[] = [{ state: model.start, word: [] }];
	const note = (word: string[], ok: boolean) => {
		const list = ok ? accepted : rejected;
		if (list.length < count) list.push(word);
	};
	while (level.length > 0 && (accepted.length < count || rejected.length < count)) {
		const next: typeof level = [];
		for (const { state, word } of level) {
			note(word, model.states[state]!.accepting);
			model.alphabet.forEach((symbol, j) => {
				const to = model.delta[state]![j]!;
				if (to === -1) {
					note([...word, symbol], false);
				} else if (!seen.has(to)) {
					seen.add(to);
					next.push({ state: to, word: [...word, symbol] });
				}
			});
		}
		level = next;
	}
	return { accepted, rejected };
}

/** Runs the machine on `input`, exactly as the generated `accepts` does. */
export function runModel(model: ExportModel, input: string): ModelRun {
	const path = [model.start];
	let state = model.start;
	const symbols = symbolsOf(model, input);
	for (let at = 0; at < symbols.length; at++) {
		const symbol = symbols[at]!;
		const j = model.alphabet.indexOf(symbol);
		if (j === -1) return { path, accepted: false, stop: { kind: 'unknown_symbol', at, symbol } };
		const next = model.delta[state]![j]!;
		if (next === -1) return { path, accepted: false, stop: { kind: 'missing', at, symbol } };
		state = next;
		path.push(state);
	}
	return { path, accepted: model.states[state]!.accepting, stop: null };
}
