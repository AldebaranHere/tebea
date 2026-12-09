<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { Component } from 'svelte';
	import { openStore } from '#lib/storage/open-store.ts';
	import Editor from '#lib/editor/Editor.svelte';
	import Toast from '#lib/editor/Toast.svelte';
	import { createDocument } from '#lib/editor/document.ts';
	import type { Kind, MachineDocument } from '#lib/editor/document.ts';
	import { linkFragment } from '#lib/share/link.ts';
	import { markTourSeen, tourSeen, visitSandbox } from '#lib/editor/tour.ts';
	import { EXAMPLES, buildExample, exampleParam } from '#lib/examples/examples.ts';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { id as idMessages } from '#lib/i18n/id.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import { library } from '#lib/storage/library.svelte.ts';
	import { localizedTitle } from '#lib/storage/titles.ts';
	import WorkstationSwitcher from '#lib/components/WorkstationSwitcher.svelte';
	import { readMode } from '#lib/workstation-mode.ts';
	import type { WorkstationMode } from '#lib/workstation-mode.ts';
	import type { SkippedPda } from '#lib/storage/pda-work.ts';

	const localeTag = $derived(ogLocale(getLocale()));
	const pageTitle = $derived(`${t('nav.sandbox')} · ${t('app.name')}`);

	// The Sandbox opens the machine of the last visit, saved on this device (docs/decisions/0023).
	// With nothing saved it opens an empty machine, and the editor shows "Coba contoh" over it (X1).
	// The page is prerendered with an empty frame the size of the editor, and the editor takes its
	// place when the machine has been read, so that a reload does not show the card for a moment.
	let editor = $state<Editor | undefined>();
	let pdaOpenRequest = $state<{ id: string; seq: number } | null>(null);
	let pdaOpenSeq = 0;
	let grammarOpenRequest = $state<{ title: string; text: string; seq: number } | null>(null);
	let grammarOpenSeq = 0;
	let skipped = $state(true);
	let activeMode = $state<WorkstationMode>('fsm');
	let pdaSkipped = $state<SkippedPda[]>([]);

	let LanguageWorkstation = $state<Component | null>(null);
	let GrammarWorkstation = $state<Component<{
		openRequest?: { title: string; text: string; seq: number } | null;
		onopenpda?: (id: string) => void;
	}> | null>(null);
	let PdaWorkstation = $state<Component<{
		onskipped?: (skipped: SkippedPda[]) => void;
		openRequest?: { id: string; seq: number } | null;
		onhelp?: () => void;
		onopengrammar?: (title: string, text: string) => void;
	}> | null>(null);
	let TmWorkstation = $state<Component | null>(null);
	$effect(() => {
		if (activeMode === 'language' && !LanguageWorkstation) {
			void import('#lib/language/LanguageWorkstation.svelte').then(
				(module) => (LanguageWorkstation = module.default)
			);
		}
		if (activeMode === 'grammar' && !GrammarWorkstation) {
			void import('#lib/grammar/GrammarWorkstation.svelte').then(
				(module) => (GrammarWorkstation = module.default)
			);
		}
		if (activeMode === 'pda' && !PdaWorkstation) {
			void import('#lib/editor/PdaWorkstation.svelte').then(
				(module) => (PdaWorkstation = module.default)
			);
		}
		if (activeMode === 'tm' && !TmWorkstation) {
			void import('#lib/editor/TmWorkstation.svelte').then(
				(module) => (TmWorkstation = module.default)
			);
		}
	});

	// A link of a shared machine (`#m1=...`) opens as a machine of its own, never over the one of the
	// student, and the address is cleaned so that a reload does not open it again.
	let linkNote = $state<{ key: MessageKey; params: Record<string, string | number> } | null>(null);
	// What was changed when a file was opened (a label that became a chain of states, a name that was repaired).
	let fileNotes = $state.raw<{ key: MessageKey; params: Record<string, string | number> }[]>([]);
	async function openLink() {
		const exampleId = exampleParam(location.search);
		if (exampleId !== null) {
			history.replaceState(null, '', location.pathname + location.hash);
			const example = EXAMPLES.find((e) => e.id === exampleId);
			if (example) {
				fileNotes = [];
				exampleFailed = (await library.openExample(buildExample(example, getLocale()))) !== null;
			}
			return;
		}
		const fragment = linkFragment(location.hash);
		if (fragment === null) return;
		fileNotes = [];
		history.replaceState(null, '', location.pathname + location.search);
		const { decodeLink } = await import('#lib/share/link.ts');
		const result = await decodeLink(fragment);
		if (!result.ok) {
			// A message that has no words of its own is a damaged link.
			const known = Object.hasOwn(idMessages, result.error.key);
			linkNote = known
				? { key: result.error.key as MessageKey, params: result.error.params }
				: { key: 'share.invalid_link', params: {} };
			return;
		}
		const doc = result.value;
		const problem = await library.openExample({
			doc,
			titles: { id: doc.title, en: doc.title },
			tests: []
		});
		linkNote = problem
			? { key: problem.key as MessageKey, params: problem.params }
			: {
					key: 'share.opened',
					params: { title: doc.title || t('editor.untitled') }
				};
	}

	async function selectMode(mode: WorkstationMode) {
		if (activeMode === 'pda' && mode !== 'pda') {
			pdaOpenRequest = null;
			await library.flushPda();
		}
		if (activeMode === 'tm' && mode !== 'tm') {
			await library.tm?.flush();
		}
		if (activeMode === 'grammar' && mode !== 'grammar') {
			grammarOpenRequest = null;
		}
		activeMode = mode;
		try {
			localStorage.setItem('tebea_sandbox_mode', mode);
			const url = new URL(window.location.href);
			if (mode === 'fsm') {
				url.searchParams.delete('mode');
			} else {
				url.searchParams.set('mode', mode);
			}
			window.history.replaceState(null, '', url.toString());
		} catch {
			// ignore in restricted environments
		}
	}

	async function openPdaRow(id: string) {
		if (activeMode !== 'pda') {
			await selectMode('pda');
		}
		pdaOpenRequest = { id, seq: ++pdaOpenSeq };
		return null;
	}

	async function openGrammar(title: string, text: string) {
		if (activeMode !== 'grammar') {
			await selectMode('grammar');
		}
		grammarOpenRequest = { title, text, seq: ++grammarOpenSeq };
	}

	$effect(() => {
		library.mode = activeMode === 'pda' || activeMode === 'tm' ? activeMode : 'fsm';
		if (activeMode !== 'pda') {
			library.openPda = openPdaRow;
		}
		library.switchToFsm = () => void selectMode('fsm');
	});

	// Start opening IndexedDB while the page hydrates so first-run LCP does not wait for onMount.
	const preopened = typeof window !== 'undefined' ? openStore() : undefined;

	onMount(() => {
		skipped = false;
		seen = tourSeen();
		returning = visitSandbox();
		let saved: string | null = null;
		try {
			saved = localStorage.getItem('tebea_sandbox_mode');
		} catch {
			// ignore
		}
		activeMode = readMode(window.location.search, saved);
		void library.start(() => ({ doc: createDocument() }), preopened).then(openLink);
		// A link pasted in a tab that already shows the Sandbox only changes the fragment: the page is not
		// loaded again, so the change itself must open it.
		const onHash = () => void openLink();
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	});
	onDestroy(() => {
		library.hide();
		library.dispose();
	});

	// The title of the open machine is changed through the editor, so that undo works.
	$effect(() => {
		if (activeMode === 'fsm') {
			library.renameCurrent = (title) => editor?.setTitle(title) ?? null;
		}
	});

	// The tour: code that is needed only when it is opened. It is seen when it is closed in any way.
	let seen = $state(false);
	// Opened on this device before: "Coba contoh" starts folded on a phone.
	let returning = $state(false);
	let tourOpen = $state(false);
	let Tour = $state<Component<{ onclose: () => void }> | null>(null);
	$effect(() => {
		if (tourOpen && !Tour) {
			void import('#lib/editor/TourDialog.svelte').then((module) => (Tour = module.default));
		}
	});
	function openTour() {
		tourOpen = true;
	}
	function closeTour() {
		tourOpen = false;
		markTourSeen();
		seen = true;
	}

	// An example from "Coba contoh": in the place of the empty machine (see placeExample).
	let exampleFailed = $state(false);
	async function openExample(id: string) {
		const example = EXAMPLES.find((e) => e.id === id);
		if (!example) return;
		exampleFailed = (await library.openExample(buildExample(example, getLocale()))) !== null;
	}

	// A file of a machine, from "Buka file…": always a new machine, never over the open one. The code
	// that reads it (and the engine) is loaded only now, and it is a lazy module that holds both the
	// FSM path and the PDA path, so the page keeps one hook and its first load stays small.
	$effect(() => {
		library.openFile = (file) =>
			void import('#lib/share/open-from-file.ts').then((module) =>
				module.openFromFile(file, {
					library,
					mode: () => activeMode,
					selectMode,
					notice: (note) => (linkNote = note),
					notes: (list) => (fileNotes = list),
					requestPda: (id) => (pdaOpenRequest = { id, seq: ++pdaOpenSeq }),
					untitled: t('editor.untitled')
				})
			);
	});

	// The share dialog is code that is needed only when it is opened: it is loaded then.
	let sharing = $state.raw<MachineDocument | null>(null);
	let ShareDialog = $state<Component<{
		doc: MachineDocument;
		onclose: () => void;
		onexport?: () => void;
	}> | null>(null);
	$effect(() => {
		if (sharing && !ShareDialog) {
			void import('#lib/share/ShareDialog.svelte').then((module) => (ShareDialog = module.default));
		}
	});
	// The row action of "Mesin saya": a saved machine is read, and the list gives way to the dialog.
	async function shareSaved(id: string) {
		const doc = await library.readDocument(id);
		if (!doc) return;
		library.hide();
		share(doc);
	}
	$effect(() => {
		library.share = (id) => void shareSaved(id);
	});
	function share(doc: MachineDocument) {
		sharing = doc;
	}

	// "Ekspor ke kode" is code that is needed only when it is opened: it is loaded then.
	let exporting = $state.raw<MachineDocument | null>(null);
	let ExportDialog = $state<Component<{ doc: MachineDocument; onclose: () => void }> | null>(null);
	$effect(() => {
		if (exporting && !ExportDialog) {
			void import('#lib/export/ExportDialog.svelte').then(
				(module) => (ExportDialog = module.default)
			);
		}
	});
	/** From the share dialog (a phone has no export button in its bar): the one dialog gives way. */
	function exportShared() {
		exporting = sharing;
		sharing = null;
	}

	// The list is code that is needed only when it is opened: it is loaded then.
	let Dialog = $state<Component | null>(null);
	$effect(() => {
		if (library.open && !Dialog) {
			void import('#lib/editor/LibraryDialog.svelte').then((module) => (Dialog = module.default));
		}
	});

	// The other saved machines, for the second machine of a union.
	const others = $derived(
		library.entries
			.filter((entry) => entry.type === 'fsm' && entry.id !== library.current?.opened.record.id)
			.map((entry) => ({
				id: entry.id,
				title: localizedTitle(entry.titles, entry.title, getLocale()) || t('editor.untitled'),
				kind: entry.kind as Kind,
				stamp: entry.updatedAt,
				readable: entry.readable
			}))
	);

	const notice = $derived.by(() => {
		if (activeMode === 'pda') {
			if (pdaSkipped.length === 0) return null;
			if (pdaSkipped.length > 1) return t('storage.skipped_many', { count: pdaSkipped.length });
			const [one] = pdaSkipped;
			return t(`storage.skipped_${one!.reason}` as MessageKey, { title: one!.title });
		}
		const list = library.skipped;
		if (skipped || list.length === 0) return null;
		if (list.length > 1) return t('storage.skipped_many', { count: list.length });
		const [one] = list;
		return t(`storage.skipped_${one!.reason}` as MessageKey, { title: one!.title });
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={t('sandbox.description')} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={t('sandbox.description')} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={localeTag} />
</svelte:head>

<h1 class="sr-only">{t('nav.sandbox')}</h1>
{#if linkNote}
	<div class="notice" role="status">
		<div>
			{t(linkNote.key, linkNote.params)}
			{#if fileNotes.length > 0}
				{t('import.notes_label')}
				<ul>
					{#each fileNotes as note, i (i)}<li>{t(note.key, note.params)}</li>{/each}
				</ul>
			{/if}
		</div>
		<button type="button" onclick={() => (linkNote = null)}>{t('storage.dismiss')}</button>
	</div>
{/if}
{#if notice}
	<p class="notice" role="status">
		<span>{notice}</span>
		<button
			type="button"
			onclick={() => {
				if (activeMode === 'pda') {
					pdaSkipped = [];
				} else {
					skipped = true;
				}
			}}>{t('storage.dismiss')}</button
		>
	</p>
{/if}

<div class="mode-bar">
	<WorkstationSwitcher {activeMode} onselect={selectMode} />
</div>

{#if activeMode === 'language'}
	{#if LanguageWorkstation}
		<LanguageWorkstation />
	{:else}
		<div class="frame" aria-busy="true"></div>
	{/if}
{:else if activeMode === 'grammar'}
	{#if GrammarWorkstation}
		<GrammarWorkstation openRequest={grammarOpenRequest} onopenpda={(id) => void openPdaRow(id)} />
	{:else}
		<div class="frame" aria-busy="true"></div>
	{/if}
{:else if activeMode === 'tm'}
	{#if TmWorkstation}
		<TmWorkstation />
	{:else}
		<div class="frame" aria-busy="true"></div>
	{/if}
{:else if activeMode === 'pda'}
	{#if PdaWorkstation}
		<PdaWorkstation
			openRequest={pdaOpenRequest}
			onskipped={(s) => (pdaSkipped = s)}
			onhelp={openTour}
			onopengrammar={(title, text) => void openGrammar(title, text)}
		/>
	{:else}
		<div class="frame" aria-busy="true"></div>
	{/if}
{:else if library.current}
	{#key library.current.key}
		<Editor
			bind:this={editor}
			doc={library.current.opened.doc}
			autosave={library.current.autosave}
			persistent={library.persistent}
			titles={library.current.opened.record.titles}
			tests={library.current.opened.record.tests}
			library={{ count: library.count, onopen: library.show }}
			firstRun={{
				examples: EXAMPLES,
				tourSeen: seen,
				returning,
				failed: exampleFailed,
				onexample: (id) => void openExample(id),
				ontour: openTour
			}}
			onhelp={openTour}
			onopendoc={(doc) => void library.openDocument(doc, true)}
			onshare={share}
			onexport={(doc) => (exporting = doc)}
			machines={{ others, load: (id) => library.readDocument(id) }}
		/>
	{/key}
{:else}
	<div class="frame" aria-busy="true"></div>
{/if}
{#if Dialog}<Dialog />{/if}
{#if sharing && ShareDialog}
	<ShareDialog doc={sharing} onclose={() => (sharing = null)} onexport={exportShared} />
{/if}
{#if exporting && ExportDialog}
	<ExportDialog doc={exporting} onclose={() => (exporting = null)} />
{/if}
{#if tourOpen && Tour}<Tour onclose={closeTour} />{/if}
{#if library.deleted && !library.open}
	<div class="toast-slot">
		<Toast
			toast={library.deleted}
			onundo={() => library.undoDelete()}
			ondismiss={() => library.dismissDeleted()}
		/>
	</div>
{/if}

<style>
	.frame {
		flex: 1;
		min-height: 0;
		background: var(--color-ground);
	}
	.mode-bar {
		display: flex;
		align-items: center;
		padding: var(--space-2) var(--space-4);
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
	}
	@media (max-width: 640px) {
		.mode-bar {
			padding: var(--space-1) var(--space-3);
		}
	}
	.notice {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-2) var(--space-4);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.notice ul {
		margin: var(--space-1) 0 0;
		padding-left: var(--space-4);
	}
	.notice button {
		flex: none;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: var(--weight-strong);
		text-decoration: underline;
		cursor: pointer;
	}
	/* The toast of a delete when the list is closed. */
	.toast-slot {
		position: fixed;
		inset: 0;
		pointer-events: none;
	}
	.toast-slot :global(.toast) {
		pointer-events: auto;
	}
</style>
