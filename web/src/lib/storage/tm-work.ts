// Opening and saving Turing machines on the device (record type 'tm' in the shared MachineStore).
// Mirrors `pda-work.ts`. Never touches FSM, PDA, or unknown records.
import { LIMITS } from '../editor/document.ts';
import { createTmDocument, parseTmDocument, serializeTmDocument } from '../editor/tm-document.ts';
import type { TmDocument } from '../editor/tm-document.ts';
import type { DocumentCodec } from './autosave.ts';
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
