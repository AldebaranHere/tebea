import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endsWith01 } from '../editor/diagram/samples.ts';
import { wcwrSample } from '../editor/pda-samples.ts';
import { serializePdaDocument, toEnginePda } from '../editor/pda-document.ts';
import { toMachine } from '../editor/document.ts';
import type { EngineResult, Jff, PdaJff } from '../engine/types.ts';
import type { WorkstationMode } from '../workstation-mode.ts';
import { createMachine } from '../storage/machines.ts';
import { createMemoryStore } from '../storage/memory.ts';
import { isPdaRecord } from '../storage/store.ts';
import type { MachineStore } from '../storage/store.ts';
import type { Problem } from '../storage/library.ts';
import type { OpenFromFileContext } from './open-from-file.ts';
import { openFromFile } from './open-from-file.ts';
import '../i18n/tm-messages.ts';
import { serializeTmDocument } from '../editor/tm-document.ts';
import { aToBSample } from '../editor/tm-samples.ts';
import { isTmRecord } from '../storage/store.ts';
import { FILE_BYTE_LIMIT } from './open-file.ts';

const engineMock = vi.hoisted(() => ({
	importJff: vi.fn(),
	importPdaJff: vi.fn(),
	exportPdaJff: vi.fn()
}));
vi.mock('../engine/client.ts', () => ({ engine: engineMock }));
const tmImport = vi.hoisted(() => vi.fn());
vi.mock('../engine/tm-client.ts', () => ({ tmEngine: { importTmJff: tmImport } }));

const pdaJffText = `<structure><type>pda</type><automaton><state id="0" name="q0"><initial/></state></automaton></structure>`;
const fsmJffText = `<structure><type>fa</type><automaton/></structure>`;

const jffOf = (): PdaJff => ({
	pda: toEnginePda(wcwrSample()),
	states: wcwrSample().states.map(({ id, name, x, y }) => ({ id, name, x, y }))
});

const fsmOf = (): Jff => ({
	fsm: toMachine(endsWith01()),
	states: endsWith01().states.map(({ id, name, x, y }) => ({ id, name, x, y })),
	notes: []
});

/** What the page gives the opener: the real pieces, with the pieces the opener must call kept visible. */
function fakeLibrary(store: MachineStore) {
	const library = {
		store,
		problem: null as Problem | null,
		hidden: 0,
		openDocument: vi.fn(async (): Promise<Problem | null> => null),
		hide() {
			this.hidden += 1;
		}
	};
	return library;
}

function fakeContext(library: ReturnType<typeof fakeLibrary>, mode: WorkstationMode) {
	const selectMode = vi.fn(async () => {});
	const notice = vi.fn();
	const notes = vi.fn();
	const requestPda = vi.fn();
	const context: OpenFromFileContext = {
		library,
		mode: () => mode,
		selectMode,
		notice,
		notes,
		requestPda,
		untitled: 'Mesin tanpa judul'
	};
	return { context, selectMode, notice, notes, requestPda };
}

const file = (name: string, text: string) => ({
	name,
	size: new TextEncoder().encode(text).length,
	text: async () => text
});

beforeEach(() => {
	engineMock.importJff.mockReset();
	engineMock.importPdaJff.mockReset();
	engineMock.exportPdaJff.mockReset();
});

describe('openFromFile: a PDA file (F4, F5)', () => {
	it('in the FSM mode makes exactly one new PDA record, closes the list, clears an older failure and opens it', async () => {
		const store = createMemoryStore();
		await createMachine(store, endsWith01());
		const library = fakeLibrary(store);
		library.problem = { key: 'library.unreadable', params: {} };
		const { context, selectMode, notice, requestPda } = fakeContext(library, 'fsm');
		engineMock.importPdaJff.mockResolvedValue({
			ok: true,
			value: jffOf()
		} satisfies EngineResult<PdaJff>);

		await openFromFile(file('Mesin Uji.jff', pdaJffText), context);

		const records = await store.list();
		expect(records).toHaveLength(2);
		expect(records.filter(isPdaRecord)).toHaveLength(1);
		expect(library.hidden).toBe(1);
		expect(library.problem).toBeNull();
		expect(selectMode).toHaveBeenCalledWith('pda');
		expect(requestPda).toHaveBeenCalledWith(records.find(isPdaRecord)!.id);
		expect(notice).toHaveBeenCalledWith({
			key: 'import.opened',
			params: { title: 'Mesin Uji' }
		});
	});

	it('in the PDA mode adds the record without switching the mode again', async () => {
		const store = createMemoryStore();
		const library = fakeLibrary(store);
		const { context, selectMode, notice, requestPda } = fakeContext(library, 'pda');
		engineMock.importPdaJff.mockResolvedValue({
			ok: true,
			value: jffOf()
		} satisfies EngineResult<PdaJff>);

		await openFromFile(file('pda.json', serializePdaDocument(wcwrSample('PDA uji'))), context);

		expect((await store.list()).filter(isPdaRecord)).toHaveLength(1);
		expect(selectMode).not.toHaveBeenCalled();
		expect(requestPda).toHaveBeenCalledTimes(1);
		expect(notice).toHaveBeenCalledWith({ key: 'import.opened', params: { title: 'PDA uji' } });
	});

	it('writes nothing and keeps the list open when the file fails', async () => {
		const store = createMemoryStore();
		await createMachine(store, endsWith01());
		const library = fakeLibrary(store);
		const { context, selectMode, notice, requestPda } = fakeContext(library, 'fsm');
		engineMock.importPdaJff.mockResolvedValue({
			ok: false,
			error: { key: 'jff.pda_read_not_single', params: { label: 'ab', from: 0, to: 1 } }
		} satisfies EngineResult<PdaJff>);

		await openFromFile(file('a.jff', pdaJffText), context);

		expect(await store.list()).toHaveLength(1);
		expect(library.hidden).toBe(0);
		expect(library.problem).toEqual({
			key: 'jff.pda_read_not_single',
			params: { label: 'ab', from: 0, to: 1 }
		});
		expect(selectMode).not.toHaveBeenCalled();
		expect(requestPda).not.toHaveBeenCalled();
		expect(notice).not.toHaveBeenCalled();
	});

	it('shows a message without text as the calm unreadable, not as a raw key', async () => {
		const store = createMemoryStore();
		const library = fakeLibrary(store);
		const { context } = fakeContext(library, 'fsm');
		engineMock.importPdaJff.mockResolvedValue({
			ok: false,
			error: { key: 'machine.unknown_symbol', params: { symbol: 'A' } }
		} satisfies EngineResult<PdaJff>);

		await openFromFile(file('a.jff', pdaJffText), context);

		expect(library.problem).toEqual({ key: 'import.unreadable', params: {} });
	});

	it('says storage.failed and writes nothing when the store refuses the write', async () => {
		const store = createMemoryStore();
		await createMachine(store, endsWith01());
		const failing: MachineStore = {
			...store,
			put: async () => {
				throw new Error('refused');
			}
		};
		const library = fakeLibrary(failing);
		const { context, selectMode, requestPda } = fakeContext(library, 'fsm');
		engineMock.importPdaJff.mockResolvedValue({
			ok: true,
			value: jffOf()
		} satisfies EngineResult<PdaJff>);

		await openFromFile(file('a.jff', pdaJffText), context);

		expect(await failing.list()).toHaveLength(1);
		expect(library.problem).toEqual({ key: 'storage.failed', params: {} });
		expect(library.hidden).toBe(0);
		expect(selectMode).not.toHaveBeenCalled();
		expect(requestPda).not.toHaveBeenCalled();
	});
});

describe('openFromFile: a finite automaton file (F4, F5)', () => {
	it('in the FSM mode opens the machine as today, with its notes and the notice', async () => {
		const store = createMemoryStore();
		await createMachine(store, endsWith01());
		const library = fakeLibrary(store);
		const { context, selectMode, notice, notes } = fakeContext(library, 'fsm');
		engineMock.importJff.mockResolvedValue({
			ok: true,
			value: fsmOf()
		} satisfies EngineResult<Jff>);

		await openFromFile(file('Mesin FSM.jff', fsmJffText), context);

		expect(library.openDocument).toHaveBeenCalledTimes(1);
		expect(selectMode).not.toHaveBeenCalled();
		expect(notes).toHaveBeenCalledWith([]);
		expect(notice).toHaveBeenCalledWith({ key: 'import.opened', params: { title: 'Mesin FSM' } });
	});

	it('in the PDA mode opens it and switches to the FSM mode, and makes no PDA record', async () => {
		const store = createMemoryStore();
		const library = fakeLibrary(store);
		const { context, selectMode, notice } = fakeContext(library, 'pda');
		engineMock.importJff.mockResolvedValue({
			ok: true,
			value: fsmOf()
		} satisfies EngineResult<Jff>);

		await openFromFile(file('Mesin FSM.jff', fsmJffText), context);

		expect(library.openDocument).toHaveBeenCalledTimes(1);
		expect(selectMode).toHaveBeenCalledWith('fsm');
		expect((await store.list()).filter(isPdaRecord)).toHaveLength(0);
		expect(notice).toHaveBeenCalledWith({ key: 'import.opened', params: { title: 'Mesin FSM' } });
	});

	it('in the PDA mode does not switch when the FSM file failed', async () => {
		const store = createMemoryStore();
		const library = fakeLibrary(store);
		const { context, selectMode } = fakeContext(library, 'pda');
		engineMock.importJff.mockResolvedValue({
			ok: false,
			error: { key: 'jff.xml_invalid', params: { line: 1, column: 2 } }
		} satisfies EngineResult<Jff>);

		await openFromFile(file('a.jff', '<structure'), context);

		expect(selectMode).not.toHaveBeenCalled();
		expect(library.problem).toEqual({ key: 'jff.xml_invalid', params: { line: 1, column: 2 } });
	});
});

describe('openFromFile: a refusal writes nothing (F4)', () => {
	it('writes no record, opens nothing and says why, for each hostile file', async () => {
		const store = createMemoryStore();
		await createMachine(store, endsWith01());
		const library = fakeLibrary(store);
		const { context, selectMode, notice, requestPda } = fakeContext(library, 'fsm');

		// Over the size limit with a name that does not say: refused, and never read.
		let bigReads = 0;
		await openFromFile(
			{
				name: 'foto.jpg',
				size: FILE_BYTE_LIMIT + 1,
				text: async () => ((bigReads += 1), '<structure/>')
			},
			context
		);
		expect(library.problem).toEqual({ key: 'import.too_big', params: { limit: FILE_BYTE_LIMIT } });
		expect(bigReads).toBe(0);

		// A binary text named like a downloaded .jff: neither kind.
		await openFromFile({ name: 'x.jff.xml', size: 2, text: async () => '\u0000\u0000' }, context);
		expect(library.problem).toEqual({ key: 'import.unknown_type', params: {} });

		// A broken XML named like a downloaded .jff: the engine's message.
		engineMock.importJff.mockResolvedValue({
			ok: false,
			error: { key: 'jff.xml_invalid', params: { line: 1, column: 1 } }
		} satisfies EngineResult<Jff>);
		await openFromFile({ name: 'x.jff.xml', size: 7, text: async () => '<broken' }, context);
		expect(library.problem).toEqual({ key: 'jff.xml_invalid', params: { line: 1, column: 1 } });

		// Nothing was written, opened or announced, in all three.
		expect(await store.list()).toHaveLength(1);
		expect(library.hidden).toBe(0);
		expect(selectMode).not.toHaveBeenCalled();
		expect(requestPda).not.toHaveBeenCalled();
		expect(notice).not.toHaveBeenCalled();
	});
});

describe('openFromFile: a Turing file (TM-M2b AC2)', () => {
	const tmFile = () => file('m.json', serializeTmDocument(aToBSample()));

	it('in the Turing mode makes one Turing record and opens it', async () => {
		const store = createMemoryStore();
		const open = vi.fn(async (): Promise<Problem | null> => null);
		const library = { ...fakeLibrary(store), tm: { open } };
		const { context, selectMode, notice } = fakeContext(library, 'tm');

		await openFromFile(tmFile(), context);

		const records = await store.list();
		expect(records.filter(isTmRecord)).toHaveLength(1);
		expect(open).toHaveBeenCalledWith(records[0]!.id);
		expect(selectMode).not.toHaveBeenCalled();
		expect(notice).toHaveBeenCalledWith({
			key: 'import.opened',
			params: { title: 'Ubah a menjadi b' }
		});
	});

	it('shows the words of a Turing refusal and writes nothing', async () => {
		const store = createMemoryStore();
		const library = fakeLibrary(store);
		const { context } = fakeContext(library, 'tm');
		tmImport.mockResolvedValue({ ok: false, error: { key: 'tm.jff_wildcard', params: {} } });

		await openFromFile(file('w.jff', '<structure><type>turing</type></structure>'), context);

		expect(library.problem).toEqual({ key: 'tm.jff_wildcard', params: {} });
		expect(await store.list()).toHaveLength(0);
	});

	it('in another mode is refused as before, and the Turing engine is not asked', async () => {
		for (const mode of ['fsm', 'pda'] as const) {
			const store = createMemoryStore();
			// The hooks of the Turing workstation stay registered after the student leaves its mode.
			const open = vi.fn(async (): Promise<Problem | null> => null);
			const library = { ...fakeLibrary(store), tm: { open } };
			const { context, notice } = fakeContext(library, mode);
			tmImport.mockReset();

			await openFromFile(tmFile(), context);

			expect(library.problem).not.toBeNull();
			expect(await store.list()).toHaveLength(0);
			expect(tmImport).not.toHaveBeenCalled();
			expect(open).not.toHaveBeenCalled();
			expect(notice).not.toHaveBeenCalled();
		}
	});
});
