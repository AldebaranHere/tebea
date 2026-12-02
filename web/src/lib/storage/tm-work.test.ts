import { describe, expect, it } from 'vitest';
import { applyTmCommand } from '../editor/tm-commands.ts';
import { createTmDocument, serializeTmDocument } from '../editor/tm-document.ts';
import { createAutosave } from './autosave.ts';
import { listEntries } from './library.ts';
import { openLatest } from './machines.ts';
import { createMemoryStore } from './memory.ts';
import { openLatestPda } from './pda-work.ts';
import { openQuestionWork } from './question-work.ts';
import { isFsmRecord, isPdaRecord, isTmRecord } from './store.ts';
import type { AnySavedMachine, SavedTmMachine } from './store.ts';
import { createTmMachine, openLatestTm, readStoredTm, tmDocumentCodec } from './tm-work.ts';
import { createDocument } from '../editor/document.ts';

describe('Turing storage and isolation from FSM, PDA, and questions', () => {
	it('creates, opens, reads, and autosaves TM records without FSM-only fields', async () => {
		const store = createMemoryStore();
		const opened = await openLatestTm(store, () => 1000);
		expect(opened.record.type).toBe('tm');
		expect(opened.record.kind).toBe('tm');
		expect(opened.doc.headStart).toBe('blankBefore');
		expect(readStoredTm(opened.record.doc).ok).toBe(true);

		const autosave = createAutosave({
			store,
			base: opened.record,
			codec: tmDocumentCodec,
			delayMs: 1,
			now: () => 2000
		});
		const nextDoc = applyTmCommand(opened.doc, { type: 'addState', x: 50, y: 60, name: 's0' });
		expect(nextDoc.ok).toBe(true);
		autosave.schedule((nextDoc as { ok: true; doc: typeof opened.doc }).doc);
		await autosave.flush();
		autosave.dispose();

		const saved = await store.get(opened.record.id);
		expect(saved && isTmRecord(saved)).toBe(true);
		expect(saved && 'tests' in saved).toBe(false);
		expect(saved && 'progress' in saved).toBe(false);
		expect(saved && 'titles' in saved).toBe(false);
		const reopened = await openLatestTm(store, () => 3000);
		expect(reopened.doc.states).toHaveLength(1);
		expect(reopened.doc.states[0]?.name).toBe('s0');
	});

	it('leaves a stored tm record and unknown record byte-identical across FSM, PDA, listEntries, and question work', async () => {
		const store = createMemoryStore();
		const tmDoc = createTmDocument();
		const tmRecord: SavedTmMachine = await createTmMachine(store, tmDoc, () => 5000);
		const tmBefore = JSON.stringify(await store.get(tmRecord.id));

		// Also store an unknown future record type to ensure it is never listed, rewritten, or deleted.
		const unknownRecord: AnySavedMachine = JSON.parse(
			JSON.stringify({
				id: 'unknown-future-1',
				recordVersion: 1,
				type: 'tm-macro',
				title: 'Future macro',
				kind: 'tm-macro',
				createdAt: 4000,
				updatedAt: 4000,
				openedAt: 4000,
				doc: '{"schemaVersion":1,"kind":"tm-macro"}'
			})
		);
		await store.put(unknownRecord);
		const unknownBefore = JSON.stringify(await store.get('unknown-future-1'));

		expect(isFsmRecord(tmRecord)).toBe(false);
		expect(isPdaRecord(tmRecord)).toBe(false);
		expect(isTmRecord(tmRecord)).toBe(true);
		expect(isFsmRecord(unknownRecord)).toBe(false);

		// FSM openLatest, PDA openLatestPda, question work, and listEntries ignore tm and unknown records
		const fsm = await openLatest(
			store,
			() => ({ doc: createDocument() }),
			() => 6000
		);
		const pda = await openLatestPda(store, () => 6001);
		await openQuestionWork(
			store,
			{
				id: 'q-1',
				title: { id: 'Soal 1', en: 'Question 1' },
				type: 'build-dfsm',
				alphabet: ['0', '1']
			},
			() => 6002
		);
		const entries = await listEntries(store);

		// TM-M2b: the Turing record is a row now (only the Turing mode shows it, tm-library.test.ts).
		expect(entries.map((e) => e.id).sort()).toEqual(
			[fsm.record.id, pda.record.id, tmRecord.id].sort()
		);
		expect(entries.some((e) => e.id === 'unknown-future-1')).toBe(false);

		// Both tmRecord and unknownRecord remain byte-identical in the store
		expect(JSON.stringify(await store.get(tmRecord.id))).toBe(tmBefore);
		expect(JSON.stringify(await store.get('unknown-future-1'))).toBe(unknownBefore);
		expect(serializeTmDocument(tmDoc)).toBe(tmRecord.doc);
	});
});
