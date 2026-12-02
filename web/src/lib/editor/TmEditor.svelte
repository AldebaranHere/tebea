<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Component } from 'svelte';
	import { tmEngine } from '#lib/engine/tm-client.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { BaseAutosave } from '#lib/storage/autosave.ts';
	import { useAutosaveBinding } from './autosave-binding.svelte.ts';
	import { createChecker } from './checker.ts';
	import { flagsOf } from './checks.ts';
	import ChecksList from './ChecksList.svelte';
	import { tmDiagram, tmTakenLines } from './diagram/tm-diagram.ts';
	import EditorCanvas, { type LabelSlot } from './EditorCanvas.svelte';
	import EditorFrame from './EditorFrame.svelte';
	import FirstRun from './FirstRun.svelte';
	import type { FirstRunRow } from './FirstRun.svelte';
	import { createTmEditor } from './interaction/tm-editor.ts';
	import { readTab, saveTab } from './panel-tab.ts';
	import type { PanelTab } from './panel-tab.ts';
	import SidePanel from './SidePanel.svelte';
	import { addTest, removeTest } from './test-list.ts';
	import { createTester } from './tester.ts';
	import { tmCheckItems } from './tm-checks.ts';
	import { tapeRemovalEffect } from './tm-commands.ts';
	import { MAX_TM_TAPES, tmDocumentsEqual, toEngineTm } from './tm-document.ts';
	import type { HeadStart, TmDocument } from './tm-document.ts';
	import { tmMenuLabels } from './tm-label.ts';
	import TmLabelForm from './TmLabelForm.svelte';
	import TmLabelPopover from './TmLabelPopover.svelte';
	import { createTmRunner, markSharedStops } from './tm-run.ts';
	import type { TmReadingMode, TmTestOutcome, TmText } from './tm-run.ts';
	import TmRunPanel from './TmRunPanel.svelte';
	import type { TmTableProps } from './tm-table-props.ts';
	import TmTestList from './TmTestList.svelte';

	let {
		doc,
		autosave,
		persistent = true,
		firstRun,
		library
	}: {
		doc: TmDocument;
		autosave?: BaseAutosave<TmDocument>;
		persistent?: boolean;
		/** "Mesin saya": the button of the bar on a phone (a laptop has it in the header). */
		library?: { count: number; onopen: () => void };
		/** With this, an empty machine shows "Coba contoh" over the canvas (no tour in this mode). */
		firstRun?: {
			examples: readonly FirstRunRow[];
			failed: boolean;
			onexample: (id: string) => void;
		};
	} = $props();

	export function setTitle(title: string) {
		return editor.setTitle(title);
	}

	const editor = createTmEditor(untrack(() => doc));
	let ready = $state(false);
	onMount(() => (ready = true));
	let snapshot = $state(editor.getState());
	let canvas: ReturnType<typeof EditorCanvas>;

	$effect(() => editor.subscribe(() => (snapshot = editor.getState())));

	// Checks via the isolated Turing engine worker.
	const checker = createChecker<TmDocument>({
		validate: (d) => tmEngine.validateTm(toEngineTm(d)),
		toItems: tmCheckItems
	});
	let checks = $state.raw({
		status: checker.status(),
		items: checker.items(),
		problem: checker.problem()
	});
	$effect(() => {
		const read = () =>
			(checks = { status: checker.status(), items: checker.items(), problem: checker.problem() });
		const stop = checker.subscribe(read);
		let last = untrack(() => editor.getState().doc);
		const stopEditor = editor.subscribe(() => {
			const next = editor.getState().doc;
			if (next === last) return;
			last = next;
			checker.schedule(next);
		});
		checker.schedule(last);
		return () => {
			stop();
			stopEditor();
			checker.dispose();
		};
	});
	const flags = $derived(flagsOf(checks.items));
	const rejectingSet = $derived(new Set(snapshot.doc.rejecting));
	const haltingStates = $derived(
		snapshot.doc.accepting
			.map((id) => snapshot.doc.states.find((s) => s.id === id))
			.filter((s): s is NonNullable<typeof s> => s !== undefined)
	);

	// Simulation runner (one engine call per user run).
	const runner = createTmRunner({
		simulate: (d, input) => tmEngine.simulateTm(toEngineTm(d), input)
	});
	const readRun = () => ({
		status: runner.status(),
		view: runner.view(),
		refusal: runner.refusal(),
		problem: runner.problem(),
		said: runner.announcement()
	});
	let run = $state.raw(readRun());
	$effect(() => {
		const stop = runner.subscribe(() => (run = readRun()));
		let last = untrack(() => editor.getState().doc);
		const stopEditor = editor.subscribe(() => {
			const next = editor.getState().doc;
			if (next === last) return;
			last = next;
			runner.clear();
		});
		return () => {
			stop();
			stopEditor();
			runner.dispose();
		};
	});

	// Session test list (not saved in M2a).
	const tester = createTester<TmDocument, TmTestOutcome>({
		run: async (d, inputs) => {
			const answer = await tmEngine.simulateTmMany(toEngineTm(d), inputs);
			return answer.ok ? { ok: true, value: markSharedStops(answer.value) } : answer;
		},
		sameDocument: tmDocumentsEqual
	});
	let testList = $state.raw<string[]>([]);
	const readTesting = () => ({
		status: tester.status(),
		problem: tester.problem(),
		rows: testList.map((text) => ({ text, outcome: tester.outcome(text) }))
	});
	let testing = $state.raw(readTesting());
	$effect(() => {
		const stop = tester.subscribe(() => (testing = readTesting()));
		let last = untrack(() => editor.getState().doc);
		const stopEditor = editor.subscribe(() => {
			const next = editor.getState().doc;
			if (next === last) return;
			last = next;
			tester.schedule(next, testList);
		});
		return () => {
			stop();
			stopEditor();
			tester.dispose();
		};
	});

	function changeTests(next: string[]) {
		testList = next;
		testing = readTesting();
		tester.schedule(editor.getState().doc, next);
	}
	function addString(text: string): TmText | null {
		const added = addTest(testList, text);
		if (!added.ok) return { key: added.error.key, params: added.error.params };
		changeTests(added.list);
		return null;
	}

	let inputText = $state('');
	let reading = $state<TmReadingMode>('recognizer');
	async function startRun(input: string, play: boolean) {
		inputText = input;
		await runner.start(editor.getState().doc, input);
		if (play) runner.play();
		else runner.step();
	}

	const runActive = $derived(new Set(run.view ? [run.view.state] : []));
	const runTakenLines = $derived(
		run.view?.usedIndex !== undefined ? tmTakenLines(snapshot.doc, [run.view.usedIndex]) : undefined
	);
	const runTaken = $derived(new Set(runTakenLines ? runTakenLines.keys() : []));

	// "Coba contoh" is over the canvas while the machine is empty, and does not come back once a state
	// was added or the student chose the empty canvas (as the pushdown editor).
	let leftFirstRun = $state(false);
	$effect(() => {
		if (snapshot.doc.states.length > 0) leftFirstRun = true;
	});
	const showFirstRun = $derived(
		firstRun !== undefined && !leftFirstRun && snapshot.doc.states.length === 0
	);

	// "Unduh": the dialog is loaded when it is opened, and gets the document the editor shows now.
	let Files = $state<Component<{ doc: TmDocument; onclose: () => void }> | null>(null);
	let filesOpen = $state(false);
	function openFiles() {
		filesOpen = true;
		if (!Files) {
			void import('#lib/share/TmFileDialog.svelte').then((module) => (Files = module.default));
		}
	}

	const tabs: readonly PanelTab[] = ['simulation', 'table', 'definition'];
	let tab = $state<PanelTab>(untrack(() => readTab(undefined, tabs)));
	let sidePanel = $state<ReturnType<typeof SidePanel>>();
	function chooseTab(next: PanelTab) {
		tab = next;
		saveTab(next);
	}

	// Table and Definition views are loaded on demand when their tab opens.
	let Table = $state<Component<TmTableProps> | null>(null);
	let Definition = $state<Component<{ doc: TmDocument }> | null>(null);
	$effect(() => {
		if (tab === 'table' && !Table) {
			void import('./TmTableView.svelte').then((module) => (Table = module.default));
		}
		if (tab === 'definition' && !Definition) {
			void import('./TmDefinitionView.svelte').then((module) => (Definition = module.default));
		}
	});

	// The rows that "+ n lagi" on the diagram asked for. They go when the document changes.
	let marked = $state.raw<ReadonlySet<number>>(new Set());
	$effect(() => {
		let last = untrack(() => editor.getState().doc);
		return editor.subscribe(() => {
			const next = editor.getState().doc;
			if (next === last) return;
			last = next;
			marked = new Set();
		});
	});
	function handleMore(from: number, to: number) {
		editor.selectEdge(from, to);
		chooseTab('table');
		sidePanel?.show();
		marked = new Set(
			editor
				.getState()
				.doc.transitions.flatMap((row, i) => (row.from === from && row.to === to ? [i] : []))
		);
	}

	function chooseHeadStart(headStart: HeadStart) {
		editor.apply(
			{ type: 'setHeadStart', headStart },
			{ say: { key: 'tm_editor.head_start_changed' } }
		);
	}

	// The number of tapes is one command, so one Urungkan brings back what a removed tape held.
	function chooseTapes(tapes: number) {
		const before = editor.getState().doc;
		const removing = tapes < before.tapes;
		editor.apply(
			{ type: 'setTapes', tapes },
			removing
				? {
						say: {
							key: 'tm_editor.tapes_removed',
							params: { tapes, ...tapeRemovalEffect(before, tapes) }
						},
						toast: true
					}
				: { say: { key: 'tm_editor.tapes_set', params: { tapes } } }
		);
	}

	const TAPE_COUNTS = Array.from({ length: MAX_TM_TAPES }, (_, i) => i + 1);

	function toggleRejecting(id: number, name: string, rejecting: boolean) {
		editor.apply(
			{ type: 'setRejecting', id, rejecting },
			{
				say: {
					key: rejecting ? 'tm_editor.rejecting_on' : 'tm_editor.rejecting_off',
					params: { name }
				}
			}
		);
	}

	const autosaveBinding = useAutosaveBinding({
		editor,
		autosave: () => autosave,
		persistent: () => persistent,
		dirty: () => snapshot.dirty
	});
	const saveStatus = $derived(autosaveBinding.saveStatus);
	const problem = $derived(autosaveBinding.problem);

	const diagramAdapter = (d: TmDocument) =>
		tmDiagram(d, (count) => t('tm_editor.edge_more', { count }));

	let formDisplayMode = $state<'popover' | 'sheet' | null>(null);
	let activeLabeling = $state<{ from: number; to: number } | null>(null);
	let lastSlot: LabelSlot | null = null;
	let lastLabelingOpen = false;

	function slotWithFallback(slot: LabelSlot | null): LabelSlot | null {
		if (slot) lastSlot = slot;
		return slot ?? lastSlot;
	}

	$effect(() => {
		const open = snapshot.labeling;
		const isOpen = open !== null;
		if (isOpen && !lastLabelingOpen) {
			const isPhone = window.matchMedia('(max-width: 39.99rem)').matches;
			formDisplayMode = isPhone ? 'sheet' : 'popover';
			activeLabeling = { from: open.from, to: open.to };
		} else if (isOpen) {
			activeLabeling = { from: open.from, to: open.to };
		} else if (!isOpen && lastLabelingOpen) {
			formDisplayMode = null;
			activeLabeling = null;
			lastSlot = null;
		}
		lastLabelingOpen = isOpen;
	});

	const fromStateName = $derived.by(() => {
		const open = activeLabeling ?? snapshot.labeling;
		if (!open) return '';
		return snapshot.doc.states.find((s) => s.id === open.from)?.name ?? `q${open.from}`;
	});
	const toStateName = $derived.by(() => {
		const open = activeLabeling ?? snapshot.labeling;
		if (!open) return '';
		return snapshot.doc.states.find((s) => s.id === open.to)?.name ?? `q${open.to}`;
	});
</script>

{#snippet head(withHalting: boolean)}
	<label class="tape-count">
		<span>{t('tm_editor.tape_count')}</span>
		<select
			value={String(snapshot.doc.tapes)}
			onchange={(e) => chooseTapes(Number(e.currentTarget.value))}
		>
			{#each TAPE_COUNTS as count (count)}
				<option value={String(count)}>{count}</option>
			{/each}
		</select>
	</label>

	<fieldset class="head-start">
		<legend>{t('tm_editor.head_start')}</legend>
		<label class="radio">
			<input
				type="radio"
				name="tm-head-start"
				value="blankBefore"
				checked={snapshot.doc.headStart === 'blankBefore'}
				onchange={() => chooseHeadStart('blankBefore')}
			/>
			<span>{t('tm_editor.head_blank_before')}</span>
		</label>
		<label class="radio">
			<input
				type="radio"
				name="tm-head-start"
				value="firstSymbol"
				checked={snapshot.doc.headStart === 'firstSymbol'}
				onchange={() => chooseHeadStart('firstSymbol')}
			/>
			<span>{t('tm_editor.head_first_symbol')}</span>
		</label>
	</fieldset>

	{#if withHalting && haltingStates.length > 0}
		<fieldset class="halting-list">
			<legend>{t('tm_editor.halting_states')}</legend>
			{#each haltingStates as state (state.id)}
				<div class="halting-row">
					<span class="halting-name" translate="no">{state.name}</span>
					<label class="reject-toggle">
						<input
							type="checkbox"
							checked={rejectingSet.has(state.id)}
							onchange={(e) => toggleRejecting(state.id, state.name, e.currentTarget.checked)}
						/>
						<span>{t('tm_editor.rejecting_label')}</span>
					</label>
				</div>
			{/each}
		</fieldset>
	{/if}

	<ChecksList
		status={checks.status}
		items={checks.items}
		problem={checks.problem}
		onretry={() => checker.retry()}
		onselect={(id) => editor.focusState(id, { keepSelection: false })}
	/>
{/snippet}

<EditorFrame
	{ready}
	tool={snapshot.tool}
	canUndo={snapshot.canUndo}
	canRedo={snapshot.canRedo}
	ontool={(tool) => editor.setTool(tool)}
	onundo={() => editor.undo()}
	onredo={() => editor.redo()}
	title={snapshot.doc.title || t('editor.untitled')}
	stateCount={snapshot.doc.states.length}
	hasAutosave={autosave !== undefined}
	{saveStatus}
	{persistent}
	onfit={() => canvas.zoom('fit')}
	{problem}
	hintLine={snapshot.tool === 'transition' && snapshot.labeling === null
		? t(snapshot.link ? 'editor.hint_pick_target' : 'editor.hint_pick_source')
		: null}
	toast={snapshot.toast}
	ontoastundo={() => editor.undo()}
	ontoastdismiss={() => editor.dismissToast()}
	announcement={snapshot.announcement}
>
	{#snippet actions()}
		{#if library}
			<button
				type="button"
				class="machines"
				aria-label={t('library.open_button', { count: library.count })}
				onclick={library.onopen}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M4 7l8-4 8 4-8 4z" stroke-linejoin="round" />
					<path d="M4 12l8 4 8-4M4 16.5l8 4 8-4" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</button>
		{/if}
		{#if snapshot.doc.states.length > 0}
			<button
				type="button"
				class="files"
				aria-label={t('tm_files.open_button')}
				onclick={openFiles}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M12 4v10m0 0l4-4m-4 4l-4-4" stroke-linecap="round" stroke-linejoin="round" />
					<path d="M5 18h14" stroke-linecap="round" />
				</svg>
			</button>
		{/if}
	{/snippet}
	{#snippet stage()}
		<EditorCanvas
			bind:this={canvas}
			{editor}
			state={snapshot}
			diagram={diagramAdapter}
			menuLabels={tmMenuLabels}
			acceptingFlag="tm_editor.flag_halting"
			rejecting={rejectingSet}
			rejectingFlag="tm_editor.flag_rejecting"
			{flags}
			onmore={handleMore}
			active={runActive}
			taken={runTaken}
			takenLines={runTakenLines}
			revealLabeling={formDisplayMode === 'sheet'}
		>
			{#snippet label(slot)}
				{@const currentSlot = slotWithFallback(slot)}
				{#if formDisplayMode === 'popover' && (activeLabeling ?? snapshot.labeling) && currentSlot}
					{@const currentLabeling = (activeLabeling ?? snapshot.labeling)!}
					<TmLabelPopover
						{editor}
						doc={snapshot.doc}
						labeling={currentLabeling}
						slotData={currentSlot}
					/>
				{/if}
			{/snippet}
		</EditorCanvas>
	{/snippet}
	{#snippet overlay()}
		{#if showFirstRun && firstRun}
			<div class="first-run">
				<FirstRun
					examples={firstRun.examples}
					failed={firstRun.failed}
					onexample={firstRun.onexample}
					onblank={() => (leftFirstRun = true)}
				/>
			</div>
		{/if}
	{/snippet}
	{#snippet panel()}
		{#if formDisplayMode === 'sheet' && (activeLabeling ?? snapshot.labeling)}
			{@const currentLabeling = (activeLabeling ?? snapshot.labeling)!}
			<aside
				class="tm-sheet"
				aria-label={t('tm_editor.form_title', { from: fromStateName, to: toStateName })}
			>
				<TmLabelForm {editor} doc={snapshot.doc} labeling={currentLabeling} />
			</aside>
		{:else if !showFirstRun}
			<SidePanel bind:this={sidePanel} {tab} {tabs} ontab={chooseTab}>
				{#snippet simulation()}
					{#if tab === 'simulation'}{@render head(true)}{/if}
					<TmRunPanel
						doc={snapshot.doc}
						status={run.status}
						view={run.view}
						refusal={run.refusal}
						problem={run.problem}
						said={run.said}
						text={inputText}
						{reading}
						ontext={(value) => (inputText = value)}
						onreading={(mode) => (reading = mode)}
						onstart={(input, play) => void startRun(input, play)}
						onplay={() => runner.play()}
						onpause={() => runner.pause()}
						onstep={() => runner.step()}
						onback={() => runner.back()}
						onreset={() => runner.toStart()}
						onjump={(index) => runner.goTo(index)}
						onedit={() => runner.clear()}
					/>
					<TmTestList
						doc={snapshot.doc}
						rows={testing.rows}
						status={testing.status}
						problem={testing.problem}
						onadd={addString}
						onremove={(text) => changeTests(removeTest(testList, text))}
						onrun={(text) => void startRun(text, false)}
						onretry={() => tester.retry()}
					/>
				{/snippet}
				{#snippet table()}
					{@render head(false)}
					{#if Table}
						<Table
							doc={snapshot.doc}
							{marked}
							onapply={(command, note) => editor.apply(command, note)}
						/>
					{/if}
				{/snippet}
				{#snippet definition()}
					{@render head(false)}
					{#if Definition}
						<Definition doc={snapshot.doc} />
					{/if}
				{/snippet}
			</SidePanel>
		{/if}
	{/snippet}
</EditorFrame>

{#if filesOpen && Files}
	<Files doc={snapshot.doc} onclose={() => (filesOpen = false)} />
{/if}

<style>
	/* The place of "Coba contoh": the canvas, under the bar (as in the other editors). */
	.first-run {
		position: absolute;
		inset: var(--target-min) 0 0 0;
		pointer-events: none;
	}
	.head-start,
	.halting-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	.head-start legend,
	.halting-list legend {
		padding: 0 var(--space-1);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		color: var(--color-muted);
	}
	.tape-count {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.tape-count select {
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
	}
	.radio,
	.reject-toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target-min);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.radio input,
	.reject-toggle input {
		width: 1.125rem;
		height: 1.125rem;
	}
	.halting-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: 0 var(--space-1);
	}
	.halting-name {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		color: var(--color-ink);
	}
	.tm-sheet {
		display: flex;
		justify-content: center;
		padding: var(--space-2);
		background: var(--color-surface);
		border-top: 1px solid var(--color-border);
	}
	/* "Mesin saya" is in the header on a laptop and here on a phone; "Unduh" is here on a laptop and
	   in the machine's row of "Mesin saya" on a phone. */
	.machines,
	.files {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: var(--target-min);
		height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		cursor: pointer;
	}
	.machines:hover,
	.files:hover {
		background: var(--color-neutral-tint);
	}
	.machines svg,
	.files svg {
		stroke: currentColor;
		stroke-width: 1.8;
	}
	.machines {
		display: none;
	}
	@media (max-width: 39.99rem) {
		.machines {
			display: flex;
		}
		.files {
			display: none;
		}
	}
	.tape-count select:focus-visible,
	.machines:focus-visible,
	.files:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
</style>
