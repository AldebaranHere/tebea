// Opening and saving Turing machines on the device (record type 'tm' in the shared MachineStore).
// Mirrors `pda-work.ts`. Never touches FSM, PDA, or unknown records.
import { LIMITS } from '../editor/document.ts';
import { applyTmCommand } from '../editor/tm-commands.ts';
import { createTmDocument, parseTmDocument, serializeTmDocument } from '../editor/tm-document.ts';
import type { TmDocument } from '../editor/tm-document.ts';
import type { DocumentCodec } from './autosave.ts';
import type { Problem } from './library.ts';
import { isTmRecord, newId } from './store.ts';
import type { MachineStore, SavedTmMachine } from './store.ts';

export const CURRENT_TM_VERSION = 1;

export type Unreadable = 'corrupt' | 'newer' | 'unsupported';
export type TmReadResult = { ok: true; doc: TmDocument } | { ok: false; reason: Unreadable };

export interface SkippedTm {
	id: string;
	title: string;
	reason: Unreadable;
}

export interface OpenedTm {
	record: SavedTmMachine;
	doc: TmDocument;
	skipped: SkippedTm[];
}

export const tmDocumentCodec: DocumentCodec<TmDocument, SavedTmMachine> = {
	serialize: serializeTmDocument,
	apply(record, doc) {
		record.title = doc.title;
		record.kind = 'tm';
	}
};

/** Reads the text of a saved TM document. Never throws. */
export function readStoredTm(text: string): TmReadResult {
	const corrupt: TmReadResult = { ok: false, reason: 'corrupt' };
	if (typeof text !== 'string' || text.length > LIMITS.documentBytes) return corrupt;

	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return corrupt;
	}

	if (typeof value !== 'object' || value === null || Array.isArray(value)) return corrupt;
	if (!('schemaVersion' in value)) return corrupt;

	const version = value.schemaVersion;
	if (typeof version !== 'number' || !Number.isInteger(version)) return corrupt;
	if (version > CURRENT_TM_VERSION) return { ok: false, reason: 'newer' };
	if (version < CURRENT_TM_VERSION) return { ok: false, reason: 'unsupported' };

	const parsed = parseTmDocument(value);
	if (!parsed.ok) return corrupt;
	return { ok: true, doc: parsed.value };
}

/** Saves a TM document as a new record in the store. */
export async function createTmMachine(
	store: MachineStore,
	doc: TmDocument,
	now: () => number = Date.now
): Promise<SavedTmMachine> {
	const time = now();
	const record: SavedTmMachine = {
		id: newId(),
		recordVersion: 1,
		type: 'tm',
		title: doc.title,
		kind: 'tm',
		createdAt: time,
		updatedAt: time,
		openedAt: time,
		doc: serializeTmDocument(doc)
	};
	await store.put(record);
	return record;
}

/** The document of a record that was just written; a failure here is a bug of this module. */
function readWritten(record: SavedTmMachine): TmDocument {
	const read = readStoredTm(record.doc);
	if (!read.ok) throw new Error('placeTmExample: the document just written is unreadable');
	return read.doc;
}

/**
 * Opens an example from the first-run card: in the place of the current Turing record when that is
 * empty and untouched, otherwise as a machine of its own (as `placePdaExample`). A refused write
 * rejects and leaves the current record as it was.
 */
export async function placeTmExample(
	store: MachineStore,
	openId: string | undefined,
	doc: TmDocument,
	now: () => number = Date.now
): Promise<{ record: SavedTmMachine; doc: TmDocument; replaced: boolean }> {
	const current = openId === undefined ? undefined : await store.get(openId);
	if (current && isTmRecord(current) && current.title === '') {
		const read = readStoredTm(current.doc);
		if (read.ok && read.doc.states.length === 0 && read.doc.tapeAlphabet.length === 0) {
			const time = now();
			const record: SavedTmMachine = {
				...current,
				title: doc.title,
				updatedAt: time,
				openedAt: time,
				doc: serializeTmDocument(doc)
			};
			await store.put(record);
			return { record, doc: readWritten(record), replaced: true };
		}
	}
	const record = await createTmMachine(store, doc, now);
	return { record, doc: readWritten(record), replaced: false };
}

const SUFFIX = ' (salinan)';

/** A copy under a new id, titled "… (salinan)", listed right under the original and not opened. */
export async function duplicateTmMachine(
	store: MachineStore,
	id: string,
	now: () => number = Date.now
): Promise<SavedTmMachine | undefined> {
	const source = await store.get(id);
	if (!source || !isTmRecord(source)) return undefined;
	const read = readStoredTm(source.doc);
	if (!read.ok) return undefined;
	const room = LIMITS.titleChars - [...SUFFIX].length;
	const title = [...read.doc.title].slice(0, room).join('') + SUFFIX;
	const titled = applyTmCommand(read.doc, { type: 'setTitle', title });
	if (!titled.ok) return undefined;
	const time = now();
	const record: SavedTmMachine = {
		id: newId(),
		recordVersion: 1,
		type: 'tm',
		title,
		kind: 'tm',
		createdAt: time,
		updatedAt: time,
		openedAt: source.openedAt - 1,
		doc: serializeTmDocument(titled.doc)
	};
	await store.put(record);
	return record;
}

/** Changes the title of a Turing machine that is not open. Returns why it was refused, or null. */
export async function renameTmStored(
	store: MachineStore,
	id: string,
	title: string,
	now: () => number = Date.now
): Promise<Problem | null> {
	const source = await store.get(id);
	if (!source || !isTmRecord(source)) return { key: 'library.missing', params: {} };
	const read = readStoredTm(source.doc);
	if (!read.ok) return { key: 'library.unreadable', params: {} };
	const result = applyTmCommand(read.doc, { type: 'setTitle', title });
	if (!result.ok) {
		return { key: result.error.key, params: result.error.params as Problem['params'] };
	}
	await store.put({ ...source, title, updatedAt: now(), doc: serializeTmDocument(result.doc) });
	return null;
}

/** A saved Turing machine, read by id; null when it is gone, not a TM, or cannot be read. */
export async function readTmDocument(store: MachineStore, id: string): Promise<TmDocument | null> {
	const record = await store.get(id);
	if (!record || !isTmRecord(record)) return null;
	const read = readStoredTm(record.doc);
	return read.ok ? read.doc : null;
}

/** Opens the most recently opened readable TM record, or creates an empty blankBefore TM. */
export async function openLatestTm(
	store: MachineStore,
	now: () => number = Date.now
): Promise<OpenedTm> {
	const records = (await store.list())
		.filter(isTmRecord)
		.sort((a, b) => b.openedAt - a.openedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

	const skipped: SkippedTm[] = [];
	for (const record of records) {
		const read = readStoredTm(record.doc);
		if (!read.ok) {
			skipped.push({ id: record.id, title: record.title, reason: read.reason });
			continue;
		}
		const opened: SavedTmMachine = { ...record, openedAt: now() };
		try {
			await store.put(opened);
		} catch {
			// A refused write does not stop it from opening.
		}
		return { record: opened, doc: read.doc, skipped };
	}

	const emptyDoc = createTmDocument();
	const time = now();
	const fallbackRecord: SavedTmMachine = {
		id: newId(),
		recordVersion: 1,
		type: 'tm',
		title: emptyDoc.title,
		kind: 'tm',
		createdAt: time,
		updatedAt: time,
		openedAt: time,
		doc: serializeTmDocument(emptyDoc)
	};
	try {
		await store.put(fallbackRecord);
	} catch {
		// A refused fallback write does not stop it from opening.
	}
	return { record: fallbackRecord, doc: emptyDoc, skipped };
}
