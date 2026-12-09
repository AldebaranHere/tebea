<script lang="ts">
	import { onMount } from 'svelte';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import { openStore } from '#lib/storage/index.ts';
	import type { MachineStore } from '#lib/storage/store.ts';
	import { loadProgress, resetProgress, statusOf, summarize } from '#lib/storage/progress.ts';
	import type { Progress } from '#lib/storage/progress.ts';
	import FilterBar from '#lib/questions/FilterBar.svelte';
	import FilterGroups from '#lib/questions/FilterGroups.svelte';
	import QuestionCard from '#lib/questions/QuestionCard.svelte';
	import {
		NO_FILTERS,
		activeCount,
		applyFilters,
		facets,
		filtersToSearch,
		parseFilters,
		topicOf,
		TOPICS
	} from '#lib/questions/list.ts';
	import type { Filters } from '#lib/questions/list.ts';

	// The list of questions with its three filters. The page is prerendered with the whole list; the
	// filters work in the browser and are kept in the address (?minggu=1&jenis=build-dfsm&tingkat=2),
	// so that a filtered list can be shared. On a phone the filters are in a sheet that opens with the
	// button "Filter" and applies with "Terapkan".
	let { data } = $props();

	const available = $derived(facets(data.questions));
	let filters = $state<Filters>(NO_FILTERS);
	// What is chosen in the sheet, before "Terapkan".
	let pending = $state<Filters>(NO_FILTERS);
	let sheet = $state<HTMLDialogElement>();

	const shown = $derived(applyFilters(data.questions, filters));
	const active = $derived(activeCount(filters));

	// The list in weeks, the order of the course: each week says what it trains and how much of it is done.
	const weeks = $derived(
		[...new Set(shown.map((item) => item.week))].map((week) => {
			const items = shown.filter((item) => item.week === week);
			return {
				week,
				items,
				topics: TOPICS.filter((topic) => items.some((item) => topicOf(item) === topic)),
				solved: items.filter((item) => statusOf(progress?.get(item.id)) === 'solved').length
			};
		})
	);

	// The progress of the student, read from the device once the page is in the browser (the page is prerendered
	// and has none). It is shown only when the browser keeps it: with no storage there is nothing to show.
	let store: MachineStore | null = null;
	let progress = $state.raw<ReadonlyMap<string, Progress> | null>(null);
	let confirming = $state(false);
	let resetDone = $state(false);
	const summary = $derived(progress ? summarize(data.questions, progress) : null);

	// The prerendered page has no filter (an address with a search part cannot be prerendered), so the
	// filters of the address are read here, once the page is in the browser.
	onMount(() => {
		filters = parseFilters(location.search);
		void (async () => {
			try {
				const opened = await openStore();
				if (!opened.persistent) return;
				store = opened.store;
				progress = await loadProgress(opened.store);
			} catch {
				// No progress to show; the list works without it.
			}
		})();
	});

	// Set CSS custom property via CSSOM instead of an inline `style` attribute (strict CSP in WebKit).
	function setDone(ratio: number) {
		return (node: HTMLElement) => {
			node.style.setProperty('--done', String(ratio));
		};
	}

	async function reset() {
		confirming = false;
		if (!store) return;
		try {
			await resetProgress(store);
			progress = await loadProgress(store);
			resetDone = true;
		} catch {
			// The list is as it was.
		}
	}

	function apply(next: Filters) {
		filters = next;
		// The state that the router keeps in the entry is passed on, so that it is not lost.
		history.replaceState(history.state, '', location.pathname + filtersToSearch(next));
	}

	function openSheet() {
		pending = filters;
		sheet?.showModal();
	}

	function applySheet() {
		apply(pending);
		sheet?.close();
	}

	const localeTag = $derived(ogLocale(getLocale()));
	const pageTitle = $derived(`${t('nav.soal')} · ${t('app.name')}`);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={t('soal.description')} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={t('soal.description')} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={localeTag} />
</svelte:head>

<div class="page">
	<header class="head">
		<div>
			<h1 class="page-title">{t('nav.soal')}</h1>
			<p class="page-lead">{t('soal.intro')}</p>
		</div>
		<!-- The card is read from the device after the page opens: its place is kept, so that the list does not jump. -->
		<div class="progress">
			{#if summary}
				<p class="tally" aria-hidden="true">
					<span class="solved">{summary.solved}</span><span class="total">/ {summary.total}</span>
				</p>
				<div class="bar" aria-hidden="true">
					<span {@attach setDone(summary.total ? summary.solved / summary.total : 0)}></span>
				</div>
				<p class="muted" role="status">
					{t('soal.progress', { solved: summary.solved, total: summary.total })}
					{#if resetDone}<span class="sr-only"> {t('soal.reset_done')}</span>{/if}
				</p>
				{#if summary.solved + summary.attempted > 0 && !confirming}
					<button
						type="button"
						class="plain"
						onclick={() => {
							confirming = true;
							resetDone = false;
						}}
					>
						{t('soal.reset')}
					</button>
				{/if}
			{/if}
		</div>
	</header>
	{#if summary}
		{#if confirming}
			<div class="confirm" role="alertdialog" aria-labelledby="soal-reset-question">
				<p id="soal-reset-question">{t('soal.reset_confirm')}</p>
				<div class="row">
					<button type="button" class="danger" onclick={() => void reset()}
						>{t('soal.reset_yes')}</button
					>
					<button type="button" onclick={() => (confirming = false)}
						>{t('soal.reset_cancel')}</button
					>
				</div>
			</div>
		{/if}
	{/if}

	{#if data.questions.length === 0}
		<p class="empty">{t('soal.empty')}</p>
	{:else}
		<div class="panel">
			<div class="filters">
				<FilterBar {available} value={filters} onchange={apply} />
			</div>
			<div class="panel-foot">
				<button type="button" class="sheet-button" onclick={openSheet}>
					{t('soal.filter_button', { count: active })}
				</button>
				<p class="count" role="status">{t('soal.count', { count: shown.length })}</p>
				<!-- With nothing to show, the empty state below has the same button, so it is not here twice. -->
				{#if active > 0 && shown.length > 0}
					<button type="button" class="plain clear" onclick={() => apply(NO_FILTERS)}
						>{t('soal.clear')}</button
					>
				{/if}
			</div>
		</div>

		{#if shown.length === 0}
			<div class="empty">
				<p>{t('soal.no_match')}</p>
				<button type="button" onclick={() => apply(NO_FILTERS)}>{t('soal.clear')}</button>
			</div>
		{:else}
			{#each weeks as group (group.week)}
				<section class="week" aria-labelledby="soal-week-{group.week}">
					<header class="week-head">
						<h2 id="soal-week-{group.week}">{t('soal.week', { week: group.week })}</h2>
						<p class="topics">{group.topics.map((topic) => t(`topic.${topic}`)).join(' · ')}</p>
						<p class="week-count">
							{progress
								? t('soal.week_solved', { solved: group.solved, total: group.items.length })
								: t('soal.count', { count: group.items.length })}
						</p>
					</header>
					<ul class="cards">
						{#each group.items as item (item.id)}
							<li>
								<QuestionCard {item} status={statusOf(progress?.get(item.id))} showWeek={false} />
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		{/if}
	{/if}
</div>

<dialog bind:this={sheet} class="sheet" aria-labelledby="soal-sheet-title">
	<div class="body">
		<header>
			<h2 id="soal-sheet-title">{t('soal.sheet_title')}</h2>
			<button type="button" class="plain" onclick={() => sheet?.close()}>{t('soal.close')}</button>
		</header>
		<FilterGroups name="sheet" {available} value={pending} onchange={(next) => (pending = next)} />
		<footer>
			<button type="button" onclick={() => (pending = NO_FILTERS)}>{t('soal.clear')}</button>
			<button type="button" class="primary" onclick={applySheet}>{t('soal.apply')}</button>
		</footer>
	</div>
</dialog>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: var(--page-width);
		margin: 0 auto;
		padding: var(--space-10) var(--space-4) var(--space-16);
	}
	h2,
	p {
		margin: 0;
	}
	/* The head: the title and what the page is for on the left, the progress of the student on the right. */
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(15rem, 19rem);
		align-items: end;
		gap: var(--space-6) var(--space-10);
		margin-bottom: var(--space-5);
	}
	.head > div {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.progress {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-height: 6.25rem; /* the card's height, kept before the progress is read */
	}
	.progress:has(p) {
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
	}
	.tally {
		display: flex;
		align-items: baseline;
		gap: var(--space-1-5);
		font-family: var(--font-display);
	}
	.solved {
		font-size: var(--text-xl);
		font-weight: 500;
		line-height: 1;
	}
	.total {
		color: var(--color-muted);
		font-size: var(--text-base);
	}
	.bar {
		height: 0.375rem;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--color-neutral-tint);
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--color-success);
		transform: scaleX(var(--done));
		transform-origin: 0 50%;
		transition: transform var(--duration-base) var(--ease-standard);
	}
	.progress .plain {
		align-self: flex-start;
		min-height: var(--target-min);
		padding: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.muted {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.confirm {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
	}
	.confirm p {
		margin: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.danger {
		border-color: var(--color-warning-ink);
		font-weight: var(--weight-strong);
	}
	/* The filters, the count and the way back to the whole list: one bar. */
	.panel {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-3);
		padding: var(--space-1-5) var(--space-5);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
	}
	.filters {
		min-width: 0;
	}
	.panel-foot {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-3);
		min-height: var(--target-min);
	}
	.count {
		color: var(--color-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.clear {
		padding: 0 var(--space-2);
		font-size: var(--text-sm);
	}
	/* A week: its name, what it trains and how much is done, on a bar that stays in view while its
	   questions scroll under the site header. */
	.week {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}
	.week-head {
		position: sticky;
		top: var(--header-height);
		z-index: 1;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-ground);
	}
	.week-head h2 {
		font: 500 var(--text-xl) / var(--leading-tight) var(--font-display);
		letter-spacing: -0.01em;
	}
	.topics {
		overflow: hidden;
		color: var(--color-muted);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.week-count {
		color: var(--color-muted);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		color: var(--color-muted);
	}
	button {
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.primary {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}
	.plain {
		border-color: transparent;
		background: transparent;
		text-decoration: underline;
	}

	/* A laptop has the filters in the page; a phone has the button and the sheet. */
	.sheet-button {
		display: none;
	}
	dialog.sheet {
		width: min(30rem, calc(100% - 2 * var(--space-4)));
		max-height: min(40rem, calc(100dvh - 2 * var(--space-4)));
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		color: var(--color-ink);
		box-shadow: var(--shadow-popover);
	}
	dialog.sheet::backdrop {
		background: color-mix(in srgb, var(--color-ink) 40%, transparent);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4);
	}
	.body header,
	.body footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.body h2 {
		font-size: var(--text-lg);
	}
	@media (max-width: 47.99rem) {
		.filters {
			display: none;
		}
		.sheet-button {
			display: block;
		}
		.panel {
			padding-inline: var(--space-2) var(--space-5);
		}
		.panel-foot {
			justify-content: flex-start;
		}
		.clear {
			margin-inline-start: auto;
		}
		.head {
			grid-template-columns: minmax(0, 1fr);
		}
		/* A phone puts the topics on their own line under the name of the week. */
		.week-head {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.topics {
			grid-column: 1 / -1;
			grid-row: 2;
			white-space: normal;
		}
		dialog.sheet {
			width: 100%;
			max-width: none;
			max-height: 85dvh;
			margin: auto 0 0;
			border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
			padding-bottom: env(safe-area-inset-bottom);
		}
	}
	@media (min-width: 48rem) {
		dialog.sheet {
			display: none;
		}
	}
</style>
