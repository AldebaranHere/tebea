// Pure commands that transform a `TmDocument`. Mirrors `pda-commands.ts`: every invalid command
// returns `{ ok: false, error }` without mutating or throwing, and no-op commands return the same
// document object so undo history skips them.
import {
	LIMITS,
	checkName,
	checkNewSymbol,
	checkSymbol,
	checkTitle,
	isCoordinate,
	message,
	stateEntry
} from './document.ts';
import type { Check, StateEntry } from './document.ts';
import {
	TM_BLANK,
	compareTmTransitions,
	freezeTmDocument,
	isTapeCount,
	tmTransitionEntry
} from './tm-document.ts';
import type {
	HeadStart,
	TmActionEntry,
	TmDocument,
	TmMove,
	TmTransitionEntry
} from './tm-document.ts';
import type { Message } from '../engine/types.ts';

export type TmCommand =
	| { type: 'addState'; x: number; y: number; name?: string }
	| { type: 'removeState'; id: number }
	| { type: 'moveState'; id: number; x: number; y: number }
	| { type: 'renameState'; id: number; name: string }
	| { type: 'setStart'; id: number | null }
	| { type: 'setAccepting'; id: number; accepting: boolean }
	| { type: 'setRejecting'; id: number; rejecting: boolean }
	| { type: 'addTransition'; from: number; to: number; actions: readonly TmActionEntry[] }
	| { type: 'removeTransition'; from: number; to: number; actions: readonly TmActionEntry[] }
	| { type: 'addInputSymbol'; symbol: string }
	| { type: 'removeInputSymbol'; symbol: string }
	| { type: 'addTapeSymbol'; symbol: string }
	| { type: 'removeTapeSymbol'; symbol: string }
	| { type: 'setHeadStart'; headStart: HeadStart }
	| { type: 'setTapes'; tapes: number }
	| { type: 'setTitle'; title: string }
	| { type: 'batch'; commands: readonly TmCommand[] };

export type TmApplyResult = { ok: true; doc: TmDocument } | { ok: false; error: Message };

const fail = (key: string, params: Message['params'] = {}): TmApplyResult => ({
	ok: false,
	error: message(key, params)
});
const done = (doc: TmDocument): TmApplyResult => ({ ok: true, doc });
const failed = (check: Check): TmApplyResult | undefined =>
	check.ok ? undefined : { ok: false, error: check.error };

const isId = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isNumber = (value: unknown): value is number => typeof value === 'number';
const isMove = (value: unknown): value is TmMove => value === 'L' || value === 'R' || value === 'S';
const isAction = (value: unknown): value is TmActionEntry => {
	if (typeof value !== 'object' || value === null) return false;
	const a = value as Record<string, unknown>;
	return (
		(a.read === null || typeof a.read === 'string') &&
		(a.write === null || typeof a.write === 'string') &&
		isMove(a.move)
	);
};
const isActionArray = (value: unknown): value is readonly TmActionEntry[] =>
	Array.isArray(value) && value.every(isAction);

function wellFormed(command: unknown): command is TmCommand {
	if (typeof command !== 'object' || command === null) return false;
	const c = command as Record<string, unknown>;
	switch (c.type) {
		case 'addState':
			return isNumber(c.x) && isNumber(c.y) && (c.name === undefined || typeof c.name === 'string');
		case 'removeState':
			return isId(c.id);
		case 'moveState':
			return isId(c.id) && isNumber(c.x) && isNumber(c.y);
		case 'renameState':
			return isId(c.id) && typeof c.name === 'string';
		case 'setStart':
			return c.id === null || isId(c.id);
		case 'setAccepting':
			return isId(c.id) && typeof c.accepting === 'boolean';
		case 'setRejecting':
			return isId(c.id) && typeof c.rejecting === 'boolean';
		case 'addTransition':
		case 'removeTransition':
			return isId(c.from) && isId(c.to) && isActionArray(c.actions);
		case 'addInputSymbol':
		case 'removeInputSymbol':
		case 'addTapeSymbol':
		case 'removeTapeSymbol':
			return typeof c.symbol === 'string';
		case 'setHeadStart':
			return c.headStart === 'blankBefore' || c.headStart === 'firstSymbol';
		case 'setTapes':
			return isNumber(c.tapes);
		case 'setTitle':
			return typeof c.title === 'string';
		case 'batch':
			return Array.isArray(c.commands);
		default:
			return false;
	}
}

const withDocument = (doc: TmDocument, change: Partial<TmDocument>): TmDocument =>
	freezeTmDocument({ ...doc, ...change });

const findState = (doc: TmDocument, id: number): StateEntry | undefined =>
	doc.states.find((s) => s.id === id);

function sameActions(a: readonly TmActionEntry[], b: readonly TmActionEntry[]): boolean {
	return (
		a.length === b.length &&
		a.every((x, i) => x.read === b[i]!.read && x.write === b[i]!.write && x.move === b[i]!.move)
	);
}

function sameTransition(
	a: TmTransitionEntry,
	from: number,
	to: number,
	actions: readonly TmActionEntry[]
): boolean {
	return a.from === from && a.to === to && sameActions(a.actions, actions);
}

function freeName(doc: TmDocument): string {
	const used = new Set(doc.states.map((s) => s.name));
	let k = 0;
	while (used.has(`q${k}`)) k++;
	return `q${k}`;
}

/**
 * The transitions with `tapes` actions each: a new tape reads and writes the blank and stays, a
 * removed tape is the last one. Transitions that become exactly the same are kept once; ones that
 * only compete (same state and reads) are all kept, and the checks name them.
 */
function resized(doc: TmDocument, tapes: number): readonly TmTransitionEntry[] {
	const added: TmActionEntry = { read: null, write: null, move: 'S' };
	const sorted = doc.transitions
		.map((t) =>
			tmTransitionEntry(
				t.from,
				t.to,
				Array.from({ length: tapes }, (_, i) => t.actions[i] ?? added)
			)
		)
		.sort((a, b) => compareTmTransitions(doc.tapeAlphabet, a, b));
	return sorted.filter(
		(t, i) => i === 0 || compareTmTransitions(doc.tapeAlphabet, sorted[i - 1]!, t) !== 0
	);
}

/** What going down to `tapes` tapes does to the transitions, to be told to the student. */
export function tapeRemovalEffect(
	doc: TmDocument,
	tapes: number
): { merged: number; competing: number } {
	const next = resized(doc, tapes);
	const groups = new Map<string, number>();
	for (const t of next) {
		const key = JSON.stringify([t.from, t.actions.map((a) => a.read)]);
		groups.set(key, (groups.get(key) ?? 0) + 1);
	}
	const competing = [...groups.values()].filter((n) => n > 1).reduce((sum, n) => sum + n, 0);
	return { merged: doc.transitions.length - next.length, competing };
}

function apply(doc: TmDocument, command: TmCommand, depth: number): TmApplyResult {
	switch (command.type) {
		case 'addState': {
			if (!isCoordinate(command.x) || !isCoordinate(command.y)) {
				return fail('document.invalid_position', { x: command.x, y: command.y });
			}
			if (doc.states.length >= LIMITS.states) {
				return fail('document.limit_exceeded', { what: 'states', limit: LIMITS.states });
			}
			if (doc.nextStateId > LIMITS.stateId) {
				return fail('document.limit_exceeded', { what: 'state_id', limit: LIMITS.stateId });
			}
			let name: string;
			if (command.name === undefined) {
				name = freeName(doc);
			} else {
				const bad = failed(checkName(command.name));
				if (bad) return bad;
				if (doc.states.some((s) => s.name === command.name)) {
					return fail('document.duplicate_name', { name: command.name });
				}
				name = command.name;
			}
			const entry = stateEntry(doc.nextStateId, name, command.x, command.y);
			return done(
				withDocument(doc, { states: [...doc.states, entry], nextStateId: doc.nextStateId + 1 })
			);
		}

		case 'removeState': {
			if (!findState(doc, command.id)) return fail('document.unknown_state', { state: command.id });
			const transitions = doc.transitions.filter(
				(t) => t.from !== command.id && t.to !== command.id
			);
			return done(
				withDocument(doc, {
					states: doc.states.filter((s) => s.id !== command.id),
					start: doc.start === command.id ? null : doc.start,
					accepting: doc.accepting.filter((id) => id !== command.id),
					rejecting: doc.rejecting.filter((id) => id !== command.id),
					transitions: transitions.length === doc.transitions.length ? doc.transitions : transitions
				})
			);
		}

		case 'moveState': {
			const state = findState(doc, command.id);
			if (!state) return fail('document.unknown_state', { state: command.id });
			if (!isCoordinate(command.x) || !isCoordinate(command.y)) {
				return fail('document.invalid_position', { x: command.x, y: command.y });
			}
			if (state.x === command.x && state.y === command.y) return done(doc);
			const moved = stateEntry(state.id, state.name, command.x, command.y);
			return done(withDocument(doc, { states: doc.states.map((s) => (s === state ? moved : s)) }));
		}

		case 'renameState': {
			const state = findState(doc, command.id);
			if (!state) return fail('document.unknown_state', { state: command.id });
			if (state.name === command.name) return done(doc);
			const bad = failed(checkName(command.name));
			if (bad) return bad;
			if (doc.states.some((s) => s.name === command.name)) {
				return fail('document.duplicate_name', { name: command.name });
			}
			const renamed = stateEntry(state.id, command.name, state.x, state.y);
			return done(
				withDocument(doc, { states: doc.states.map((s) => (s === state ? renamed : s)) })
			);
		}

		case 'setStart': {
			if (command.id !== null && !findState(doc, command.id)) {
				return fail('document.unknown_state', { state: command.id });
			}
			return doc.start === command.id ? done(doc) : done(withDocument(doc, { start: command.id }));
		}

		case 'setAccepting': {
			if (!findState(doc, command.id)) return fail('document.unknown_state', { state: command.id });
			const has = doc.accepting.includes(command.id);
			if (has === command.accepting) return done(doc);
			const accepting = command.accepting
				? [...doc.accepting, command.id].sort((a, b) => a - b)
				: doc.accepting.filter((id) => id !== command.id);
			const rejecting = command.accepting
				? doc.rejecting
				: doc.rejecting.filter((id) => id !== command.id);
			return done(withDocument(doc, { accepting, rejecting }));
		}

		case 'setRejecting': {
			if (!findState(doc, command.id)) return fail('document.unknown_state', { state: command.id });
			const hasRej = doc.rejecting.includes(command.id);
			const hasHalt = doc.accepting.includes(command.id);
			if (hasRej === command.rejecting && (!command.rejecting || hasHalt)) return done(doc);
			const rejecting = command.rejecting
				? [...doc.rejecting, command.id].sort((a, b) => a - b)
				: doc.rejecting.filter((id) => id !== command.id);
			const accepting =
				command.rejecting && !hasHalt
					? [...doc.accepting, command.id].sort((a, b) => a - b)
					: doc.accepting;
			return done(withDocument(doc, { accepting, rejecting }));
		}

		case 'addTransition': {
			for (const id of [command.from, command.to]) {
				if (!findState(doc, id)) return fail('document.unknown_state', { state: id });
			}
			if (command.actions.length !== doc.tapes) {
				return fail('tm.wrong_action_count', { from: command.from, to: command.to });
			}
			for (const a of command.actions) {
				if (a.read !== null) {
					const bad = failed(checkSymbol(a.read));
					if (bad) return bad;
					if (!doc.tapeAlphabet.includes(a.read)) {
						return fail('tm.unknown_tape_symbol', { symbol: a.read });
					}
				}
				if (a.write !== null) {
					const bad = failed(checkSymbol(a.write));
					if (bad) return bad;
					if (!doc.tapeAlphabet.includes(a.write)) {
						return fail('tm.unknown_tape_symbol', { symbol: a.write });
					}
				}
			}
			if (
				doc.transitions.some((t) => sameTransition(t, command.from, command.to, command.actions))
			) {
				return fail('tm_editor.duplicate_transition');
			}
			if (doc.transitions.length >= LIMITS.transitions) {
				return fail('document.limit_exceeded', {
					what: 'transitions',
					limit: LIMITS.transitions
				});
			}
			const entry = tmTransitionEntry(command.from, command.to, command.actions);
			let low = 0;
			let high = doc.transitions.length;
			while (low < high) {
				const middle = (low + high) >> 1;
				const at = doc.transitions[middle];
				if (at && compareTmTransitions(doc.tapeAlphabet, at, entry) < 0) {
					low = middle + 1;
				} else {
					high = middle;
				}
			}
			const transitions = [...doc.transitions.slice(0, low), entry, ...doc.transitions.slice(low)];
			return done(withDocument(doc, { transitions }));
		}

		case 'removeTransition': {
			const index = doc.transitions.findIndex((t) =>
				sameTransition(t, command.from, command.to, command.actions)
			);
			if (index < 0) {
				return fail('document.unknown_transition', {
					from: command.from,
					symbol: command.actions[0]?.read ?? TM_BLANK,
					to: command.to
				});
			}
			return done(
				withDocument(doc, { transitions: doc.transitions.filter((_, i) => i !== index) })
			);
		}

		case 'addInputSymbol': {
			if (command.symbol === TM_BLANK) {
				return fail('tm.reserved_symbol', { symbol: TM_BLANK });
			}
			const bad = failed(checkNewSymbol(command.symbol));
			if (bad) return bad;
			if (doc.inputAlphabet.includes(command.symbol)) {
				return fail('document.duplicate_symbol', { symbol: command.symbol });
			}
			if (doc.inputAlphabet.length >= LIMITS.symbols) {
				return fail('document.limit_exceeded', { what: 'symbols', limit: LIMITS.symbols });
			}
			const needTape = !doc.tapeAlphabet.includes(command.symbol);
			if (needTape && doc.tapeAlphabet.length >= LIMITS.symbols) {
				return fail('document.limit_exceeded', { what: 'symbols', limit: LIMITS.symbols });
			}
			return done(
				withDocument(doc, {
					inputAlphabet: [...doc.inputAlphabet, command.symbol],
					tapeAlphabet: needTape ? [...doc.tapeAlphabet, command.symbol] : doc.tapeAlphabet
				})
			);
		}

		case 'removeInputSymbol': {
			if (!doc.inputAlphabet.includes(command.symbol)) {
				return fail('tm.unknown_tape_symbol', { symbol: command.symbol });
			}
			return done(
				withDocument(doc, {
					inputAlphabet: doc.inputAlphabet.filter((s) => s !== command.symbol)
				})
			);
		}

		case 'addTapeSymbol': {
			if (command.symbol === TM_BLANK) {
				return fail('tm.reserved_symbol', { symbol: TM_BLANK });
			}
			const bad = failed(checkNewSymbol(command.symbol));
			if (bad) return bad;
			if (doc.tapeAlphabet.includes(command.symbol)) {
				return fail('document.duplicate_symbol', { symbol: command.symbol });
			}
			if (doc.tapeAlphabet.length >= LIMITS.symbols) {
				return fail('document.limit_exceeded', { what: 'symbols', limit: LIMITS.symbols });
			}
			return done(withDocument(doc, { tapeAlphabet: [...doc.tapeAlphabet, command.symbol] }));
		}

		case 'removeTapeSymbol': {
			if (!doc.tapeAlphabet.includes(command.symbol)) {
				return fail('tm.unknown_tape_symbol', { symbol: command.symbol });
			}
			const transitions = doc.transitions.filter((t) =>
				t.actions.every((a) => a.read !== command.symbol && a.write !== command.symbol)
			);
			const inputAlphabet = doc.inputAlphabet.includes(command.symbol)
				? doc.inputAlphabet.filter((s) => s !== command.symbol)
				: doc.inputAlphabet;
			return done(
				withDocument(doc, {
					inputAlphabet,
					tapeAlphabet: doc.tapeAlphabet.filter((s) => s !== command.symbol),
					transitions: transitions.length === doc.transitions.length ? doc.transitions : transitions
				})
			);
		}

		case 'setTapes': {
			if (!isTapeCount(command.tapes)) {
				return fail('tm.unsupported_tapes', { tapes: command.tapes });
			}
			if (command.tapes === doc.tapes) return done(doc);
			return done(
				withDocument(doc, { tapes: command.tapes, transitions: resized(doc, command.tapes) })
			);
		}

		case 'setHeadStart':
			return doc.headStart === command.headStart
				? done(doc)
				: done(withDocument(doc, { headStart: command.headStart }));

		case 'setTitle': {
			const bad = failed(checkTitle(command.title));
			if (bad) return bad;
			return doc.title === command.title
				? done(doc)
				: done(withDocument(doc, { title: command.title }));
		}

		case 'batch': {
			if (depth >= LIMITS.batchDepth || command.commands.length > LIMITS.batchCommands) {
				return fail('document.limit_exceeded', { what: 'batch', limit: LIMITS.batchDepth });
			}
			let working = doc;
			for (const inner of command.commands) {
				if (!wellFormed(inner)) {
					return fail('document.invalid_command', { type: typeName(inner) });
				}
				const result = apply(working, inner, depth + 1);
				if (!result.ok) return result;
				working = result.doc;
			}
			return done(working);
		}
	}
}

function typeName(command: unknown): string {
	const type = (command as { type?: unknown } | null)?.type;
	return typeof type === 'string' ? type.slice(0, 40) : 'unknown';
}

/** Applies one command to a TM document. A failing batch leaves the document unchanged. */
export function applyTmCommand(doc: TmDocument, command: TmCommand): TmApplyResult {
	if (!wellFormed(command)) return fail('document.invalid_command', { type: typeName(command) });
	return apply(doc, command, 0);
}
