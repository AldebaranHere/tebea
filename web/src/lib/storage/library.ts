// What the list "Mesin saya" does to the saved machines, with no DOM and no framework: list them,
// duplicate, rename, delete (with a time to undo), and say how long ago. The machine that is open
// is not changed here (its title goes through the editor, so that undo works).
import { applyCommand } from '../editor/commands.ts';
import { LIMITS, serializeDocument } from '../editor/document.ts';
import type { Kind } from '../editor/document.ts';
import type { PdaKind } from '../editor/pda-document.ts';
import { readTests } from '../editor/test-list.ts';
import { readStoredDocument } from './migrate.ts';
import { isQuestionRecord } from './question-work.ts';
import type { Unreadable } from './migrate.ts';
import { isFsmRecord, isPdaRecord, isTmRecord, newId } from './store.ts';
import type {
	MachineStore,
	SavedFsmMachine,
	SavedMachine,
	SavedPdaMachine,
	SavedTmMachine,
	Titles
} from './store.ts';

/** What a row of the list needs. */
export interface Entry {
	id: string;
	type?: 'fsm' | 'pda' | 'tm';
	title: string;
	kind: Kind | PdaKind | 'tm';
	updatedAt: number;
	openedAt: number;
	/** Set for a machine from our content: the page shows the title of its language. */
	titles?: Titles;
	readable: boolean;
	/** Why a machine cannot be opened (it is kept as it is). */
	reason?: Unreadable;
	/**
	 * A readable FSM with no state and no transition: a machine that the student has not touched.
	 * Always false for a PDA or a Turing record (T-084).
	 */
	empty: boolean;
}

/** A message of the list, as a key with parameters. */
export interface Problem {
	key: string;
	params: Record<string, string | number>;
}

/** The cheap check of a PDA or Turing record for its row; opening it parses it whole. */
function checkStoredShape(text: string): { ok: true } | { ok: false; reason: Unreadable } {
	if (typeof text !== 'string' || text.length > LIMITS.documentBytes) {
		return { ok: false, reason: 'corrupt' };
	}
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return { ok: false, reason: 'corrupt' };
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return { ok: false, reason: 'corrupt' };
	}
	if (!('schemaVersion' in value)) return { ok: false, reason: 'corrupt' };
	const version = (value as { schemaVersion: unknown }).schemaVersion;
	if (typeof version !== 'number' || !Number.isInteger(version)) {
		return { ok: false, reason: 'corrupt' };
	}
	if (version > 1) return { ok: false, reason: 'newer' };
	if (version < 1) return { ok: false, reason: 'unsupported' };
	if (!('states' in value) || !Array.isArray((value as { states: unknown }).states)) {
		return { ok: false, reason: 'corrupt' };
	}
	return { ok: true };
}

/** The machines, the one opened last first. A machine that cannot be read is in the list, marked. */
export async function listEntries(store: MachineStore): Promise<Entry[]> {
	// The machines of the questions are not in the list of the student (question-work.ts).
	// Build rows only for known types; unknown types are left untouched.
	const records = (await store.list()).filter(
		(record): record is SavedFsmMachine | SavedPdaMachine | SavedTmMachine =>
			!isQuestionRecord(record.id) &&
			(isFsmRecord(record) || isPdaRecord(record) || isTmRecord(record))
	);
	return records
		.map((record): Entry => {
			if (isPdaRecord(record) || isTmRecord(record)) {
				const read = checkStoredShape(record.doc);
				return {
					id: record.id,
					type: record.type,
					title: record.title,
					kind: record.kind,
					updatedAt: record.updatedAt,
					openedAt: record.openedAt,
					empty: false,
					readable: read.ok,
					...(read.ok ? {} : { reason: read.reason })
				};
			}
			const read = readStoredDocument(record.doc);
			return {
				id: record.id,
				type: 'fsm',
				title: record.title,
				kind: record.kind,
				updatedAt: record.updatedAt,
				openedAt: record.openedAt,
				// The parse above is what makes "readable"; the counts come with it, so this costs no second read.
				empty: read.ok && read.doc.states.length === 0 && read.doc.transitions.length === 0,
				...(record.titles ? { titles: record.titles } : {}),
				readable: read.ok,
				...(read.ok ? {} : { reason: read.reason })
			};
		})
		.sort((a, b) => b.openedAt - a.openedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * The rows the list shows. Turing records are listed in the Turing mode only, and it lists nothing
 * else. In the PDA mode it leaves out the FSM record that is the library's current one while the
 * student has not touched it: a student who only uses the PDA never made it (T-084).
 */
export function visibleEntries(
	entries: readonly Entry[],
	mode: 'fsm' | 'pda' | 'tm',
	currentFsmId: string | undefined
): Entry[] {
	const shown = entries.filter((entry) => (entry.type === 'tm') === (mode === 'tm'));
	if (mode !== 'pda') return shown;
	return shown.filter(
		(entry) => !(entry.type !== 'pda' && entry.id === currentFsmId && entry.empty)
	);
}

const SUFFIX = ' (salinan)';

/**
 * A copy under a new id, with the title "… (salinan)". It is not opened: in the list it sits right
 * under the original. Nothing is made for a machine that is gone or cannot be read.
 */
export async function duplicateMachine(
	store: MachineStore,
	id: string,
	now: () => number = Date.now
): Promise<SavedFsmMachine | undefined> {
	const source = await store.get(id);
	if (!source || !isFsmRecord(source)) return undefined;
	const read = readStoredDocument(source.doc);
	if (!read.ok) return undefined;
	const room = LIMITS.titleChars - [...SUFFIX].length;
	const title = [...read.doc.title].slice(0, room).join('') + SUFFIX;
	const titled = applyCommand(read.doc, { type: 'setTitle', title });
	if (!titled.ok) return undefined;
	const time = now();
	const record: SavedFsmMachine = {
		id: newId(),
		recordVersion: 1,
		title,
		kind: titled.doc.kind,
		createdAt: time,
		updatedAt: time,
		openedAt: source.openedAt - 1,
		doc: serializeDocument(titled.doc)
	};
	// The strings that the machine is tested with go with the copy (the record may hold a bad field).
	const tests = readTests(source.tests);
	if (tests.length > 0) record.tests = tests;
	await store.put(record);
	return record;
}

/** Changes the title of a machine that is not open. Returns why it was refused, or null. */
export async function renameStored(
	store: MachineStore,
	id: string,
	title: string,
	now: () => number = Date.now
): Promise<Problem | null> {
	const source = await store.get(id);
	if (!source || !isFsmRecord(source)) return { key: 'library.missing', params: {} };
	const read = readStoredDocument(source.doc);
	if (!read.ok) return { key: 'library.unreadable', params: {} };
	const result = applyCommand(read.doc, { type: 'setTitle', title });
	if (!result.ok)
		return { key: result.error.key, params: result.error.params as Problem['params'] };
	const renamed: SavedMachine = {
		...source,
		title,
		updatedAt: now(),
		doc: serializeDocument(result.doc)
	};
	// A title that the user chooses is theirs: the titles of the content are not kept.
	if (!source.titles || (title !== source.titles.id && title !== source.titles.en))
		delete renamed.titles;
	await store.put(renamed);
	return null;
}

export async function deleteStored(store: MachineStore, id: string): Promise<void> {
	await store.delete(id);
}

export interface PendingDeletes {
	/** The machine leaves the list now, and is removed for good when the time ends. */
	begin(id: string): void;
	undo(id: string): void;
	isPending(id: string): boolean;
	ids(): string[];
	/** Stops every timer. A machine that is waiting is kept: nothing is removed unless its time ends. */
	dispose(): void;
}

/**
 * Delete with a time to undo. Closing the page inside the time keeps the machine, which is the safe
 * direction: it is never removed unless the time ends.
 */
export function createPendingDeletes(options: {
	store: MachineStore;
	delayMs?: number;
	onChange: () => void;
}): PendingDeletes {
	const { store, delayMs = 6000, onChange } = options;
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	let disposed = false;

	return {
		begin(id) {
			if (disposed || timers.has(id)) return;
			timers.set(
				id,
				setTimeout(async () => {
					try {
						await store.delete(id);
					} catch {
						// It could not be removed: it comes back to the list.
					}
					timers.delete(id);
					onChange();
				}, delayMs)
			);
			onChange();
		},
		undo(id) {
			const timer = timers.get(id);
			if (timer === undefined) return;
			clearTimeout(timer);
			timers.delete(id);
			onChange();
		},
		isPending: (id) => timers.has(id),
		ids: () => [...timers.keys()],
		dispose() {
			disposed = true;
			for (const timer of timers.values()) clearTimeout(timer);
			timers.clear();
		}
	};
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long ago, as a message key and a number, in the biggest whole unit. */
export function relativeTime(then: number, now: number): { key: string; n: number } {
	const gap = now - then;
	if (gap < MINUTE) return { key: 'library.when_now', n: 0 };
	if (gap < HOUR) return { key: 'library.when_minutes', n: Math.floor(gap / MINUTE) };
	if (gap < DAY) return { key: 'library.when_hours', n: Math.floor(gap / HOUR) };
	const days = Math.floor(gap / DAY);
	if (days === 1) return { key: 'library.when_yesterday', n: 1 };
	if (days < 30) return { key: 'library.when_days', n: days };
	return { key: 'library.when_long', n: days };
}
