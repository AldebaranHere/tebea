// TM-M2b: "Mesin saya" with Turing records. They are listed only in the Turing mode, the other modes'
// rows are never listed there, and a record of an unknown type is never listed, rewritten or deleted.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../editor/document.ts';
import { createPdaDocument } from '../editor/pda-document.ts';
import { createTmDocument } from '../editor/tm-document.ts';
import { aToBSample } from '../editor/tm-samples.ts';
import { listEntries, visibleEntries } from './library.ts';
import { createMachine } from './machines.ts';
import { createMemoryStore } from './memory.ts';
import { createPdaMachine } from './pda-work.ts';
import {
	createTmMachine,
	duplicateTmMachine,
	placeTmExample,
	readTmDocument,
	renameTmStored
} from './tm-work.ts';
import type { AnySavedMachine } from './store.ts';

async function mixed() {
	const store = createMemoryStore();
	const fsm = await createMachine(store, createDocument(), () => 100);
	const pda = await createPdaMachine(store, createPdaDocument(), () => 200);
	const tm = await createTmMachine(store, aToBSample(), () => 300);
	// A record of a type that this version does not know, as a later one may leave on the device.
	const unknown: AnySavedMachine = JSON.parse(JSON.stringify({ ...tm, id: 'zz', type: 'later' }));
	await store.put(unknown);
	return { store, fsm, pda, tm, unknown };
}

describe('Turing records in "Mesin saya"', () => {
	it('lists a Turing record only in the Turing mode, and nothing else there', async () => {
		const { store, fsm, pda, tm } = await mixed();
		const entries = await listEntries(store);
		expect(entries.map((e) => e.id).sort()).toEqual([fsm.id, pda.id, tm.id].sort());
		expect(visibleEntries(entries, 'tm', fsm.id).map((e) => e.id)).toEqual([tm.id]);
		expect(visibleEntries(entries, 'fsm', fsm.id).map((e) => e.id)).toEqual([pda.id, fsm.id]);
		expect(visibleEntries(entries, 'pda', fsm.id).map((e) => e.id)).toEqual([pda.id]);
		expect(entries.find((e) => e.id === tm.id)).toMatchObject({
			type: 'tm',
			kind: 'tm',
			readable: true,
			empty: false
		});
	});

	it('duplicates, renames and reads a Turing record, and leaves an unknown one as it is', async () => {
		const { store, tm, unknown } = await mixed();
		const copy = await duplicateTmMachine(store, tm.id, () => 400);
		expect(copy?.title).toBe('Ubah a menjadi b (salinan)');
		expect(await renameTmStored(store, tm.id, 'Baru')).toBeNull();
		expect((await readTmDocument(store, tm.id))?.title).toBe('Baru');

		expect(await duplicateTmMachine(store, unknown.id)).toBeUndefined();
		expect(await renameTmStored(store, unknown.id, 'x')).toMatchObject({ key: 'library.missing' });
		expect(await readTmDocument(store, unknown.id)).toBeNull();
		expect(await store.get(unknown.id)).toEqual(unknown);
	});

	it('puts an example in the empty untouched record, otherwise in a new one', async () => {
		const store = createMemoryStore();
		const empty = await createTmMachine(store, createTmDocument(), () => 100);
		const first = await placeTmExample(store, empty.id, aToBSample(), () => 200);
		expect(first).toMatchObject({ replaced: true, record: { id: empty.id } });
		const second = await placeTmExample(store, empty.id, aToBSample(), () => 300);
		expect(second.replaced).toBe(false);
		expect(await store.list()).toHaveLength(2);
	});
});
