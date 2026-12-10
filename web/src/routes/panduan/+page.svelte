<script lang="ts">
	import { onMount } from 'svelte';
	import GuideModules from '#lib/guides/GuideModules.svelte';
	import { TOPICS, applyTopicFilter, parseTopicFilter, topicToSearch } from '#lib/guides/list.ts';
	import type { GuideTopic } from '#lib/guides/types.ts';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import { openStore } from '#lib/storage/index.ts';
	import { loadProgress } from '#lib/storage/progress.ts';
	import type { Progress } from '#lib/storage/progress.ts';

	let { data } = $props();

	function initialTopic(): GuideTopic | null {
		if (typeof location === 'undefined') return null;
		const checked = document.querySelector<HTMLInputElement>('input[name="panduan-topic"]:checked');
		if (checked && checked.value !== '') {
			return parseTopicFilter(`?topik=${checked.value}`);
		}
		return parseTopicFilter(location.search);
	}

	let topic = $state<GuideTopic | null>(initialTopic());
	// A topic is a choice only when it has a guide; with one topic or none, the filter would choose
	// nothing, so it is not shown and a topic in the address is not applied.
	const topics = $derived(TOPICS.filter((option) => data.guides.some((g) => g.topic === option)));
	const shown = $derived(applyTopicFilter(data.guides, topics.length > 1 ? topic : null));
	const pageTitle = $derived(`${t('nav.panduan')} · ${t('app.name')}`);
	const localeTag = $derived(ogLocale(getLocale()));
	// The progress of the questions is read once the page is in the browser; it is prerendered without.
	let progress = $state.raw<ReadonlyMap<string, Progress>>(new Map());
	// The course at a glance, as a learning platform opens a course.
	const hours = $derived(
		(data.guides.reduce((sum, g) => sum + g.readingMinutes, 0) / 60).toLocaleString(getLocale(), {
			maximumFractionDigits: 1
		})
	);
	const practiceCount = $derived(data.guides.reduce((sum, g) => sum + g.questionCount, 0));
	const countIn = (option: GuideTopic) => data.guides.filter((g) => g.topic === option).length;

	onMount(() => {
		const next = initialTopic();
		topic = next;
		const search = topicToSearch(next);
		if (location.search !== search) {
			history.replaceState(history.state, '', location.pathname + search);
		}
		void (async () => {
			try {
				const store = await openStore();
				if (store.persistent) progress = await loadProgress(store.store);
			} catch {
				// The guides are then shown without progress.
			}
		})();
	});

	function selectTopic(next: GuideTopic | null) {
		topic = next;
		history.replaceState(history.state, '', location.pathname + topicToSearch(next));
	}
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={t('panduan.description')} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={t('panduan.description')} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={localeTag} />
</svelte:head>

<div class="page">
	<header class="head">
		<h1 class="page-title">{t('nav.panduan')}</h1>
		<p class="page-lead">{t('panduan.intro')}</p>
		{#if data.guides.length > 0}
			<dl class="stats">
				<div>
					<dt>{t('panduan.stat_guides')}</dt>
					<dd>{data.guides.length}</dd>
				</div>
				<div>
					<dt>{t('panduan.stat_modules')}</dt>
					<dd>{topics.length}</dd>
				</div>
				<div>
					<dt>{t('panduan.stat_hours')}</dt>
					<dd>{hours}</dd>
				</div>
				<div>
					<dt>{t('panduan.stat_practice')}</dt>
					<dd>{practiceCount}</dd>
				</div>
			</dl>
		{/if}
	</header>

	{#if data.guides.length === 0}
		<p class="empty">{t('panduan.empty')}</p>
	{:else}
		<div class="layout" class:single={topics.length < 2}>
			{#if topics.length > 1}
				<!-- The modules of the course: a menu at the side on a wide screen, chips on a phone. -->
				<fieldset class="filters">
					<legend class="sr-only">{t('panduan.filter.label')}</legend>
					<div class="options">
						<label class="option">
							<input
								type="radio"
								name="panduan-topic"
								value=""
								checked={topic === null}
								onchange={() => selectTopic(null)}
							/>
							<span>
								{t('panduan.filter.all')}
								<span class="n" aria-hidden="true">{data.guides.length}</span>
							</span>
						</label>
						{#each topics as option (option)}
							<label class="option">
								<input
									type="radio"
									name="panduan-topic"
									value={option}
									checked={topic === option}
									onchange={() => selectTopic(option)}
								/>
								<span>
									{t(`panduan.topic.${option}`)}
									<span class="n" aria-hidden="true">{countIn(option)}</span>
								</span>
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}

			<div class="main">
				<p class="count" role="status">{t('panduan.count', { count: shown.length })}</p>
				{#if shown.length === 0}
					<div class="empty">
						<p>{t('panduan.no_match')}</p>
						<button type="button" onclick={() => selectTopic(null)}>{t('panduan.clear')}</button>
					</div>
				{:else}
					<GuideModules
						guides={data.guides}
						practice={data.practice}
						{progress}
						only={topics.length > 1 ? topic : null}
					/>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: var(--page-width);
		margin: 0 auto;
		padding: var(--space-10) var(--space-4) var(--space-16);
	}
	.head {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}
	p {
		margin: 0;
	}
	/* The course at a glance: four figures on a hairline, as on the home page. */
	.stats {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, max-content));
		gap: var(--space-2) clamp(var(--space-6), 5vw, var(--space-14));
		margin: var(--space-4) 0 0;
		padding-top: var(--space-5);
		border-top: 1px solid var(--color-border);
	}
	.stats div {
		display: flex;
		flex-direction: column-reverse;
		gap: var(--space-1);
	}
	.stats dt {
		color: var(--color-muted);
		font: var(--weight-strong) var(--text-xs) / 1.3 var(--font-notation);
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.stats dd {
		margin: 0;
		font: 500 var(--text-2xl) / 1 var(--font-display);
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}

	.layout {
		display: grid;
		grid-template-columns: 13rem minmax(0, 1fr);
		align-items: start;
		gap: var(--space-10);
		margin-top: var(--space-4);
	}
	.layout.single {
		grid-template-columns: minmax(0, 1fr);
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}

	/* ---- The modules as a menu ---- */
	.filters {
		position: sticky;
		top: calc(var(--header-height) + var(--space-6));
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.options {
		display: flex;
		flex-direction: column;
		border-left: 1px solid var(--color-border);
	}
	.option {
		position: relative;
		display: flex;
	}
	.option input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.option > span {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--target-min);
		padding: 0 var(--space-3) 0 var(--space-4);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		color: var(--color-muted);
		font-size: var(--text-base);
		transition:
			background var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);
	}
	.option:hover > span {
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.option input:checked + span {
		background: var(--color-surface);
		box-shadow: inset 2px 0 0 var(--color-accent);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.option input:focus-visible + span {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(-1 * var(--focus-ring-width));
	}
	.n {
		color: var(--color-muted);
		font: var(--text-xs) var(--font-notation);
		font-weight: var(--weight-regular);
	}
	.count {
		color: var(--color-muted);
		font: var(--text-xs) / 1 var(--font-notation);
		letter-spacing: 0.04em;
	}

	@media (max-width: 64rem) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-4);
		}
		.filters {
			position: static;
		}
		.options {
			border-left: 0;
			flex-direction: row;
			flex-wrap: wrap;
			gap: var(--space-2);
		}
		.option > span {
			padding: 0 var(--space-4);
			border: 1px solid var(--color-border);
			border-radius: var(--radius-pill);
			background: var(--color-surface);
			box-shadow: none;
		}
		.option input:checked + span {
			border-color: var(--color-accent);
			background: var(--color-accent-tint);
			box-shadow: none;
		}
	}
	@media (max-width: 40rem) {
		.stats {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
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
</style>
