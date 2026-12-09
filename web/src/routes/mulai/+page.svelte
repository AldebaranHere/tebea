<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { EXAMPLES } from '#lib/examples/examples.ts';
	import GuideModules from '#lib/guides/GuideModules.svelte';
	import { groupByTopic } from '#lib/questions/list.ts';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import { openStore } from '#lib/storage/index.ts';
	import { loadProgress, statusOf } from '#lib/storage/progress.ts';
	import type { Progress } from '#lib/storage/progress.ts';

	// Where a student starts (wireframe of 2026-12-08): three cards, one for each part of Tebea, and
	// nothing else until one is chosen. Each card is a disclosure: it opens a ruled list of its items
	// under the cards. The choice is kept in the address (#soal, …), so a reload or a shared link opens
	// the same list. The page is prerendered with nothing open; the progress of the questions is read
	// once the page is in the browser.
	let { data } = $props();

	type Choice = 'sandbox' | 'soal' | 'panduan';
	const examples = [...EXAMPLES].sort((a, b) => a.order - b.order);
	const plural = (n: number, one: MessageKey, many: MessageKey) => t(n === 1 ? one : many, { n });

	const locale = $derived(getLocale());
	const pageTitle = $derived(`${t('start.title')} · ${t('app.name')}`);
	let choice = $state<Choice | null>(null);
	let list = $state<HTMLElement>();
	let progress = $state.raw<ReadonlyMap<string, Progress>>(new Map());
	const solved = $derived(data.questions.filter((q) => statusOf(progress.get(q.id)) === 'solved'));

	const CHOICES: {
		id: Choice;
		route: string;
		edge: MessageKey;
		title: MessageKey;
		body: MessageKey;
		count: () => string;
	}[] = [
		{
			id: 'sandbox',
			route: '/sandbox',
			edge: 'start.edge_sandbox',
			title: 'nav.sandbox',
			body: 'start.choice_sandbox_body',
			count: () => plural(examples.length, 'start.count_examples_one', 'start.count_examples_many')
		},
		{
			id: 'soal',
			route: '/soal',
			edge: 'start.edge_soal',
			title: 'nav.soal',
			body: 'start.choice_soal_body',
			count: () => {
				const total = plural(
					data.questions.length,
					'start.count_soal_one',
					'start.count_soal_many'
				);
				return solved.length > 0
					? `${total} · ${t('start.solved_count', { n: solved.length })}`
					: total;
			}
		},
		{
			id: 'panduan',
			route: '/panduan',
			edge: 'start.edge_panduan',
			title: 'nav.panduan',
			body: 'start.choice_panduan_body',
			count: () => plural(data.guides.length, 'start.count_guides_one', 'start.count_guides_many')
		}
	];
	const isChoice = (value: string): value is Choice => CHOICES.some((c) => c.id === value);

	// The questions grouped by the topic of the course (#lib/questions/list.ts), in the order of the
	// syllabus. A row names the pattern that the question trains; a pattern with no name shows its id.
	const PATTERNS: Record<string, MessageKey> = {
		'berakhiran-x': 'pattern.berakhiran-x',
		'hitung-mod-k': 'pattern.hitung-mod-k',
		menebak: 'pattern.menebak',
		'mengandung-x': 'pattern.mengandung-x',
		'syarat-setelah-x': 'pattern.syarat-setelah-x',
		'paritas-kemunculan': 'pattern.paritas-kemunculan',
		'mesin-produk': 'pattern.mesin-produk',
		'regex-ke-ndfsm': 'pattern.regex-ke-ndfsm',
		'beda-simetris': 'pattern.beda-simetris',
		'panjang-string': 'pattern.panjang-string',
		'awalan-akhiran': 'pattern.awalan-akhiran',
		'operasi-bahasa': 'pattern.operasi-bahasa',
		'ndfsm-ke-dfsm': 'pattern.ndfsm-ke-dfsm',
		'uji-ekuivalensi': 'pattern.uji-ekuivalensi',
		minimalisasi: 'pattern.minimalisasi',
		'eliminasi-state': 'pattern.eliminasi-state',
		komplemen: 'pattern.komplemen',
		irisan: 'pattern.irisan',
		konkatenasi: 'pattern.konkatenasi',
		pembalikan: 'pattern.pembalikan',
		'kleene-star': 'pattern.kleene-star'
	};
	const patternName = (pattern: string) => {
		const key = PATTERNS[pattern];
		return key ? t(key) : pattern;
	};
	// Each topic of the syllabus is a state on the path of the course: what it trains, how much of it
	// is done, and the question to open next (the first that is not solved yet, in the order of the list).
	const topics = $derived(
		groupByTopic(data.questions).map(({ topic, items }) => {
			const done = items.filter((q) => statusOf(progress.get(q.id)) === 'solved').length;
			return {
				topic,
				items,
				done,
				stage: done === items.length ? 'complete' : done > 0 ? 'started' : 'new',
				patterns: [...new Set(items.map((q) => q.pattern))].map(patternName).join(' · '),
				next: items.find((q) => statusOf(progress.get(q.id)) !== 'solved') ?? null
			};
		})
	);
	// The step to take now: the first topic of the course that is not done. Only it asks to be opened.
	const current = $derived(topics.findIndex((topic) => topic.stage !== 'complete'));

	onMount(() => {
		const hash = location.hash.slice(1);
		if (isChoice(hash)) choice = hash;
		void (async () => {
			try {
				const store = await openStore();
				if (store.persistent) progress = await loadProgress(store.store);
			} catch {
				// The questions are then shown without a status.
			}
		})();
	});

	async function choose(id: Choice) {
		choice = choice === id ? null : id;
		// The state that the router keeps in the entry is passed on, so that it is not lost.
		history.replaceState(history.state, '', choice ? `#${choice}` : location.pathname);
		if (!choice) return;
		await tick();
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		list?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
	}

	const index = (i: number) => String(i + 1).padStart(2, '0');
	// Not words to translate: the host in a card's address bar (as on the home page), and the name of
	// the start state in the header, in the notation of the course.
	const HOST = 'tebea';
	const START_STATE = 'q₀';
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={t('start.description')} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={t('start.description')} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={ogLocale(locale)} />
</svelte:head>

{#snippet arrow()}
	<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
		<path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" />
	</svg>
{/snippet}

{#snippet head(
	id: string,
	heading: MessageKey,
	route: '/sandbox' | '/soal' | '/panduan',
	action: MessageKey
)}
	<div class="list-head">
		<h2 {id}>{t(heading)}</h2>
		<a class="action" href={resolve(route)}>{t(action)}{@render arrow()}</a>
	</div>
{/snippet}

<div class="page">
	<header class="branch">
		<div class="origin">
			<svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true">
				<path class="wire" d="M0 20h16" />
				<path class="tip" d="M14 15.5 20 20l-6 4.5z" />
				<circle cx="36" cy="20" r="14" />
				<text x="36" y="20">{START_STATE}</text>
			</svg>
			<h1 class="sr-only">{t('start.question')}</h1>
		</div>
		<div class="wires" aria-hidden="true">
			{#each CHOICES as item (item.id)}
				<span class:on={choice === item.id}><em>{t(item.edge)}</em></span>
			{/each}
		</div>
	</header>

	<ul class="choices" class:open={choice !== null}>
		{#each CHOICES as item (item.id)}
			<li>
				<button
					type="button"
					class="card {item.id}"
					aria-expanded={choice === item.id}
					aria-controls="start-list"
					onclick={() => choose(item.id)}
				>
					<span class="window" aria-hidden="true">
						<span class="bar">
							<span class="dots"><i></i><i></i><i></i></span>
							<span class="url">{HOST}{item.route}</span>
						</span>
						<span class="picture">
							{#if item.id === 'sandbox'}
								<!-- A DFSM reads one symbol: a token runs along the transition, the state accepts. -->
								<svg viewBox="0 0 160 64">
									<path class="line" d="M14 32h18" />
									<path class="line" d="M68 32h36" />
									<path class="head" d="M100 28l6 4-6 4z" />
									<circle class="node" cx="50" cy="32" r="16" />
									<circle class="node goal" cx="124" cy="32" r="16" />
									<circle class="ring" cx="124" cy="32" r="11.5" />
									<circle class="token" cx="70" cy="32" r="4" />
									<text x="86" y="25">1</text>
								</svg>
							{:else if item.id === 'soal'}
								<!-- The feedback of a question: the wrong strings come in, one is flagged. -->
								<svg viewBox="0 0 160 64">
									<g class="pop p1">
										<rect class="chip" x="10" y="14" width="40" height="16" rx="4" />
										<text x="30" y="26">1010</text>
									</g>
									<g class="pop p2">
										<rect class="chip" x="56" y="14" width="46" height="16" rx="4" />
										<text x="79" y="26">01010</text>
									</g>
									<g class="pop p3 flag">
										<rect class="chip warn" x="108" y="14" width="42" height="16" rx="4" />
										<text x="129" y="26">11010</text>
									</g>
									<path class="bar draw d1" pathLength="1" d="M10 44h96" />
									<path class="bar draw d2" pathLength="1" d="M10 52h60" />
								</svg>
							{:else}
								<!-- A page of a guide is written, and its machine is drawn. -->
								<svg viewBox="0 0 160 64">
									<path class="bar strong draw d1" pathLength="1" d="M10 14h70" />
									<path class="bar draw d2" pathLength="1" d="M10 28h84" />
									<path class="bar draw d3" pathLength="1" d="M10 38h76" />
									<path class="bar draw d4" pathLength="1" d="M10 48h52" />
									<circle class="node" cx="116" cy="32" r="10" />
									<path class="line draw d3" pathLength="1" d="M126 32h10" />
									<circle class="node goal" cx="146" cy="32" r="10" />
								</svg>
							{/if}
						</span>
					</span>
					<span class="text">
						<span class="name">{t(item.title)}</span>
						<span class="body">{t(item.body)}</span>
						<span class="foot">
							<span class="count">{item.count()}</span>
							<span class="more" aria-hidden="true">
								<svg class="chevron" viewBox="0 0 16 16" width="16" height="16">
									<path d="m4 6 4 4 4-4" />
								</svg>
							</span>
						</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>

	<div class="list" id="start-list" bind:this={list}>
		{#if choice === null}
			<p class="hint">{t('start.hint')}</p>
		{:else if choice === 'sandbox'}
			<section aria-labelledby="start-sandbox">
				{@render head('start-sandbox', 'start.sandbox_heading', '/sandbox', 'start.sandbox_blank')}
				<ul>
					{#each examples as example, i (example.id)}
						<li>
							<a href="{resolve('/sandbox')}?example={example.id}">
								<span class="index">{index(i)}</span>
								<span class="row-title">{example.title[locale]}</span>
								<span class="row-body">{example.description[locale]}</span>
								<span class="tags"><span class="tag mono">{t(`kind.${example.kind}`)}</span></span>
								{@render arrow()}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{:else if choice === 'soal'}
			<section aria-labelledby="start-soal">
				{@render head('start-soal', 'start.soal_heading', '/soal', 'start.soal_all')}
				<!-- The course as a chain of states: a node per topic, the accepting ring when it is done. -->
				<ol class="path">
					{#each topics as topic, g (topic.topic)}
						{@const name = t(`topic.${topic.topic}`)}
						<li class="step {topic.stage}" class:current={g === current}>
							<span class="node" aria-hidden="true">
								<svg viewBox="0 0 40 40" width="40" height="40">
									<circle class="outer" cx="20" cy="20" r="18" />
									{#if topic.stage === 'complete'}
										<circle class="inner" cx="20" cy="20" r="13.5" />
										<path class="check" d="m14.5 20.5 3.5 3.5 7-8" />
									{:else}
										<text x="20" y="20">{index(g)}</text>
									{/if}
								</svg>
							</span>
							<details class="topic">
								<summary>
									<span class="topic-name">
										<h3>{name}</h3>
										<svg
											class="chevron"
											viewBox="0 0 16 16"
											width="16"
											height="16"
											aria-hidden="true"
										>
											<path d="m4 6 4 4 4-4" />
										</svg>
									</span>
									<span class="patterns">{topic.patterns}</span>
									<span class="meta">
										<span
											>{plural(
												topic.items.length,
												'start.count_soal_one',
												'start.count_soal_many'
											)}</span
										>
										{#if topic.done > 0}
											<span
												class="done"
												aria-label={t('start.topic_done_label', {
													done: topic.done,
													total: topic.items.length
												})}
											>
												<span class="meter" aria-hidden="true">
													<span style:--done={topic.done / topic.items.length}></span>
												</span>
												{t('start.topic_done', { done: topic.done, total: topic.items.length })}
											</span>
										{/if}
									</span>
								</summary>
								<ul>
									{#each topic.items as item, i (item.id)}
										{@const status = statusOf(progress.get(item.id))}
										<li class:solved={status === 'solved'}>
											<a href={resolve('/soal/[id]', { id: item.id })}>
												<span class="index">
													{#if status === 'solved'}
														<svg
															class="tick"
															viewBox="0 0 16 16"
															width="16"
															height="16"
															aria-hidden="true"
														>
															<path d="m3.5 8.5 3 3 6-7" />
														</svg>
													{:else}
														{index(i)}
													{/if}
												</span>
												<span class="row-title">{item.title[locale]}</span>
												<span class="row-body">
													{t('soal.week', { week: item.week })} · {patternName(item.pattern)}
												</span>
												<span class="tags">
													{#if status !== 'none'}
														<span class="tag status {status}">{t(`soal.status.${status}`)}</span>
													{/if}
													<span class="tag level">
														<span class="dots" aria-hidden="true">
															{#each [1, 2, 3] as level (level)}
																<span class:on={level <= item.difficulty}></span>
															{/each}
														</span>
														{t(`soal.difficulty.${item.difficulty}`)}
													</span>
												</span>
												{@render arrow()}
											</a>
										</li>
									{/each}
								</ul>
							</details>
							{#if topic.next}
								<a
									class="next"
									href={resolve('/soal/[id]', { id: topic.next.id })}
									aria-label={t(
										topic.stage === 'new'
											? 'start.topic_start_label'
											: 'start.topic_continue_label',
										{ topic: name }
									)}
								>
									<span class="next-text">
										{t(topic.stage === 'new' ? 'start.topic_start' : 'start.topic_continue')}
									</span>
									{@render arrow()}
								</a>
							{/if}
						</li>
					{/each}
				</ol>
			</section>
		{:else}
			<section aria-labelledby="start-panduan">
				{@render head('start-panduan', 'start.panduan_heading', '/panduan', 'start.panduan_all')}
				<GuideModules guides={data.guides} practice={data.questions} {progress} level={3} />
			</section>
		{/if}
	</div>
</div>

<style>
	.page {
		--choice-gap: clamp(var(--space-4), 4vw, var(--space-10));
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		max-width: var(--page-width);
		margin: 0 auto;
		padding: var(--space-10) var(--space-4) var(--space-16);
	}
	/* ---- The header: the page as a machine ----------------------------------------------------
	   A start arrow into q₀ asks the question; a wire leaves it and branches into each card, with
	   the label of its transition. The branch to the card that is open or pointed at turns blue. */
	.branch {
		margin-bottom: calc(-1 * var(--space-8));
	}
	.origin {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.origin h1 {
		margin: 0;
		font: 500 clamp(1.5rem, 1rem + 1vw, 2rem) / 1.1 var(--font-display);
		letter-spacing: -0.025em;
	}
	.origin svg {
		flex: none;
		overflow: visible;
	}
	.origin .wire {
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.origin .tip {
		fill: var(--color-neutral-ink);
		stroke: none;
	}
	.origin circle {
		fill: var(--color-surface);
		stroke: var(--color-accent);
		stroke-width: 1.5;
	}
	.origin text {
		fill: var(--color-accent-ink);
		font: var(--text-sm) var(--font-notation);
		text-anchor: middle;
		dominant-baseline: central;
	}
	.wires {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--choice-gap);
		height: 3.25rem;
	}
	/* The bus: from under the start state to the middle of the last card. */
	.wires::before {
		content: '';
		position: absolute;
		top: 1rem;
		left: 35.25px;
		right: calc((100% - 2 * var(--choice-gap)) / 6);
		height: 1.5px;
		background: var(--color-border-strong);
	}
	.wires::after {
		content: '';
		position: absolute;
		top: -6px;
		left: 35.25px;
		width: 1.5px;
		height: calc(1rem + 7.5px);
		background: var(--color-border-strong);
	}
	.wires span {
		position: relative;
	}
	.wires span::before {
		content: '';
		position: absolute;
		top: 1rem;
		bottom: 6px;
		left: calc(50% - 0.75px);
		width: 1.5px;
		background: var(--color-border-strong);
		transition: background var(--duration-base) var(--ease-standard);
	}
	.wires span::after {
		content: '';
		position: absolute;
		bottom: 2px;
		left: calc(50% - 4.5px);
		border: 4.5px solid transparent;
		border-top: 6px solid var(--color-border-strong);
		border-bottom: 0;
		transition: border-color var(--duration-base) var(--ease-standard);
	}
	.wires em {
		position: absolute;
		top: 1.5rem;
		left: calc(50% + var(--space-2));
		color: var(--color-muted);
		font: var(--text-xs) / 1 var(--font-notation);
		font-style: normal;
		transition: color var(--duration-base) var(--ease-standard);
	}
	.wires span.on::before,
	.page:has(.choices li:nth-child(1) .card:hover) .wires span:nth-child(1)::before,
	.page:has(.choices li:nth-child(2) .card:hover) .wires span:nth-child(2)::before,
	.page:has(.choices li:nth-child(3) .card:hover) .wires span:nth-child(3)::before {
		background: var(--color-accent);
	}
	.wires span.on::after,
	.page:has(.choices li:nth-child(1) .card:hover) .wires span:nth-child(1)::after,
	.page:has(.choices li:nth-child(2) .card:hover) .wires span:nth-child(2)::after,
	.page:has(.choices li:nth-child(3) .card:hover) .wires span:nth-child(3)::after {
		border-top-color: var(--color-accent);
	}
	.wires span.on em,
	.page:has(.choices li:nth-child(1) .card:hover) .wires span:nth-child(1) em,
	.page:has(.choices li:nth-child(2) .card:hover) .wires span:nth-child(2) em,
	.page:has(.choices li:nth-child(3) .card:hover) .wires span:nth-child(3) em {
		color: var(--color-accent-ink);
	}
	/* The wires only line up with the cards when the three stand side by side. */
	@media (max-width: 60rem) {
		.wires {
			display: none;
		}
		.branch {
			margin-bottom: 0;
		}
	}

	/* ---- The three cards ---------------------------------------------------------------------- */
	.choices {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: var(--choice-gap);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Each card is a window of the app, as on the home page: a hairline frame, a bar with the
	   address, and a picture of the part on a faint grid. */
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--duration-base) var(--ease-standard),
			box-shadow var(--duration-base) var(--ease-standard),
			transform var(--duration-base) var(--ease-standard);
	}
	.card:hover {
		border-color: var(--color-border-strong);
		box-shadow: var(--shadow-window);
		transform: translateY(-2px);
	}
	.card[aria-expanded='true'] {
		border-color: var(--color-accent);
		box-shadow:
			0 0 0 1px var(--color-accent),
			var(--shadow-window);
		transform: none;
	}
	/* While a card is open, the others step back a little. */
	.open .card[aria-expanded='false']:not(:hover) .picture {
		filter: grayscale(1);
		opacity: 0.6;
	}
	/* The caret that ties the open card to its list. */
	.card[aria-expanded='true']::after {
		content: '';
		position: absolute;
		bottom: calc(-0.5rem - 1px);
		left: 50%;
		width: 1rem;
		height: 1rem;
		border-right: 2px solid var(--color-accent);
		border-bottom: 2px solid var(--color-accent);
		background: var(--color-surface);
		transform: translateX(-50%) rotate(45deg);
	}

	.window {
		display: block;
		overflow: hidden;
		border-bottom: 1px solid var(--color-border);
		border-radius: calc(var(--radius-xl) - 1px) calc(var(--radius-xl) - 1px) 0 0;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		height: 2rem;
		padding: 0 var(--space-3);
		border-bottom: 1px solid var(--color-border);
	}
	.dots {
		display: flex;
		gap: var(--space-1);
	}
	.dots i {
		width: 0.4375rem;
		height: 0.4375rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 50%;
		opacity: 0.6;
	}
	.url {
		color: var(--color-muted);
		font: var(--text-xs) / 1 var(--font-notation);
	}
	.picture {
		display: grid;
		place-items: center;
		height: 7rem;
		background-color: var(--color-surface);
		background-image: radial-gradient(var(--color-border) 1px, transparent 1.2px);
		background-size: 16px 16px;
		background-position: center;
		transition:
			background-color var(--duration-base) var(--ease-standard),
			filter var(--duration-base) var(--ease-standard),
			opacity var(--duration-base) var(--ease-standard);
	}
	[aria-expanded='true'] .window {
		border-bottom-color: var(--color-accent);
	}
	[aria-expanded='true'] .picture {
		background-color: var(--color-accent-tint);
	}
	[aria-expanded='true'] .dots i {
		border-color: var(--color-accent);
		opacity: 1;
	}
	.picture svg {
		width: 11rem;
		height: 4.4rem;
		overflow: visible;
	}
	.picture .line {
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.picture .head {
		fill: var(--color-neutral-ink);
	}
	.picture .node {
		fill: var(--color-surface);
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
		transition: fill var(--duration-base) var(--ease-standard);
	}
	.picture .node.goal,
	.picture .ring {
		stroke: var(--color-accent);
	}
	.picture .ring {
		fill: none;
		stroke-width: 1.5;
	}
	.picture .token {
		fill: var(--color-accent);
		opacity: 0;
	}
	.picture text {
		fill: var(--color-neutral-ink);
		font: 10px var(--font-notation);
		text-anchor: middle;
	}
	.picture .chip {
		fill: var(--color-surface);
		stroke: var(--color-border-strong);
	}
	.picture .chip.warn {
		fill: var(--color-warning-tint);
		stroke: var(--color-warning);
	}
	.picture .bar {
		fill: none;
		stroke: var(--color-border-strong);
		stroke-width: 4;
		stroke-linecap: round;
	}
	.picture .bar.strong {
		stroke: var(--color-neutral-ink);
		stroke-width: 6;
	}
	.pop {
		transform-box: fill-box;
		transform-origin: center;
	}

	/* The pictures play when a card is pointed at, focused or open; at rest they show the last frame. */
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .token {
		animation: run 2.4s var(--ease-standard) infinite;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .goal {
		animation: accept 2.4s var(--ease-standard) infinite;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .pop {
		animation: pop 420ms var(--ease-standard) both;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .p2 {
		animation-delay: 120ms;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .p3 {
		animation:
			pop 420ms var(--ease-standard) 240ms both,
			flag 1.6s var(--ease-standard) 700ms infinite;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .draw {
		stroke-dasharray: 1;
		animation: draw 600ms var(--ease-standard) both;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .d2 {
		animation-delay: 120ms;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .d3 {
		animation-delay: 240ms;
	}
	.card:is(:hover, :focus-visible, [aria-expanded='true']) .d4 {
		animation-delay: 360ms;
	}
	@keyframes run {
		0% {
			opacity: 0;
			transform: translateX(0);
		}
		10% {
			opacity: 1;
		}
		45% {
			opacity: 1;
			transform: translateX(32px);
		}
		55%,
		100% {
			opacity: 0;
			transform: translateX(36px);
		}
	}
	@keyframes accept {
		0%,
		45% {
			fill: var(--color-surface);
		}
		55%,
		85% {
			fill: var(--color-accent-tint);
		}
		100% {
			fill: var(--color-surface);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.92);
		}
	}
	@keyframes flag {
		0%,
		100% {
			transform: none;
		}
		10% {
			transform: rotate(-4deg);
		}
		20% {
			transform: rotate(4deg);
		}
		30% {
			transform: none;
		}
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-1-5);
		padding: var(--space-5) var(--space-5) var(--space-4);
		text-align: center;
	}
	.name {
		font: 500 var(--text-xl) / 1.15 var(--font-display);
		letter-spacing: -0.02em;
	}
	.body {
		color: var(--color-muted);
		font-size: var(--text-base);
		line-height: var(--leading-relaxed);
		text-wrap: pretty;
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		margin-top: auto;
		padding-top: var(--space-4);
	}
	.count {
		color: var(--color-muted);
		font: var(--weight-strong) var(--text-xs) / 1.3 var(--font-notation);
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.card:hover .count,
	[aria-expanded='true'] .count {
		color: var(--color-accent-ink);
	}
	.more {
		display: grid;
		flex: none;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--color-border);
		border-radius: 50%;
		transition:
			background var(--duration-base) var(--ease-standard),
			border-color var(--duration-base) var(--ease-standard);
	}
	.card:hover .more {
		border-color: var(--color-border-strong);
	}
	[aria-expanded='true'] .more {
		border-color: var(--color-accent);
		background: var(--color-accent);
	}
	.chevron {
		flex: none;
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform var(--duration-base) var(--ease-standard);
	}
	[aria-expanded='true'] .more .chevron {
		stroke: var(--color-on-accent);
		transform: rotate(180deg);
	}

	/* ---- The list of the open card ------------------------------------------------------------ */
	.list {
		min-height: 3rem;
		scroll-margin-top: var(--space-16);
	}
	.hint {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
		text-align: center;
	}
	.list-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1) var(--space-4);
		padding-bottom: var(--space-2);
	}
	.list-head h2 {
		margin: 0;
		font: 500 var(--text-lg) var(--font-display);
	}
	.action {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--target-min);
		color: var(--color-accent-ink);
		font-size: var(--text-base);
		font-weight: var(--weight-strong);
		text-decoration: none;
	}
	.action:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.list ul {
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--color-ink);
		list-style: none;
	}
	.list ul > li {
		border-bottom: 1px solid var(--color-ink);
		animation: rise 320ms var(--ease-standard) both;
	}
	.list ul > li:nth-child(2) {
		animation-delay: 50ms;
	}
	.list ul > li:nth-child(3) {
		animation-delay: 100ms;
	}
	.list ul > li:nth-child(4) {
		animation-delay: 150ms;
	}
	.list ul > li:nth-child(n + 5) {
		animation-delay: 200ms;
	}
	/* ---- Soal: the course as a chain of states ---- */
	.path {
		--node: 2.5rem;
		margin: 0;
		padding: var(--space-2) 0 0;
		list-style: none;
	}
	.step {
		position: relative;
		display: grid;
		grid-template-columns: var(--node) minmax(0, 1fr) auto;
		column-gap: var(--space-4);
		align-items: start;
		padding-bottom: var(--space-2);
	}
	/* The transition from one topic to the next: a line from this node down to the next one. */
	.step:not(:last-child)::before {
		content: '';
		position: absolute;
		top: calc(var(--space-3) + var(--node));
		bottom: calc(-1 * var(--space-3));
		left: calc(var(--node) / 2 - 0.75px);
		width: 1.5px;
		background: var(--color-border-strong);
	}
	.step.complete:not(:last-child)::before {
		background: var(--color-success);
	}
	.node {
		position: relative;
		z-index: 1;
		display: block;
		width: var(--node);
		height: var(--node);
		margin-top: var(--space-3);
		border-radius: 50%;
		background: var(--color-ground);
	}
	.node svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.node .outer {
		fill: var(--color-surface);
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.node text {
		fill: var(--color-neutral-ink);
		font: var(--text-sm) var(--font-notation);
		text-anchor: middle;
		dominant-baseline: central;
	}
	.started .node .outer,
	.current .node .outer {
		fill: var(--color-accent-tint);
		stroke: var(--color-accent);
		stroke-width: 2;
	}
	.started .node text,
	.current .node text {
		fill: var(--color-accent-ink);
	}
	.complete .node .outer {
		fill: var(--color-success-tint);
		stroke: var(--color-success);
	}
	.complete .node .inner {
		fill: none;
		stroke: var(--color-success);
		stroke-width: 1.5;
	}
	.node .check {
		fill: none;
		stroke: var(--color-success-ink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.topic {
		min-width: 0;
		border-radius: var(--radius-lg);
	}
	.topic summary {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-height: var(--target-min);
		padding: var(--space-3) var(--space-3);
		border-radius: var(--radius-lg);
		cursor: pointer;
		list-style: none;
		transition: background var(--duration-fast) var(--ease-standard);
	}
	.topic summary::-webkit-details-marker {
		display: none;
	}
	.topic summary:hover {
		background: var(--color-surface);
	}
	.topic summary:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(-1 * var(--focus-ring-width));
	}
	.topic-name {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.topic h3 {
		margin: 0;
		font: var(--weight-strong) var(--text-md) / var(--leading-tight) var(--font-ui);
		letter-spacing: -0.01em;
	}
	.topic[open] .chevron {
		transform: rotate(180deg);
	}
	.patterns {
		overflow: hidden;
		color: var(--color-muted);
		font-size: var(--text-base);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.topic[open] .patterns {
		white-space: normal;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-success-ink);
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}
	.meter {
		width: 4rem;
		height: 0.25rem;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--color-border);
	}
	.meter span {
		display: block;
		height: 100%;
		background: var(--color-success);
		transform: scaleX(var(--done));
		transform-origin: 0 50%;
	}

	/* The way in: straight to the next question that is not solved. */
	.next {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--target-min);
		margin-top: var(--space-1-5);
		padding: 0 var(--space-4);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-ink);
		font-size: var(--text-base);
		font-weight: var(--weight-strong);
		text-decoration: none;
		white-space: nowrap;
		transition:
			border-color var(--duration-fast) var(--ease-standard),
			background var(--duration-fast) var(--ease-standard);
	}
	.next:hover {
		border-color: var(--color-ink);
	}
	.current .next {
		border-color: var(--color-accent);
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.current .next:hover {
		border-color: var(--color-accent-ink);
		background: var(--color-accent-ink);
	}
	.next:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}

	/* The questions of an open topic, under its name, on the rail. */
	.list .topic ul {
		margin: var(--space-1) 0 var(--space-3);
		border-top: 1px solid var(--color-border);
	}
	.list .topic li {
		border-bottom: 1px solid var(--color-border);
	}
	.list .topic li a {
		grid-template-columns: 2rem minmax(9rem, 15rem) minmax(0, 1fr) auto auto;
		min-height: 3.5rem;
		padding-inline: var(--space-3);
	}
	.tick {
		fill: none;
		stroke: var(--color-success-ink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	.list ul > li > a {
		display: grid;
		grid-template-columns: 2.5rem minmax(9rem, 15rem) minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-2) var(--space-5);
		min-height: 4.25rem;
		padding: var(--space-3) var(--space-3);
		color: var(--color-ink);
		text-decoration: none;
		transition:
			background var(--duration-fast) var(--ease-standard),
			box-shadow var(--duration-fast) var(--ease-standard);
	}
	.list ul > li > a:hover {
		background: var(--color-surface);
		box-shadow: inset 3px 0 0 var(--color-accent);
	}
	.index {
		display: inline-flex;
		align-items: center;
		color: var(--color-muted);
		font: var(--text-sm) var(--font-notation);
		transition: color var(--duration-fast) var(--ease-standard);
	}
	a:hover .index {
		color: var(--color-accent-ink);
	}
	.row-title {
		font-weight: var(--weight-strong);
	}
	.row-body {
		color: var(--color-muted);
		font-size: var(--text-base);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-1-5);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		padding: 2px var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-sm);
		white-space: nowrap;
	}
	.tag.mono {
		font-family: var(--font-notation);
	}
	.tag.status.solved {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.tag.status.attempted {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.dots {
		display: inline-flex;
		gap: 2px;
	}
	.dots span {
		width: 0.375rem;
		height: 0.375rem;
		border-radius: 50%;
		background: var(--color-border-strong);
		opacity: 0.45;
	}
	.dots span.on {
		background: var(--color-neutral-ink);
		opacity: 1;
	}
	.arrow {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform var(--duration-fast) var(--ease-standard);
	}
	a:hover .arrow {
		transform: translateX(3px);
	}

	@media (max-width: 48rem) {
		.path {
			--node: 2rem;
		}
		.step {
			column-gap: var(--space-2);
		}
		/* A phone keeps the way in as a round arrow; its name stays for screen readers. */
		.next {
			width: var(--target-min);
			justify-content: center;
			padding: 0;
		}
		.next-text {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.list .topic li a {
			grid-template-columns: 2rem minmax(0, 1fr) auto;
		}
		.card[aria-expanded='true']::after {
			display: none;
		}
		.list ul > li > a {
			grid-template-columns: 2rem minmax(0, 1fr) auto;
			grid-template-areas:
				'index title arrow'
				'. body arrow'
				'. tags arrow';
			row-gap: var(--space-1);
		}
		.index {
			grid-area: index;
		}
		.row-title {
			grid-area: title;
		}
		.row-body {
			grid-area: body;
		}
		.tags {
			grid-area: tags;
			justify-content: flex-start;
		}
		.list ul > li > a > .arrow {
			grid-area: arrow;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card,
		.card:hover {
			transform: none;
		}
		.card .picture *,
		.list li {
			animation: none !important;
		}
	}
</style>
