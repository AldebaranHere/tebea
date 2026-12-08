<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { SaveStatus } from '#lib/storage/index.ts';
	import Announcer from './Announcer.svelte';
	import HistoryButtons from './HistoryButtons.svelte';
	import type { Announcement, Tool } from './interaction/editor.ts';
	import SaveStatusLine from './SaveStatusLine.svelte';
	import Toast from './Toast.svelte';
	import ToolRail from './ToolRail.svelte';

	// The shared frame of the editor, laid out as a design tool on a wide screen (64 rem and more):
	//   - a sidebar on the left with the title and the save line, then the question (`brief`), the next
	//     steps (`goal`) and the layers of the machine (`layers`);
	//   - the canvas in the middle, with the tools floating at its bottom;
	//   - the inspector on the right: the actions (`primary` first) above the panel.
	// A narrower screen keeps the frame of a phone and a tablet: the question above, a bar with the
	// title over the canvas, the tools in a rail, and the panel beside or under the canvas.
	let {
		ready = false,
		tool,
		canUndo,
		canRedo,
		ontool,
		onundo,
		onredo,
		title,
		stateCount,
		saveStatus,
		persistent = true,
		hasAutosave = false,
		onfit,
		problem = null,
		hintLine = null,
		covered = false,
		toast = null,
		ontoastundo = () => {},
		ontoastdismiss = () => {},
		announcement = null,
		actionsBeforeFit,
		actions,
		stage,
		coveredContent,
		overlay,
		panel,
		brief,
		goal,
		layers,
		primary
	}: {
		ready?: boolean;
		tool: Tool;
		canUndo: boolean;
		canRedo: boolean;
		ontool: (tool: Tool) => void;
		onundo: () => void;
		onredo: () => void;
		title: string;
		stateCount: number;
		saveStatus?: SaveStatus;
		persistent?: boolean;
		hasAutosave?: boolean;
		onfit: () => void;
		problem?: 'unavailable' | 'failed' | null;
		hintLine?: string | null;
		covered?: boolean;
		toast?: Announcement | null;
		ontoastundo?: () => void;
		ontoastdismiss?: () => void;
		announcement?: Announcement | null;
		actionsBeforeFit?: Snippet;
		actions?: Snippet;
		stage: Snippet;
		coveredContent?: Snippet;
		overlay?: Snippet;
		panel?: Snippet;
		/**
		 * The question of the page: a strip across the top of the canvas on a wide screen (the argument is
		 * true), or above the editor on a narrow one.
		 */
		brief?: Snippet<[boolean]>;
		/** The next steps (a wide screen only). */
		goal?: Snippet;
		/** The layers of the machine (a wide screen only). */
		layers?: Snippet;
		/** The main action of the page, at the top of the inspector (or in the bar). */
		primary?: Snippet;
	} = $props();

	// The editor is drawn in the browser only (it waits for the storage), so the width is known at once.
	const WIDE = '(min-width: 64rem)';
	let wide = $state(typeof window !== 'undefined' && window.matchMedia(WIDE).matches);
	$effect(() => {
		const query = window.matchMedia(WIDE);
		const onchange = () => (wide = query.matches);
		query.addEventListener('change', onchange);
		return () => query.removeEventListener('change', onchange);
	});
	const sidebar = $derived(wide && (goal || layers) !== undefined);
	// What floats on the canvas starts under the strip of the question.
	let work = $state<HTMLElement>();
	let briefHeight = $state(0);
	$effect(() => {
		work?.style.setProperty('--strip-height', `${wide && brief ? briefHeight : 0}px`);
	});
	const inspector = $derived(wide && panel !== undefined);

	// The sections of the sidebar fold, as the pages and layers of a design tool do.
	let folded = $state<Record<string, boolean>>({});
</script>

{#snippet section(id: string, name: string, body: Snippet, grow: boolean)}
	<section class="section" class:grow class:folded={folded[id]} aria-labelledby="side-{id}">
		<h2 class="section-head">
			<button
				type="button"
				id="side-{id}"
				aria-expanded={!folded[id]}
				onclick={() => (folded[id] = !folded[id])}
			>
				<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
					<path d="M4.5 3l3 3-3 3" />
				</svg>
				{name}
			</button>
		</h2>
		{#if !folded[id]}
			<div class="section-body">{@render body()}</div>
		{/if}
	</section>
{/snippet}

{#snippet actionButtons()}
	{@render actionsBeforeFit?.()}
	{@render actions?.()}
	<!-- The main action is the head of the inspector; a narrow screen has it in its own tab. -->
	{#if inspector}{@render primary?.()}{/if}
{/snippet}

{#if brief && !wide}{@render brief(false)}{/if}
<div class="editor" class:wide data-ready={ready || undefined}>
	{#if sidebar}
		<nav class="sidebar" aria-label={t('sidebar.label')}>
			<div class="file">
				<p class="title">{title}</p>
				<p class="file-meta">
					<span class="count">{t('editor.count', { count: stateCount })}</span>
					{#if hasAutosave && saveStatus}
						<SaveStatusLine status={saveStatus} {persistent} />
					{/if}
				</p>
			</div>
			<div class="sections">
				{#if goal}{@render section('goal', t('sidebar.goal'), goal, false)}{/if}
				{#if layers}{@render section('layers', t('layers.heading'), layers, true)}{/if}
			</div>
		</nav>
	{:else if !wide}
		<ToolRail {tool} {canUndo} {canRedo} {ontool} {onundo} {onredo} />
	{/if}
	<div class="work" class:barless={sidebar} bind:this={work}>
		{#if brief && wide}
			<div class="brief" bind:clientHeight={briefHeight}>{@render brief(true)}</div>
		{/if}
		{#if !sidebar}
			<div class="bar">
				<p class="title">
					{title}
				</p>
				<p class="count">{t('editor.count', { count: stateCount })}</p>
				{#if hasAutosave && saveStatus}
					<SaveStatusLine status={saveStatus} {persistent} />
				{/if}
				{#if !inspector}{@render actionButtons()}{/if}
				<span class="phone-history">
					<HistoryButtons {canUndo} {canRedo} {onundo} {onredo} />
				</span>
			</div>
		{/if}
		{#if problem}
			<p class="problem" role="alert">{t(`storage.${problem}_hint`)}</p>
		{/if}
		{#if hintLine}
			<p class="hint-line">
				{hintLine}
			</p>
		{/if}
		<div class="stage" hidden={covered}>
			{@render stage()}
			<button type="button" class="fit" onclick={onfit}>{t('editor.fit')}</button>
			{#if wide}
				<div class="dock">
					<ToolRail {tool} {canUndo} {canRedo} {ontool} {onundo} {onredo} floating />
				</div>
			{/if}
		</div>
		{#if covered && coveredContent}
			{@render coveredContent()}
		{/if}
		{@render overlay?.()}
		<Toast {toast} onundo={ontoastundo} ondismiss={ontoastdismiss} />
	</div>
	{#if inspector}
		<div class="inspector">
			<div class="inspector-head">{@render actionButtons()}</div>
			{@render panel?.()}
		</div>
	{:else}
		{@render panel?.()}
	{/if}
	<Announcer {announcement} />
</div>

<style>
	.editor {
		display: flex;
		flex: 1;
		min-height: 0;
	}
	.stage {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.stage[hidden] {
		display: none;
	}
	.work {
		/* The height of the bar over the canvas: what floats on the canvas starts under it. */
		--bar-height: var(--target-min);
		position: relative;
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	.work.barless {
		--bar-height: var(--strip-height, 0px);
	}
	.brief {
		flex: none;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
	}
	.title {
		margin: 0;
		font-weight: var(--weight-strong);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.count {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-muted);
		flex-grow: 1;
		white-space: nowrap;
	}
	.phone-history {
		display: none;
	}
	.problem {
		margin: 0;
		padding: var(--space-2) var(--space-4);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	/* A phone zooms by pinching; this button floats on the canvas to bring the whole machine back into view. */
	.fit {
		display: none;
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		font-weight: var(--weight-strong);
		box-shadow: var(--shadow-popover);
		cursor: pointer;
	}
	.fit:hover {
		background: var(--color-neutral-tint);
	}
	.fit:active {
		background: var(--color-border);
	}
	/* What to do next while a transition is being made. The same words are said by the live region. */
	.hint-line {
		position: absolute;
		top: calc(var(--bar-height) + var(--space-3));
		left: 50%;
		z-index: 2;
		max-width: calc(100% - 2 * var(--space-4));
		margin: 0;
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-ink);
		font-size: var(--text-sm);
		transform: translateX(-50%);
		pointer-events: none;
	}

	/* ---- A wide screen: sidebar, canvas, inspector ---- */
	.sidebar {
		display: flex;
		flex: none;
		flex-direction: column;
		width: 15.75rem;
		min-height: 0;
		border-right: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.file {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--color-border);
	}
	.file .title {
		font-size: var(--text-base);
	}
	.file-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	.file-meta .count {
		flex-grow: 0;
		font-size: var(--text-xs);
	}
	.file-meta :global(.save) {
		font-size: var(--text-xs);
	}
	.sections {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
	}
	.section {
		display: flex;
		flex: none;
		flex-direction: column;
		border-bottom: 1px solid var(--color-border);
	}
	.section.grow {
		flex: 1 0 auto;
		border-bottom: 0;
	}
	.section-head {
		margin: 0;
		font-size: inherit;
	}
	.section-head button {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		width: 100%;
		min-height: 2.5rem;
		padding: 0 var(--space-3);
		border: 0;
		background: transparent;
		color: var(--color-ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		text-align: left;
		cursor: pointer;
	}
	.section-head button:hover {
		background: var(--color-neutral-tint);
	}
	.section-head button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(var(--focus-ring-width) * -1);
	}
	.section-head svg {
		fill: none;
		stroke: var(--color-muted);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transform: rotate(90deg);
		transition: transform var(--duration-fast) var(--ease-standard);
	}
	.folded .section-head svg {
		transform: none;
	}
	.section-body {
		padding-bottom: var(--space-2);
	}
	/* The tools float at the bottom of the canvas, in the middle. */
	.dock {
		position: absolute;
		left: 0;
		right: 0;
		bottom: var(--space-4);
		z-index: 3;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}
	.dock > :global(*) {
		pointer-events: auto;
	}
	.inspector {
		display: flex;
		flex: none;
		flex-direction: column;
		min-height: 0;
		border-left: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.inspector > :global(aside) {
		flex: 1;
		border-left: 0;
	}
	.inspector-head {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
		min-height: 3.25rem;
		padding: var(--space-1) var(--space-3);
		border-bottom: 1px solid var(--color-border);
	}
	/* No panel yet (the first run): the actions float at the top right of the canvas. */
	.inspector:not(:has(:global(aside))) {
		position: absolute;
		top: 0;
		right: 0;
		z-index: 3;
		border-left: 0;
		background: transparent;
	}
	.inspector:not(:has(:global(aside))) .inspector-head {
		border-bottom: 0;
	}
	/* When the inspector floats over the top-right of the canvas (no panel yet), keep ZoomControl clear of it. */
	.editor.wide:not(:has(:global(aside))) {
		--zoom-top: calc(var(--space-14) + var(--space-2));
	}
	.editor.wide {
		position: relative;
	}

	@media (max-width: 39.99rem) {
		/* Top to bottom: the canvas, the panel, the tools. */
		.editor {
			flex-direction: column;
		}
		.editor > :global(.work) {
			order: 1;
			z-index: 2;
		}
		.editor > :global(aside) {
			order: 2;
			z-index: 1;
		}
		.editor > :global(.rail) {
			order: 3;
		}
		/* A button of the bar keeps its 44 px, and the title gives way: the gaps are small (the hit area is the button). */
		.bar {
			gap: var(--space-1);
			padding: 0 var(--space-2) 0 var(--space-4);
		}
		.phone-history,
		.bar :global(.save) {
			flex-shrink: 0;
		}
		.phone-history {
			display: flex;
			align-items: center;
		}
		.fit {
			position: absolute;
			right: var(--space-3);
			bottom: var(--space-3);
			z-index: 2;
			display: flex;
			align-items: center;
			justify-content: center;
		}
		/* Keep the editor toast clear of the floating "Pas" button at 360 px. */
		.work > :global(.toast) {
			bottom: calc(var(--target-min) + var(--space-5));
		}
		/* The bar is full: the number of states is in the table (S5). */
		.count {
			display: none;
		}
		.title {
			flex: 1 1 0;
			min-width: 0;
		}
	}
</style>
