// The saved machines as the page uses them: the machine that is open, the list, and what the list
// does. One object for the page, so that the header (the count and the button), the Sandbox (the
// editor) and the dialog (the list) all see the same state. The rules are in library.ts, machines.ts
// and autosave.ts, which have no framework in them.
import { createDocument } from '../editor/document.ts';
import type { MachineDocument } from '../editor/document.ts';
import type { Announcement } from '../editor/interaction/editor.ts';
import { createAutosave } from './autosave.ts';
import type { Autosave } from './autosave.ts';
import { createMachine, openLatest, placeExample } from './machines.ts';
import type { Opened, Placeable, Sample, Skipped } from './machines.ts';
import {
	createPendingDeletes,
	duplicateMachine,
	listEntries,
	renameStored,
	visibleEntries
} from './library.ts';
import type { Entry, PendingDeletes, Problem } from './library.ts';
import { getLocale } from '#lib/i18n/index.svelte.ts';
import { createMemoryStore } from './memory.ts';
import { localizedTitle } from './titles.ts';
import { openStore } from './open-store.ts';
import type { OpenedStore } from './open-store.ts';
import { readStoredDocument } from './migrate.ts';
import { isFsmRecord } from './store.ts';
import type { MachineStore, SavedPdaMachine } from './store.ts';

export interface Current {
	opened: Opened;
	autosave: Autosave;
	/** Changes each time the editor must be made again, also for the same record (an example was put in it). */
	key: number;
}

/** What the list asks of the Turing workstation, which registers it: its code stays lazy. */
export interface TmLibraryHooks {
	flush: () => Promise<void>;
	open: (id: string) => Promise<Problem | null>;
	newMachine: () => Promise<Problem | null>;
	duplicate: (store: MachineStore, id: string) => Promise<unknown>;
	rename: (store: MachineStore, id: string, title: string) => Promise<Problem | null>;
}

class Library {
	store = $state.raw<MachineStore | null>(null);
	persistent = $state(true);
	/** The list has been read and a machine is open. */
	ready = $state(false);
	current = $state.raw<Current | null>(null);
	/** The machines that could not be read when the page opened. */
	skipped = $state.raw<Skipped[]>([]);
	/** The dialog is open. */
	open = $state(false);
	/** A message of the list (a machine that is gone, or cannot be opened), already a key. */
	problem = $state.raw<Problem | null>(null);
	/** The machine that was just deleted, for the toast with Urungkan. */
	deleted = $state.raw<Announcement | null>(null);

	/** ID of the currently open PDA machine (set by PdaWorkstation). */
	pdaCurrentId = $state.raw<string | null>(null);
	/** Which workstation mode is currently visible. */
	mode = $state<'fsm' | 'pda' | 'tm'>('fsm');
	/** ID of the open Turing machine and the hooks of its workstation, which sets both. */
	tmCurrentId = $state.raw<string | null>(null);
	tm: TmLibraryHooks | null = null;
	/** ID of the open machine for the currently active mode. */
	currentId = $derived(
		this.mode === 'tm'
			? this.tmCurrentId
			: this.mode === 'pda'
				? this.pdaCurrentId
				: this.current?.opened.record.id
	);

	/** Every row, after the pending-delete filter. `entries` applies the mode to it. */
	private rawEntries = $state.raw<Entry[]>([]);
	/** The rows the list shows: `rawEntries` without the current, untouched FSM in the PDA mode (T-084). */
	entries = $derived(visibleEntries(this.rawEntries, this.mode, this.current?.opened.record.id));
	count = $derived(this.entries.length);

	private pending: PendingDeletes | null = null;
	private sequence = 0;
	private keys = 0;
	/** The editor sets this, so that the title of the open machine is changed through it (undo works). */
	renameCurrent: (title: string) => Problem | null = () => null;
	/** The page sets this: it shows the share dialog for a saved machine (the row action "Bagikan"). */
	share: (id: string) => void = () => undefined;
	/** The page sets this: it opens a file of a machine (`.jff` or JSON) as a new machine. */
	openFile: (file: File) => void = () => undefined;
	/** The workstation registers this to flush PDA autosave before switching or deleting. */
	flushPda: () => Promise<void> = async () => {};
	/** The page/workstation registers this to open a PDA record by id. */
	openPda: (id: string) => Promise<Problem | null> = async () => null;
	/** The workstation registers this to create and open a new empty PDA machine. */
	newPdaMachine: () => Promise<Problem | null> = async () => null;
	/** The page registers this to switch activeMode to FSM. */
	switchToFsm: () => void = () => {};
	/** Hook for duplicating a PDA record, registered by the page or workstation. */
	duplicatePda: (store: MachineStore, id: string) => Promise<SavedPdaMachine | undefined> =
		async () => undefined;
	/** Hook for renaming a stored PDA record, registered by the page or workstation. */
	renamePda: (store: MachineStore, id: string, title: string) => Promise<Problem | null> =
		async () => null;

	/** Opens the machine of the last visit. Starts again if the page was left and came back. */
	async start(makeSample: () => Sample, preopened?: Promise<OpenedStore>): Promise<void> {
		this.dispose();
		this.ready = false;
		const found = await (preopened ?? openStore());
		let { store } = found;
		let { persistent } = found;
		let opened: Opened;
		try {
			opened = await openLatest(store, makeSample, undefined, found.records);
		} catch {
			// The store opened but does not work: the editor goes on in memory, and says so.
			store = createMemoryStore();
			persistent = false;
			opened = await openLatest(store, makeSample);
		}
		this.store = store;
		this.persistent = persistent;
		this.skipped = opened.skipped;
		this.current = {
			opened,
			autosave: createAutosave({ store, base: opened.record }),
			key: ++this.keys
		};
		this.pending = createPendingDeletes({ store, onChange: () => void this.afterPendingChange() });
		await this.refresh();
		this.ready = true;
	}

	dispose(): void {
		// Only the timers: a machine that waits for its delete is kept. The autosave is not stopped here:
		// the editor saves what waits when it is removed from the page.
		this.pending?.dispose();
		this.pending = null;
	}

	show = (): void => {
		this.problem = null;
		this.open = true;
	};

	hide = (): void => {
		this.open = false;
	};

	/** Reads the list again (each time the dialog opens, and after each action). */
	async refresh(): Promise<void> {
		if (!this.store) return;
		const all = await listEntries(this.store);
		// Only the rows are filled here: `entries` derives the mode from them, so a mode change needs no read.
		this.rawEntries = all.filter((entry) => !this.pending?.isPending(entry.id));
	}

	private async afterPendingChange(): Promise<void> {
		if (this.deleted && !this.pending?.isPending(this.deleted.params.id as string)) {
			this.deleted = null;
		}
		await this.refresh();
	}

	/** Saves the open machine, and stops its autosave: before another one is opened. */
	private async leaveCurrent(): Promise<void> {
		const current = this.current;
		if (!current) return;
		await current.autosave.flush();
		current.autosave.dispose();
	}

	/** Opens a machine of the list. Returns why it could not, or null. */
	async openMachine(id: string, keepOpen = false): Promise<Problem | null> {
		const store = this.store;
		if (!store) return null;
		if (this.current?.opened.record.id === id) {
			if (!keepOpen) this.hide();
			return null;
		}
		const record = await store.get(id);
		if (!record || !isFsmRecord(record)) return this.fail({ key: 'library.missing', params: {} });
		const read = readStoredDocument(record.doc);
		if (!read.ok) return this.fail({ key: 'library.unreadable', params: {} });
		await this.leaveCurrent();
		const opened = { ...record, openedAt: Date.now() };
		try {
			await store.put(opened);
		} catch {
			// It opens all the same; the autosave tells if the store does not work.
		}
		this.current = {
			opened: { record: opened, doc: read.doc, skipped: [] },
			autosave: createAutosave({ store, base: opened }),
			key: ++this.keys
		};
		this.skipped = [];
		this.problem = null;
		if (!keepOpen) this.hide();
		await this.refresh();
		return null;
	}

	/**
	 * Opens an example from the first-run card: in the place of the open machine when that is empty
	 * and untouched, otherwise as a machine of its own (see `placeExample`). Returns why it could
	 * not, or null.
	 */
	async openExample(example: Placeable): Promise<Problem | null> {
		const store = this.store;
		if (!store) return null;
		// What the student has done is saved first, so that the record is what is on the screen. The
		// autosave goes on until the example is placed: a refused write leaves everything as it was.
		await this.current?.autosave.flush();
		let placed;
		try {
			placed = await placeExample(store, this.current?.opened.record.id, example);
		} catch {
			return this.fail({ key: 'storage.failed', params: {} });
		}
		if (!placed.replaced) return await this.openMachine(placed.record.id, true);
		this.current?.autosave.dispose();
		this.current = {
			opened: { record: placed.record, doc: example.doc, skipped: [] },
			autosave: createAutosave({ store, base: placed.record }),
			key: ++this.keys
		};
		this.problem = null;
		await this.refresh();
		return null;
	}

	/** A saved machine, read; null when it is gone or cannot be read (a union reads its second machine). */
	async readDocument(id: string): Promise<MachineDocument | null> {
		const record = await this.store?.get(id);
		if (!record) return null;
		const read = readStoredDocument(record.doc);
		return read.ok ? read.doc : null;
	}

	/** A document (the result of a conversion, or an empty one) saved as a machine of its own, and opened. */
	async openDocument(doc: MachineDocument, keepOpen = false): Promise<Problem | null> {
		const store = this.store;
		if (!store) return null;
		try {
			const record = await createMachine(store, doc);
			return await this.openMachine(record.id, keepOpen);
		} catch {
			return this.fail({ key: 'storage.failed', params: {} });
		}
	}

	/** A new empty machine, saved and opened. */
	async newMachine(keepOpen = false): Promise<Problem | null> {
		if (this.mode !== 'fsm' && !keepOpen) {
			const problem = await this.newOfMode();
			if (!problem) this.hide();
			return problem;
		}
		return this.openDocument(createDocument(), keepOpen);
	}

	/** A new empty machine of the PDA or the Turing mode, made by its workstation. */
	private async newOfMode(): Promise<Problem | null> {
		if (this.mode === 'pda') return this.newPdaMachine();
		return (await this.tm?.newMachine()) ?? null;
	}

	/** Opens an entry from the list, switching mode if necessary. */
	async openEntry(entry: Entry): Promise<Problem | null> {
		if (entry.type === 'tm') {
			// Listed in the Turing mode only, so there is no mode to switch.
			const problem = (await this.tm?.open(entry.id)) ?? null;
			if (problem) return this.fail(problem);
			this.hide();
			return null;
		}
		if (entry.type === 'pda') {
			this.open = false;
			return await this.openPda(entry.id);
		}
		if (this.mode === 'pda') {
			await this.flushPda();
			this.switchToFsm();
		}
		return await this.openMachine(entry.id);
	}

	async duplicate(id: string): Promise<Problem | null> {
		const store = this.store;
		if (!store) return null;
		const entry = this.entries.find((e) => e.id === id);
		const copy =
			entry?.type === 'tm'
				? await this.tm?.duplicate(store, id)
				: entry?.type === 'pda'
					? await this.duplicatePda(store, id)
					: await duplicateMachine(store, id);
		await this.refresh();
		return copy ? null : this.fail({ key: 'library.unreadable', params: {} });
	}

	/** The title of any machine. The open one goes through the editor, so that undo works. */
	async rename(id: string, title: string): Promise<Problem | null> {
		const store = this.store;
		if (!store) return null;
		const entry = this.entries.find((e) => e.id === id);
		if (this.currentId === id) {
			const problem = this.renameCurrent(title);
			if (problem) return problem;
			if (this.mode === 'tm') {
				await this.tm?.flush();
			} else if (this.mode === 'pda') {
				await this.flushPda();
			} else {
				await this.current?.autosave.flush();
			}
		} else {
			let problem: Problem | null;
			if (entry?.type === 'tm') {
				problem = (await this.tm?.rename(store, id, title)) ?? null;
			} else if (entry?.type === 'pda') {
				problem = await this.renamePda(store, id, title);
			} else {
				problem = await renameStored(store, id, title);
			}
			if (problem) return problem;
		}
		await this.refresh();
		return null;
	}

	/**
	 * The machine leaves the list now and is removed for good after six seconds, unless it is
	 * brought back. Deleting the open machine opens another one first (keeping the student in their mode).
	 */
	async deleteMachine(id: string): Promise<void> {
		const store = this.store;
		if (!store || !this.pending) return;
		const entry = this.entries.find((e) => e.id === id);
		const shown = entry ? localizedTitle(entry.titles, entry.title, getLocale()) : '';
		if (this.mode !== 'fsm' && this.currentId === id) {
			const pda = this.mode === 'pda';
			await (pda ? this.flushPda() : this.tm?.flush());
			const next = this.entries.find((e) => e.id !== id && e.type === this.mode && e.readable);
			const problem = !next
				? await this.newOfMode()
				: pda
					? await this.openPda(next.id)
					: await this.tm?.open(next.id);
			if (problem) return;
		} else if (this.current?.opened.record.id === id) {
			const nextFsm = this.entries.find((e) => e.id !== id && e.type === 'fsm' && e.readable);
			if (nextFsm) {
				const problem = await this.openMachine(nextFsm.id, true);
				if (problem) return;
			} else {
				const problem = await this.newMachine(true);
				if (problem) return;
			}
		}
		this.pending.begin(id);
		this.deleted = {
			key: 'library.deleted' as Announcement['key'],
			params: { title: shown, id },
			seq: ++this.sequence
		};
		await this.refresh();
	}

	isPending(id: string): boolean {
		return this.pending?.isPending(id) ?? false;
	}

	undoDelete(): void {
		const id = this.deleted?.params.id as string | undefined;
		if (id) this.pending?.undo(id);
		this.deleted = null;
		void this.refresh();
	}

	dismissDeleted(): void {
		this.deleted = null;
	}

	private fail(problem: Problem): Problem {
		this.problem = problem;
		return problem;
	}
}

export const library = new Library();
