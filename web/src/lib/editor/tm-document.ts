// The Turing machine document that the editor works on. Mirrors `pda-document.ts` without
// changing `MachineDocument` or `PdaDocument`: adds `tapes`, `headStart`, `inputAlphabet`,
// `tapeAlphabet`, `rejecting`, and `transitions` with per-tape `{ read, write, move }` actions.
// Halting states (H) are stored under `accepting` so `TmDocument` satisfies `StatesDocument`.
import {
	LIMITS,
	checkName,
	checkSymbol,
	checkTitle,
	isCoordinate,
	message,
	stateEntry
} from './document.ts';
import type { Result, StateEntry } from './document.ts';
import type { HeadStart, JffState, Message, Tm, TmMove } from '../engine/types.ts';

export type { HeadStart, TmMove };

export const TM_BLANK = '❑';
export const MAX_TM_TAPES = 5;

export const isTapeCount = (n: number): boolean =>
	Number.isInteger(n) && n >= 1 && n <= MAX_TM_TAPES;

export interface TmActionEntry {
	readonly read: string | null;
	readonly write: string | null;
	readonly move: TmMove;
}

export interface TmTransitionEntry {
	readonly from: number;
	readonly to: number;
	readonly actions: readonly TmActionEntry[];
}

export interface TmDocument {
	readonly schemaVersion: 1;
	readonly kind: 'tm';
	readonly title: string;
	/** 1 to 5. Every transition has one action for each tape. */
	readonly tapes: number;
	readonly headStart: HeadStart;
	readonly inputAlphabet: readonly string[];
	readonly tapeAlphabet: readonly string[];
	readonly states: readonly StateEntry[];
	readonly start: number | null;
	/** Halting states (H). Named `accepting` to satisfy `StatesDocument`. */
	readonly accepting: readonly number[];
	/** Subset of `accepting` (halting) marked as rejecting (n). */
	readonly rejecting: readonly number[];
	readonly transitions: readonly TmTransitionEntry[];
	readonly nextStateId: number;
}

const refuse = <T = never>(key: string, params: Message['params'] = {}): Result<T> => ({
	ok: false,
	error: message(key, params)
});

export const tmActionEntry = (
	read: string | null,
	write: string | null,
	move: TmMove
): TmActionEntry => Object.freeze({ read, write, move });

export const tmTransitionEntry = (
	from: number,
	to: number,
	actions: readonly TmActionEntry[]
): TmTransitionEntry =>
	Object.freeze({
		from,
		to,
		actions: Object.freeze(actions.map((a) => tmActionEntry(a.read, a.write, a.move)))
	});

/** Freezes a TM document and its lists so callers cannot mutate it in place. */
export function freezeTmDocument(doc: TmDocument): TmDocument {
	Object.freeze(doc.inputAlphabet);
	Object.freeze(doc.tapeAlphabet);
	Object.freeze(doc.states);
	Object.freeze(doc.accepting);
	Object.freeze(doc.rejecting);
	Object.freeze(doc.transitions);
	return Object.freeze(doc);
}

/** An empty, valid one-tape Turing machine document (`blankBefore` by default). */
export function createTmDocument(headStart: HeadStart = 'blankBefore'): TmDocument {
	return freezeTmDocument({
		schemaVersion: 1,
		kind: 'tm',
		title: '',
		tapes: 1,
		headStart,
		inputAlphabet: [],
		tapeAlphabet: [],
		states: [],
		start: null,
		accepting: [],
		rejecting: [],
		transitions: [],
		nextStateId: 0
	});
}

const MOVE_ORDER: Record<TmMove, number> = { L: 0, R: 1, S: 2 };

const tapeIndex = (tapeAlphabet: readonly string[], sym: string | null): number =>
	sym === null ? -1 : tapeAlphabet.indexOf(sym);

/**
 * Canonical order of TM transitions, matching Rust `TmTransition` Ord:
 * `(from, reads, writes, moves, to)`, blank first, symbols by `tapeAlphabet` index, `L < R < S`.
 */
export function compareTmTransitions(
	tapeAlphabet: readonly string[],
	a: TmTransitionEntry,
	b: TmTransitionEntry
): number {
	if (a.from !== b.from) return a.from - b.from;
	const len = Math.min(a.actions.length, b.actions.length);
	for (let i = 0; i < len; i++) {
		const diff =
			tapeIndex(tapeAlphabet, a.actions[i]!.read) - tapeIndex(tapeAlphabet, b.actions[i]!.read);
		if (diff !== 0) return diff;
	}
	if (a.actions.length !== b.actions.length) return a.actions.length - b.actions.length;
	for (let i = 0; i < len; i++) {
		const diff =
			tapeIndex(tapeAlphabet, a.actions[i]!.write) - tapeIndex(tapeAlphabet, b.actions[i]!.write);
		if (diff !== 0) return diff;
	}
	for (let i = 0; i < len; i++) {
		const diff = MOVE_ORDER[a.actions[i]!.move] - MOVE_ORDER[b.actions[i]!.move];
		if (diff !== 0) return diff;
	}
	return a.to - b.to;
}

/** Converts a `TmDocument` to the engine's `Tm` wire format (`engine/types.ts`). */
export function toEngineTm(doc: TmDocument): Tm {
	return {
		schemaVersion: 1,
		kind: 'tm',
		tapes: doc.tapes,
		headStart: doc.headStart,
		inputAlphabet: [...doc.inputAlphabet],
		tapeAlphabet: [...doc.tapeAlphabet],
		states: doc.states.map((s) => s.id),
		start: doc.start,
		halting: [...doc.accepting],
		rejecting: [...doc.rejecting],
		transitions: doc.transitions.map((t) => ({
			from: t.from,
			to: t.to,
			actions: t.actions.map((a) => ({ read: a.read, write: a.write, move: a.move }))
		}))
	};
}

const gridPlace = (index: number) => ({
	x: 100 + 130 * (index % 6),
	y: 100 + 130 * Math.floor(index / 6)
});

const clamp = (n: number) => Math.max(-LIMITS.coordinate, Math.min(LIMITS.coordinate, n));
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function repairNames(entries: { id: number; name: string }[]): string[] {
	const repaired = entries.map(({ id, name }) => {
		let text = String(name ?? '')
			.replace(/\p{Cc}/gu, '')
			.replace(LONE_SURROGATE, '')
			.trim();
		text = Array.from(text).slice(0, LIMITS.nameChars).join('').trim();
		return text === '' ? `q${id}` : text;
	});
	const taken = new Set<string>();
	const firsts = new Set<number>();
	repaired.forEach((name, i) => {
		if (!taken.has(name)) {
			taken.add(name);
			firsts.add(i);
		}
	});
	return repaired.map((name, i) => {
		if (firsts.has(i)) return name;
		for (let n = 2; ; n++) {
			const suffix = `_${n}`;
			const base = Array.from(name)
				.slice(0, LIMITS.nameChars - suffix.length)
				.join('');
			const candidate = base + suffix;
			if (!taken.has(candidate)) {
				taken.add(candidate);
				return candidate;
			}
		}
	});
}

/** Builds a `TmDocument` from the engine's `Tm` and optional state layout. */
export function fromEngineTm(tm: Tm, layout: readonly JffState[] = []): TmDocument {
	const places = new Map(layout.map((s) => [s.id, s]));
	const ids = [...tm.states].sort((a, b) => a - b);
	const names = repairNames(ids.map((id) => ({ id, name: places.get(id)?.name ?? `q${id}` })));
	const states = ids.map((id, index) => {
		const given = places.get(id);
		const place =
			given !== undefined &&
			Number.isFinite(given.x) &&
			Number.isFinite(given.y) &&
			isCoordinate(clamp(given.x)) &&
			isCoordinate(clamp(given.y))
				? { x: clamp(given.x), y: clamp(given.y) }
				: gridPlace(index);
		return stateEntry(id, names[index] ?? `q${id}`, place.x, place.y);
	});
	const inputAlphabet = [...tm.inputAlphabet];
	const tapeAlphabet = [...tm.tapeAlphabet];
	const transitions = tm.transitions
		.map((t) => tmTransitionEntry(t.from, t.to, t.actions))
		.sort((a, b) => compareTmTransitions(tapeAlphabet, a, b));

	return freezeTmDocument({
		schemaVersion: 1,
		kind: 'tm',
		title: '',
		tapes: tm.tapes,
		headStart: tm.headStart,
		inputAlphabet,
		tapeAlphabet,
		states,
		start: tm.start,
		accepting: [...tm.halting].sort((a, b) => a - b),
		rejecting: [...tm.rejecting].sort((a, b) => a - b),
		transitions,
		nextStateId: (ids[ids.length - 1] ?? -1) + 1
	});
}

/** Deep structural equality for TM documents. */
export function tmDocumentsEqual(a: TmDocument, b: TmDocument): boolean {
	if (a === b) return true;
	const same = <T>(x: readonly T[], y: readonly T[], equal: (p: T, q: T) => boolean) =>
		x === y || (x.length === y.length && x.every((item, i) => item === y[i] || equal(item, y[i]!)));
	return (
		a.schemaVersion === b.schemaVersion &&
		a.kind === b.kind &&
		a.title === b.title &&
		a.tapes === b.tapes &&
		a.headStart === b.headStart &&
		a.start === b.start &&
		a.nextStateId === b.nextStateId &&
		same(a.inputAlphabet, b.inputAlphabet, (p, q) => p === q) &&
		same(a.tapeAlphabet, b.tapeAlphabet, (p, q) => p === q) &&
		same(a.accepting, b.accepting, (p, q) => p === q) &&
		same(a.rejecting, b.rejecting, (p, q) => p === q) &&
		same(
			a.states,
			b.states,
			(p, q) => p.id === q.id && p.name === q.name && p.x === q.x && p.y === q.y
		) &&
		same(
			a.transitions,
			b.transitions,
			(p, q) =>
				p.from === q.from &&
				p.to === q.to &&
				same(
					p.actions,
					q.actions,
					(x, y) => x.read === y.read && x.write === y.write && x.move === y.move
				)
		)
	);
}

export function serializeTmDocument(doc: TmDocument): string {
	return JSON.stringify(doc);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const hasExactKeys = (value: Record<string, unknown>, keys: readonly string[]) => {
	const own = Object.keys(value);
	return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
};

const TM_DOCUMENT_KEYS = [
	'schemaVersion',
	'kind',
	'title',
	'tapes',
	'headStart',
	'inputAlphabet',
	'tapeAlphabet',
	'states',
	'start',
	'accepting',
	'rejecting',
	'transitions',
	'nextStateId'
] as const;

const isMove = (value: unknown): value is TmMove => value === 'L' || value === 'R' || value === 'S';

/** Reads a TM document from parsed JSON. Checks every field and limit; never throws. */
export function parseTmDocument(value: unknown): Result<TmDocument> {
	const invalid = (at: string): Result<TmDocument> => refuse('document.invalid_file', { at });
	if (!isRecord(value)) return invalid('document');
	if (
		Object.hasOwn(value, 'schemaVersion') &&
		value.schemaVersion !== 1 &&
		typeof value.schemaVersion === 'number'
	) {
		return refuse('tm_editor.unsupported_version', { version: value.schemaVersion });
	}
	if (!hasExactKeys(value, TM_DOCUMENT_KEYS)) return invalid('document');

	const {
		kind,
		title,
		tapes,
		headStart,
		inputAlphabet,
		tapeAlphabet,
		states,
		start,
		accepting,
		rejecting,
		transitions,
		nextStateId
	} = value;
	if (value.schemaVersion !== 1) return invalid('schemaVersion');
	if (kind !== 'tm') return invalid('kind');
	if (typeof title !== 'string' || !checkTitle(title).ok) return invalid('title');
	if (typeof tapes !== 'number' || !isTapeCount(tapes)) {
		return typeof tapes === 'number' && Number.isSafeInteger(tapes)
			? refuse('tm.unsupported_tapes', { tapes })
			: invalid('tapes');
	}
	if (headStart !== 'blankBefore' && headStart !== 'firstSymbol') return invalid('headStart');
	if (!Array.isArray(inputAlphabet)) return invalid('inputAlphabet');
	if (!Array.isArray(tapeAlphabet)) return invalid('tapeAlphabet');
	if (!Array.isArray(states)) return invalid('states');
	if (!Array.isArray(accepting)) return invalid('accepting');
	if (!Array.isArray(rejecting)) return invalid('rejecting');
	if (!Array.isArray(transitions)) return invalid('transitions');
	if (start !== null && !Number.isSafeInteger(start)) return invalid('start');
	if (!Number.isSafeInteger(nextStateId)) return invalid('nextStateId');

	const tooMany = (what: string, limit: number) =>
		refuse('document.limit_exceeded', { what, limit });
	if (states.length > LIMITS.states) return tooMany('states', LIMITS.states);
	if (transitions.length > LIMITS.transitions) return tooMany('transitions', LIMITS.transitions);
	if (inputAlphabet.length > LIMITS.symbols) return tooMany('symbols', LIMITS.symbols);
	if (tapeAlphabet.length > LIMITS.symbols) return tooMany('symbols', LIMITS.symbols);

	const tapeSymbols: string[] = [];
	const tapeSet = new Set<string>();
	for (const s of tapeAlphabet) {
		if (typeof s !== 'string') return invalid('tapeAlphabet');
		if (s === TM_BLANK) return refuse('tm.reserved_symbol', { symbol: TM_BLANK });
		if (!checkSymbol(s).ok || tapeSet.has(s)) return invalid('tapeAlphabet');
		tapeSet.add(s);
		tapeSymbols.push(s);
	}

	const inputSymbols: string[] = [];
	const inputSet = new Set<string>();
	for (const s of inputAlphabet) {
		if (typeof s !== 'string') return invalid('inputAlphabet');
		if (s === TM_BLANK) return refuse('tm.reserved_symbol', { symbol: TM_BLANK });
		if (!checkSymbol(s).ok || inputSet.has(s)) return invalid('inputAlphabet');
		if (!tapeSet.has(s)) return refuse('tm.input_symbol_not_in_tape', { symbol: s });
		inputSet.add(s);
		inputSymbols.push(s);
	}

	const stateEntries: StateEntry[] = [];
	const names = new Set<string>();
	const ids = new Set<number>();
	let previous = -1;
	for (const [i, s] of states.entries()) {
		if (!isRecord(s) || !hasExactKeys(s, ['id', 'name', 'x', 'y'])) return invalid(`states[${i}]`);
		if (
			typeof s.id !== 'number' ||
			!Number.isSafeInteger(s.id) ||
			typeof s.name !== 'string' ||
			typeof s.x !== 'number' ||
			typeof s.y !== 'number'
		) {
			return invalid(`states[${i}]`);
		}
		if (s.id < 0 || s.id > LIMITS.stateId || s.id <= previous) return invalid(`states[${i}]`);
		if (!checkName(s.name).ok || names.has(s.name)) return invalid(`states[${i}]`);
		if (!isCoordinate(s.x) || !isCoordinate(s.y)) return invalid(`states[${i}]`);
		previous = s.id;
		names.add(s.name);
		ids.add(s.id);
		stateEntries.push(stateEntry(s.id, s.name, s.x, s.y));
	}

	if (start !== null && (typeof start !== 'number' || !ids.has(start))) return invalid('start');

	const acceptingIds: number[] = [];
	const acceptingSet = new Set<number>();
	let lastAccepting = -1;
	for (const id of accepting) {
		if (
			typeof id !== 'number' ||
			!Number.isSafeInteger(id) ||
			!ids.has(id) ||
			id <= lastAccepting
		) {
			return invalid('accepting');
		}
		lastAccepting = id;
		acceptingSet.add(id);
		acceptingIds.push(id);
	}

	const rejectingIds: number[] = [];
	let lastRejecting = -1;
	for (const id of rejecting) {
		if (
			typeof id !== 'number' ||
			!Number.isSafeInteger(id) ||
			!ids.has(id) ||
			id <= lastRejecting
		) {
			return invalid('rejecting');
		}
		if (!acceptingSet.has(id)) return refuse('tm.rejecting_not_halting', { state: id });
		lastRejecting = id;
		rejectingIds.push(id);
	}

	if (typeof nextStateId !== 'number' || nextStateId <= previous || nextStateId > LIMITS.stateId) {
		return invalid('nextStateId');
	}

	const transitionEntries: TmTransitionEntry[] = [];
	let before: TmTransitionEntry | undefined;
	for (const [i, t] of transitions.entries()) {
		if (!isRecord(t) || !hasExactKeys(t, ['from', 'to', 'actions'])) {
			return invalid(`transitions[${i}]`);
		}
		if (
			typeof t.from !== 'number' ||
			!Number.isSafeInteger(t.from) ||
			typeof t.to !== 'number' ||
			!Number.isSafeInteger(t.to) ||
			!Array.isArray(t.actions)
		) {
			return invalid(`transitions[${i}]`);
		}
		if (!ids.has(t.from) || !ids.has(t.to)) return invalid(`transitions[${i}]`);
		if (t.actions.length !== tapes) {
			return refuse('tm.wrong_action_count', { from: t.from, to: t.to });
		}
		const actions: TmActionEntry[] = [];
		for (const a of t.actions) {
			if (!isRecord(a) || !hasExactKeys(a, ['read', 'write', 'move'])) {
				return invalid(`transitions[${i}]`);
			}
			if (
				(a.read !== null && typeof a.read !== 'string') ||
				(a.write !== null && typeof a.write !== 'string') ||
				!isMove(a.move)
			) {
				return invalid(`transitions[${i}]`);
			}
			if (a.read !== null) {
				const check = checkSymbol(a.read);
				if (!check.ok) return { ok: false, error: check.error };
				if (!tapeSet.has(a.read)) return refuse('tm.unknown_tape_symbol', { symbol: a.read });
			}
			if (a.write !== null) {
				const check = checkSymbol(a.write);
				if (!check.ok) return { ok: false, error: check.error };
				if (!tapeSet.has(a.write)) return refuse('tm.unknown_tape_symbol', { symbol: a.write });
			}
			actions.push(tmActionEntry(a.read, a.write, a.move));
		}

		const entry = tmTransitionEntry(t.from, t.to, actions);
		if (before !== undefined) {
			const cmp = compareTmTransitions(tapeSymbols, before, entry);
			if (cmp === 0) return refuse('tm_editor.duplicate_transition');
			if (cmp > 0) return invalid(`transitions[${i}]`);
		}
		before = entry;
		transitionEntries.push(entry);
	}

	return {
		ok: true,
		value: freezeTmDocument({
			schemaVersion: 1,
			kind: 'tm',
			title,
			tapes,
			headStart,
			inputAlphabet: inputSymbols,
			tapeAlphabet: tapeSymbols,
			states: stateEntries,
			start,
			accepting: acceptingIds,
			rejecting: rejectingIds,
			transitions: transitionEntries,
			nextStateId
		})
	};
}

/** Reads a TM document from JSON text: checks byte size first, then parses. Never throws. */
export function parseTmDocumentText(text: string): Result<TmDocument> {
	if (typeof text !== 'string') return refuse('document.invalid_file', { at: 'text' });
	const tooBig = () =>
		refuse('document.limit_exceeded', { what: 'bytes', limit: LIMITS.documentBytes });
	if (text.length > LIMITS.documentBytes) return tooBig();
	if (new TextEncoder().encode(text).length > LIMITS.documentBytes) return tooBig();
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return refuse('document.invalid_file', { at: 'json' });
	}
	return parseTmDocument(value);
}
