<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { Params } from '#lib/i18n/translate.ts';
	import type { Component, ComponentProps, Snippet } from 'svelte';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { engine } from '#lib/engine/client.ts';
	import KindSwitch from './KindSwitch.svelte';
	import SidePanel from './SidePanel.svelte';
	import { createRunner } from './run.ts';
	import type { Text } from './run-text.ts';
	import { SANDBOX_TABS, readTab, saveTab } from './panel-tab.ts';
	import type { FeedbackContext, PanelTab } from './panel-tab.ts';
	import type { TableViewProps as TableProps } from './table-props.ts';
	import type { ConversionProps, ConversionShown } from './conversion-props.ts';
	import type { Kind } from './document.ts';
	import { TEST_LIMITS, addTest, readTests, removeTest } from './test-list.ts';
	import { coverStrings } from './cover.ts';
	import { createTester } from './tester.ts';
	import { createChecker } from './checker.ts';
	import { flagsOf } from './checks.ts';
	import type { Autosave } from '#lib/storage/index.ts';
	import type { Titles } from '#lib/storage/store.ts';
	import { localizedTitle } from '#lib/storage/titles.ts';
	import EditorCanvas from './EditorCanvas.svelte';
	import FsmLabelBox from './FsmLabelBox.svelte';
	import { fsmDiagram } from './diagram/geometry.ts';
	import FirstRun from './FirstRun.svelte';
	import type { Example } from '#lib/examples/examples.ts';
	import { toMachine } from './document.ts';
	import type { MachineDocument } from './document.ts';
	import { createEditor } from './interaction/editor.ts';
	import EditorFrame from './EditorFrame.svelte';
	import type { Step } from './GoalSteps.svelte';
	import { useAutosaveBinding } from './autosave-binding.svelte.ts';

	// The editor of a machine: the tools, the canvas and the title bar. It starts from `doc`; later
	// changes to the prop are not read (the editor owns the document and its history).
	//
	// With `autosave`, each change of the document is saved on the device a little later, and the
	// title bar says so. `persistent` is false when the browser gives no storage.
	let {
		doc,
		autosave,
		persistent = true,
		titles,
		library,
		tests: savedTests,
		firstRun,
		onhelp,
		onopendoc,
		onshare,
		onexport,
		machines,
		tabs = SANDBOX_TABS,
		startTab,
		feedbackSlot,
		brief,
		primary,
		alphabet
	}: {
		doc: MachineDocument;
		autosave?: Autosave;
		persistent?: boolean;
		/** The titles of a machine from our content: the bar shows the one of the language. */
		titles?: Titles;
		/** The list of saved machines: how many, and how to open it (a phone has its button here). */
		library?: { count: number; onopen: () => void };
		/** The test strings that were saved with the machine (read again here: anything may be in the record). */
		tests?: unknown;
		/** With this, an empty machine shows "Coba contoh" over the canvas. */
		firstRun?: {
			examples: readonly Example[];
			tourSeen: boolean;
			/** The Sandbox was opened on this device before: on a phone the sheet starts folded. */
			returning?: boolean;
			failed: boolean;
			onexample: (id: string) => void;
			ontour: () => void;
		};
		/** The "?" button of the bar: the tour. */
		onhelp?: () => void;
		/** The result of a conversion: a document that the page opens as a machine of its own. */
		onopendoc?: (doc: MachineDocument) => void;
		/** The share button: the page shows the dialog for this document (the machine as it is now). */
		onshare?: (doc: MachineDocument) => void;
		/** The "Ekspor ke kode" button: the page shows the export dialog for this document. */
		onexport?: (doc: MachineDocument) => void;
		/** The other saved machines, for the second machine of a union, and how to read one. */
		machines?: Pick<ConversionProps, 'others' | 'load'>;
		/** The tabs of the panel, in order. A page of a question leaves out Konversi and adds Umpan balik. */
		tabs?: readonly PanelTab[];
		/** The tab that opens first, if the panel has it (else the one that was open last). */
		startTab?: PanelTab;
		/** What the tab Umpan balik shows. It gets the machine as it is now and a way to run a string in Simulasi. */
		feedbackSlot?: Snippet<[FeedbackContext]>;
		/** The question of the page: a strip over the canvas on a wide screen (the argument is true). */
		brief?: Snippet<[boolean]>;
		/**
		 * The main action of the page (on a question: "Periksa jawaban"). It is the button at the top of
		 * the inspector and the last of the next steps; `tab` opens first, and `done` checks the step.
		 */
		primary?: { label: string; tab: PanelTab; run: () => void; done: boolean };
		/**
		 * The alphabet that a question asks for. The sidebar then names the machine by its type and Σ (the
		 * question has the title), and the layers mark a symbol that is not in Σ.
		 */
		alphabet?: readonly string[];
	} = $props();

	/** The title of the machine, as one undo step (the list "Mesin saya" calls this). */
	export function setTitle(title: string) {
		return editor.setTitle(title);
	}

	const editor = createEditor(untrack(() => doc));
	// The page is drawn before it takes keys and touches; the tests wait for this mark.
	let ready = $state(false);
	onMount(() => (ready = true));
	let snapshot = $state(editor.getState());
	let canvas: ReturnType<typeof EditorCanvas>;
	$effect(() => editor.subscribe(() => (snapshot = editor.getState())));

	// The checks: the engine (in its worker) looks at the machine a moment after each change, and
	// the states that have something to look at get a mark on the diagram.
	const checker = createChecker({ validate: (d) => engine.validate(toMachine(d)) });
	let checks = $state.raw({
		status: checker.status(),
		items: checker.items(),
		problem: checker.problem()
	});
	$effect(() => {
		const read = () =>
			(checks = { status: checker.status(), items: checker.items(), problem: checker.problem() });
		const stop = checker.subscribe(read);
		// A new check only when the document is a new one (not for a selection or a tool).
		let last = untrack(() => editor.getState().doc);
		const stopEditor = editor.subscribe(() => {
			const next = editor.getState().doc;
			if (next === last) return;
			last = next;
			checker.schedule(next);
		});
		// The first check, after the first draw.
		checker.schedule(last);
		return () => {
			stop();
			stopEditor();
			checker.dispose();
		};
	});
	const flags = $derived(flagsOf(checks.items));

	// Running one string: one call to the engine, and then the page steps through the answer. Any
	// change of the document makes the run old, so it is cleared (a run is not part of the history).
	const runner = createRunner({
		simulate: (d, input) => engine.simulate(toMachine(d), input)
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
	// The test strings: saved with the machine (not in the document, not in the undo history), and
	// run in the engine after each change of the machine or of the list.
	const tester = createTester({
		run: (d, inputs) => engine.simulateMany(toMachine(d), inputs)
	});
	let testList = $state.raw(readTests(untrack(() => savedTests)));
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
		// Not tracked: a change of the list must not end this effect (that would end the tester).
		untrack(() => tester.schedule(last, testList));
		return () => {
			stop();
			stopEditor();
			tester.dispose();
		};
	});
	function changeTests(list: string[]) {
		testList = list;
		autosave?.scheduleTests(list);
		tester.schedule(editor.getState().doc, list);
	}
	function addString(text: string): Text | null {
		const added = addTest(testList, text);
		if (!added.ok) return added.error;
		changeTests(added.list);
		addedTest = true;
		return null;
	}
	// "Buat string uji otomatis": one string per transition, the ones not in the list yet.
	function addCover(): Text {
		const doc = editor.getState().doc;
		if (doc.start === null) return { key: 'test.cover_no_start', params: {} };
		const room = TEST_LIMITS.count - testList.length;
		const fresh = coverStrings(doc, TEST_LIMITS.count).filter((s) => !testList.includes(s));
		if (fresh.length === 0) return { key: 'test.cover_none', params: {} };
		if (room <= 0) return { key: 'test.too_many', params: { limit: TEST_LIMITS.count } };
		const added = fresh.slice(0, room);
		changeTests([...testList, ...added]);
		addedTest = true;
		return { key: 'test.cover_done', params: { count: added.length } };
	}

	// "Coba contoh" is over the canvas while the machine is empty. It goes away for good (in this
	// editor) when a state is added or the student chooses to start from an empty canvas: a student who
	// deletes everything is working, and the card must not cover the canvas again.
	let leftFirstRun = $state(false);
	$effect(() => {
		if (snapshot.doc.states.length > 0) leftFirstRun = true;
	});
	const showFirstRun = $derived(
		firstRun !== undefined && !leftFirstRun && snapshot.doc.states.length === 0
	);
	// The card takes rows that are already text, so that the PDA mode can give it its own rows: the
	// FSM's examples are mapped here, in the language of the page.
	const firstRunRows = $derived(
		(firstRun?.examples ?? []).map((example) => ({
			id: example.id,
			title: example.title[getLocale()],
			description: example.description[getLocale()],
			chip: t(example.kind === 'dfsm' ? 'first.kind_dfsm' : 'first.kind_ndfsm')
		}))
	);

	// The tabs of the panel; the last one that was open is remembered on this device.
	let tab = $state<PanelTab>(
		untrack(() => (startTab && tabs.includes(startTab) ? startTab : readTab(undefined, tabs)))
	);
	function chooseTab(next: PanelTab) {
		tab = next;
		saveTab(next);
	}
	// DFSM or NDFSM: one undo step, and a screen reader hears the new type.
	function chooseKind(kind: Kind) {
		editor.apply(
			{ type: 'setKind', kind },
			{ say: { key: 'editor.kind_set', params: { kind: t(`kind.${kind}`) } } }
		);
	}

	// The table is code that is needed only when its tab opens: it is loaded then. So is the tab of the
	// conversions. While a conversion is open, its machine covers the canvas (the editor stays under it).
	let Table = $state<Component<TableProps> | null>(null);
	let Conversion = $state<Component<ConversionProps> | null>(null);
	let ConversionCanvas = $state<Component<
		ComponentProps<typeof import('./ConversionCanvas.svelte').default>
	> | null>(null);
	let DefinitionView = $state<Component<
		ComponentProps<typeof import('./DefinitionView.svelte').default>
	> | null>(null);
	let RunPanel = $state<Component<
		ComponentProps<typeof import('./RunPanel.svelte').default>
	> | null>(null);
	let TestList = $state<Component<
		ComponentProps<typeof import('./TestList.svelte').default>
	> | null>(null);
	let ChecksList = $state<Component<
		ComponentProps<typeof import('./ChecksList.svelte').default>
	> | null>(null);
	let conversionView = $state.raw<ConversionShown | null>(null);
	const covered = $derived(conversionView !== null && tab === 'conversion');
	$effect(() => {
		if (!showFirstRun) {
			if (!RunPanel) {
				void import('./RunPanel.svelte').then((module) => (RunPanel = module.default));
			}
			if (!TestList) {
				void import('./TestList.svelte').then((module) => (TestList = module.default));
			}
			if (!ChecksList) {
				void import('./ChecksList.svelte').then((module) => (ChecksList = module.default));
			}
		}
		if (tab === 'table' && !Table) {
			void import('./TableView.svelte').then((module) => (Table = module.default));
		}
		if (tab === 'definition' && !DefinitionView) {
			void import('./DefinitionView.svelte').then((module) => (DefinitionView = module.default));
		}
		if (tab === 'conversion' && !Conversion) {
			void import('./ConversionPanel.svelte').then((module) => (Conversion = module.default));
		}
		if (covered && !ConversionCanvas) {
			void import('./ConversionCanvas.svelte').then(
				(module) => (ConversionCanvas = module.default)
			);
		}
	});

	// Auto layout ("Tata letak otomatis"): the places come from a worker that is started now (the
	// library is not in the first load). The result is one undo step, with a message with Urungkan.
	// A machine that changed meanwhile, a machine that is too big, a failure and a timeout each say so
	// calmly and change nothing.
	let laying = $state(false);
	let layoutNote = $state<{ key: MessageKey; params: Params } | null>(null);
	$effect(() => {
		if (!layoutNote) return;
		const timer = setTimeout(() => (layoutNote = null), 6000);
		return () => clearTimeout(timer);
	});
	let cancelLayout: (() => void) | null = null;
	async function autoLayout() {
		if (laying) return;
		const doc = editor.getState().doc;
		if (doc.states.length === 0) return;
		const [{ layoutGraph, placeAll, refusalOf }, { LayoutCancelled, LayoutTimeout, layoutClient }] =
			await Promise.all([import('./layout.ts'), import('./layout-client.ts')]);
		cancelLayout = () => layoutClient.cancel();
		const refusal = refusalOf(doc);
		if (refusal) {
			layoutNote = refusal;
			return;
		}
		laying = true;
		layoutNote = null;
		try {
			const positions = await layoutClient.run(layoutGraph(doc));
			if (editor.getState().doc !== doc) {
				layoutNote = { key: 'layout.stale', params: {} };
				return;
			}
			const command = placeAll(doc, positions);
			if (command) {
				editor.apply(command, { say: { key: 'layout.done' }, toast: true });
			} else {
				layoutNote = { key: 'layout.done', params: {} };
			}
			canvas.zoom('fit');
		} catch (error) {
			if (error instanceof LayoutCancelled) return;
			layoutNote = {
				key: error instanceof LayoutTimeout ? 'layout.timeout' : 'layout.failed',
				params: {}
			};
		} finally {
			laying = false;
		}
	}
	$effect(() => () => cancelLayout?.());

	const active = $derived(new Set(run.view?.active ?? []));
	const taken = $derived(new Set(run.view?.taken.map((e) => `${e.from}>${e.to}`) ?? []));
	// Where the next symbol goes, drawn dashed: students asked to see the current and the next state
	// (survey feedback, 2026-12).
	const next = $derived(new Set(run.view?.next ?? []));
	const upcoming = $derived(new Set(run.view?.upcoming.map((e) => `${e.from}>${e.to}`) ?? []));
	// A string from the feedback of a question: Simulasi opens and the run starts at its first step.
	function tryString(input: string) {
		chooseTab('simulation');
		void startRun(input, false);
	}
	// The next steps of the sidebar: what a machine needs, then the last action of the page (on a question,
	// "Periksa jawaban"; in the Sandbox, a run of one string). Each step does itself, or its first part.
	// Only what the student did here counts: an example arrives with its test strings saved, and a
	// list the student never ran must not tick "Uji sebuah string" (survey feedback, 2026-12).
	let ran = $state(false);
	let addedTest = $state(false);
	$effect(() => {
		if (run.status === 'ready') ran = true;
	});
	function runPrimary() {
		if (primary) {
			chooseTab(primary.tab);
			primary.run();
			return;
		}
		chooseTab('simulation');
		queueMicrotask(() => document.getElementById('run-input')?.focus());
	}
	const steps = $derived.by((): Step[] => {
		const d = snapshot.doc;
		const has = d.states.length > 0;
		const pickedId = snapshot.selection.length === 1 ? snapshot.selection[0] : undefined;
		return [
			{
				label: 'goal.add_state',
				hint: 'goal.add_state_hint',
				done: has,
				ready: true,
				run: () => editor.setTool('addState')
			},
			{
				label: 'goal.start',
				hint: 'goal.start_hint',
				done: d.start !== null,
				ready: has,
				run: () => {
					const id = pickedId ?? d.states[0]?.id;
					const state = d.states.find((s) => s.id === id);
					if (!state || d.start === id) return;
					editor.apply(
						{ type: 'setStart', id: state.id },
						{ say: { key: 'editor.start_set', params: { name: state.name } }, toast: true }
					);
				}
			},
			{
				label: 'goal.accepting',
				hint: 'goal.accepting_hint',
				done: d.accepting.length > 0,
				ready: has,
				run: () => {
					const id = pickedId ?? d.states.at(-1)?.id;
					const state = d.states.find((s) => s.id === id);
					if (!state || d.accepting.includes(state.id)) return;
					editor.apply(
						{ type: 'setAccepting', id: state.id, accepting: true },
						{ say: { key: 'editor.accepting_on', params: { name: state.name } }, toast: true }
					);
				}
			},
			{
				label: 'goal.transition',
				hint: 'goal.transition_hint',
				done: d.transitions.length > 0,
				ready: has,
				run: () => editor.setTool('transition')
			},
			primary
				? {
						label: 'goal.check',
						hint: 'goal.check_hint',
						done: primary.done,
						ready: has,
						run: runPrimary
					}
				: {
						label: 'goal.test',
						hint: 'goal.test_hint',
						done: ran || addedTest,
						ready: has,
						run: runPrimary
					}
		];
	});

	async function startRun(input: string, play: boolean) {
		await runner.start(editor.getState().doc, input);
		if (play) runner.play();
		else runner.step();
	}

	// Saving: each new document goes to the autosave. When the tab is hidden or closed, what waits
	// is saved at once.
	const autosaveBinding = useAutosaveBinding({
		editor,
		autosave: () => autosave,
		persistent: () => persistent,
		dirty: () => snapshot.dirty
	});
	const saveStatus = $derived(autosaveBinding.saveStatus);
	const problem = $derived(autosaveBinding.problem);
	// The sidebar (GoalSteps and LayersPanel) is only shown on wide screens (>= 64rem); lazy-load
	// both so phones do not download or parse desktop-only sidebar JS and CSS on initial load.
	let GoalStepsComponent = $state<Component<{ steps: readonly Step[] }> | null>(null);
	let LayersPanelComponent = $state<Component<{
		editor: typeof editor;
		doc: MachineDocument;
		selection: typeof snapshot.selection;
		edge: typeof snapshot.edge;
		allowed?: readonly string[];
	}> | null>(null);
	$effect(() => {
		const query = window.matchMedia('(min-width: 64rem)');
		const loadSidebar = () => {
			if (!query.matches) return;
			if (!GoalStepsComponent) {
				void import('./GoalSteps.svelte').then((m) => (GoalStepsComponent = m.default));
			}
			if (!LayersPanelComponent) {
				void import('./LayersPanel.svelte').then((m) => (LayersPanelComponent = m.default));
			}
		};
		loadSidebar();
		query.addEventListener('change', loadSidebar);
		return () => query.removeEventListener('change', loadSidebar);
	});
</script>

{#snippet goalSteps()}
	{#if GoalStepsComponent}<GoalStepsComponent {steps} />{/if}
{/snippet}
{#snippet layerList()}
	{#if LayersPanelComponent}
		<LayersPanelComponent
			{editor}
			doc={snapshot.doc}
			selection={snapshot.selection}
			edge={snapshot.edge}
			allowed={alphabet}
		/>
	{/if}
{/snippet}
{#snippet primaryButton()}
	{#if primary}
		<button type="button" class="primary" onclick={runPrimary}>{primary.label}</button>
	{/if}
{/snippet}
<EditorFrame
	{ready}
	tool={snapshot.tool}
	canUndo={snapshot.canUndo}
	canRedo={snapshot.canRedo}
	ontool={(tool) => editor.setTool(tool)}
	onundo={() => editor.undo()}
	onredo={() => editor.redo()}
	title={alphabet
		? t('sidebar.machine', {
				kind: t(`kind.${snapshot.doc.kind}`),
				alphabet: `{${alphabet.join(', ')}}`
			})
		: localizedTitle(titles, snapshot.doc.title, getLocale()) || t('editor.untitled')}
	stateCount={snapshot.doc.states.length}
	hasAutosave={autosave !== undefined}
	{saveStatus}
	{persistent}
	onfit={() => canvas.zoom('fit')}
	{problem}
	hintLine={snapshot.tool === 'transition' && snapshot.labeling === null
		? t(snapshot.link ? 'editor.hint_pick_target' : 'editor.hint_pick_source')
		: null}
	{covered}
	toast={snapshot.toast}
	ontoastundo={() => editor.undo()}
	ontoastdismiss={() => editor.dismissToast()}
	announcement={snapshot.announcement}
	{brief}
	goal={goalSteps}
	layers={layerList}
	primary={primary ? primaryButton : undefined}
>
	{#snippet actionsBeforeFit()}
		{#if snapshot.doc.states.length > 0}
			<button type="button" class="layout" aria-busy={laying} onclick={() => void autoLayout()}>
				{t('editor.menu.layout')}
			</button>
		{/if}
	{/snippet}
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
		{#if onhelp}
			<button type="button" class="help" aria-label={t('help.open')} onclick={onhelp}>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<circle cx="12" cy="12" r="9" />
					<path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.6" stroke-linecap="round" />
					<path d="M12 16.8h.01" stroke-linecap="round" />
				</svg>
			</button>
		{/if}
		{#if onexport && snapshot.doc.states.length > 0}
			<button
				type="button"
				class="share export"
				aria-label={t('export.open_button')}
				title={t('export.open_button')}
				onclick={() => onexport(snapshot.doc)}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
					<path d="M13.4 4.5l-2.8 15" stroke-linecap="round" />
				</svg>
			</button>
		{/if}
		{#if onshare && snapshot.doc.states.length > 0}
			<button
				type="button"
				class="share"
				aria-label={t('share.open_button')}
				onclick={() => onshare(snapshot.doc)}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<circle cx="6" cy="12" r="2.4" />
					<circle cx="18" cy="6" r="2.4" />
					<circle cx="18" cy="18" r="2.4" />
					<path d="M8.1 10.9l7.8-3.8M8.1 13.1l7.8 3.8" stroke-linecap="round" />
				</svg>
			</button>
		{/if}
	{/snippet}
	{#snippet stage()}
		<EditorCanvas
			bind:this={canvas}
			{editor}
			state={snapshot}
			diagram={fsmDiagram}
			{flags}
			{active}
			{taken}
			{next}
			{upcoming}
			onlayout={() => void autoLayout()}
		>
			{#snippet label(slot)}
				<FsmLabelBox {editor} doc={snapshot.doc} labeling={snapshot.labeling} slotData={slot} />
			{/snippet}
		</EditorCanvas>
	{/snippet}
	{#snippet coveredContent()}
		{#if conversionView && covered && ConversionCanvas}
			<ConversionCanvas doc={conversionView.doc} active={conversionView.active} />
		{/if}
	{/snippet}
	{#snippet overlay()}
		{#if layoutNote}
			<p class="layout-note" aria-live="polite">{t(layoutNote.key, layoutNote.params)}</p>
		{/if}
		{#if showFirstRun && firstRun}
			<div class="first-run">
				<FirstRun
					examples={firstRunRows}
					tourSeen={firstRun.tourSeen}
					returning={firstRun.returning}
					failed={firstRun.failed}
					onexample={firstRun.onexample}
					onblank={() => (leftFirstRun = true)}
					ontour={firstRun.ontour}
				/>
			</div>
		{/if}
	{/snippet}
	{#snippet panel()}
		{#snippet feedbackPane()}
			{#if feedbackSlot}{@render feedbackSlot({ doc: snapshot.doc, tryString })}{/if}
		{/snippet}
		<!-- Nothing to run, test or copy exists before a machine is chosen: the panel waits for one. -->
		{#if !showFirstRun}
			<SidePanel {tab} {tabs} ontab={chooseTab} feedback={feedbackSlot ? feedbackPane : undefined}>
				{#snippet simulation()}
					{#if RunPanel}
						<RunPanel
							status={run.status}
							view={run.view}
							refusal={run.refusal}
							problem={run.problem}
							said={run.said}
							onstart={(input, play) => void startRun(input, play)}
							onplay={() => runner.play()}
							onpause={() => runner.pause()}
							onstep={() => runner.step()}
							onback={() => runner.back()}
							onreset={() => runner.toStart()}
							onedit={() => runner.clear()}
						/>
					{/if}
					{#if TestList}
						<TestList
							rows={testing.rows}
							status={testing.status}
							problem={testing.problem}
							onadd={addString}
							onremove={(text) => changeTests(removeTest(testList, text))}
							onretry={() => tester.retry()}
							oncover={addCover}
						/>
					{/if}
					{#if ChecksList}
						<ChecksList
							status={checks.status}
							items={checks.items}
							problem={checks.problem}
							onretry={() => checker.retry()}
							onselect={(id) => editor.focusState(id, { keepSelection: false })}
						/>
					{/if}
				{/snippet}
				{#snippet table()}
					<KindSwitch kind={snapshot.doc.kind} onchange={chooseKind} />
					{#if Table}
						<Table
							doc={snapshot.doc}
							selection={snapshot.selection}
							onapply={(command, note) => editor.apply(command, note)}
							onselect={(id) => editor.selectOnly(id)}
						/>
					{/if}
				{/snippet}
				{#snippet definition()}
					<KindSwitch kind={snapshot.doc.kind} onchange={chooseKind} />
					{#if DefinitionView}
						<DefinitionView doc={snapshot.doc} />
					{/if}
				{/snippet}
				{#snippet conversion()}
					{#if Conversion}
						<Conversion
							doc={snapshot.doc}
							onshow={(shown) => (conversionView = shown)}
							onopen={(result) => onopendoc?.(result)}
							others={machines?.others}
							load={machines?.load}
						/>
					{/if}
				{/snippet}
			</SidePanel>
		{/if}
	{/snippet}
</EditorFrame>

<style>
	/* Drawn 36 px high, so that it does not touch the lines of the bar; the hit area is 44 px. */
	.layout {
		position: relative;
		min-height: 2.25rem;
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	.layout::after {
		content: '';
		position: absolute;
		inset: -4px 0;
	}
	.layout:hover {
		background: var(--color-neutral-tint);
	}
	/* The main action of the page, like the share button of a design tool. */
	.primary {
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		border: 0;
		border-radius: var(--radius-lg);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font: inherit;
		font-weight: var(--weight-strong);
		white-space: nowrap;
		cursor: pointer;
	}
	.primary:hover {
		background: var(--color-accent-ink);
	}
	.primary:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.layout-note {
		position: absolute;
		top: calc(var(--bar-height, var(--target-min)) + var(--space-3));
		left: 0;
		right: 0;
		z-index: 2;
		width: max-content;
		max-width: calc(100% - 2 * var(--space-4));
		margin: 0 auto;
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-ink);
		font-size: var(--text-sm);
		pointer-events: none;
	}
	.help:hover,
	.share:hover,
	.machines:hover {
		background: var(--color-neutral-tint);
	}
	.help,
	.share {
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--target-min);
		height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		cursor: pointer;
	}
	.help svg,
	.share svg {
		stroke: currentColor;
		stroke-width: 1.8;
	}
	/* The place of "Coba contoh": the canvas, under the bar. */
	.first-run {
		position: absolute;
		inset: var(--bar-height, var(--target-min)) 0 0 0;
		pointer-events: none;
	}
	/* On a laptop the button "Mesin saya" is in the header; a phone has it here. */
	.machines {
		display: none;
		align-items: center;
		justify-content: center;
		width: var(--target-min);
		height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		cursor: pointer;
	}
	.machines svg {
		stroke: currentColor;
		stroke-width: 1.8;
	}

	@media (max-width: 39.99rem) {
		.help,
		.machines {
			flex-shrink: 0;
		}
		/* The bar is full: on a phone, auto layout is in the menu of the empty canvas. */
		.layout {
			display: none;
		}
		/* The bar is full: on a phone "Bagikan" is in the row of the machine in "Mesin saya". */
		.share {
			display: none;
		}
		.machines {
			display: flex;
			align-items: center;
		}
	}
</style>
