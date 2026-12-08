<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { EXAMPLES } from '#lib/examples/examples.ts';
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

	const CHOICES: { id: Choice; title: MessageKey; body: MessageKey; count: () => string }[] = [
		{
			id: 'sandbox',
			title: 'nav.sandbox',
			body: 'start.choice_sandbox_body',
			count: () => plural(examples.length, 'start.count_examples_one', 'start.count_examples_many')
		},
		{
			id: 'soal',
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
	const topics = $derived(
		groupByTopic(data.questions).map(({ topic, items }) => ({
			topic,
			items,
			done: items.filter((q) => statusOf(progress.get(q.id)) === 'solved').length
		}))
	);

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

	const text = (value: { id: string; en?: string }) => value[locale] ?? value.id;
	const index = (i: number) => String(i + 1).padStart(2, '0');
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
	<header class="intro">
		<h1>{t('start.title')}</h1>
		<p>{t('start.subtitle')}</p>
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
					<span class="picture" aria-hidden="true">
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
					<span class="text">
						<span class="name">{t(item.title)}</span>
						<span class="body">{t(item.body)}</span>
						<span class="foot">
							<span class="count">{item.count()}</span>
							<svg class="chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
								<path d="m4 6 4 4 4-4" />
							</svg>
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
				<div class="topics">
					{#each topics as topic, g (topic.topic)}
						<details class="topic" open={g === 0}>
							<summary>
								<svg class="chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
									<path d="m6 3.5 4.5 4.5L6 12.5" />
								</svg>
								<h3>{t(`topic.${topic.topic}`)}</h3>
								<span
									class="done"
									class:complete={topic.done === topic.items.length}
									aria-label={t('start.topic_done_label', {
										done: topic.done,
										total: topic.items.length
									})}
								>
									{t('start.topic_done', { done: topic.done, total: topic.items.length })}
								</span>
								<svg class="bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
									<rect class="track" width="100" height="4" rx="2" />
									<rect
										class="fill"
										width={(100 * topic.done) / topic.items.length}
										height="4"
										rx="2"
									/>
								</svg>
							</summary>
							<ul>
								{#each topic.items as item, i (item.id)}
									{@const status = statusOf(progress.get(item.id))}
									<li class:solved={status === 'solved'}>
										<a href={resolve('/soal/[id]', { id: item.id })}>
											<span class="index">
												{#if status === 'solved'}
													<svg
														class="check"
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
					{/each}
				</div>
			</section>
		{:else}
			<section aria-labelledby="start-panduan">
				{@render head('start-panduan', 'start.panduan_heading', '/panduan', 'start.panduan_all')}
				<ul>
					{#each data.guides as item, i (item.id)}
						<li>
							<a href={resolve('/panduan/[id]', { id: item.id })}>
								<span class="index">{index(i)}</span>
								<span class="row-title">{text(item.cardTitle)}</span>
								<span class="row-body">{text(item.summary)}</span>
								<span class="tags">
									<span class="tag">
										{t('panduan.card_meta', {
											questions: item.questionCount,
											minutes: item.readingMinutes
										})}
									</span>
								</span>
								{@render arrow()}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		max-width: 64rem;
		margin: 0 auto;
		padding: clamp(var(--space-8), 6vw, var(--space-16)) var(--space-4) var(--space-16);
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	h1 {
		margin: 0;
		font: 700 var(--text-2xl) / var(--leading-tight) var(--font-display);
		letter-spacing: -0.02em;
	}
	.intro p {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-md);
	}

	/* ---- The three cards ---------------------------------------------------------------------- */
	.choices {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: clamp(var(--space-4), 4vw, var(--space-10));
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 1px solid var(--color-border-strong);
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
		border-color: var(--color-ink);
		box-shadow: var(--shadow-feedback);
		transform: translateY(-3px);
	}
	.card[aria-expanded='true'] {
		border-color: var(--color-accent);
		box-shadow: 0 0 0 1px var(--color-accent);
		transform: none;
	}
	/* While a card is open, the others step back a little. */
	.open .card[aria-expanded='false']:not(:hover) .picture {
		filter: grayscale(1);
		opacity: 0.7;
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

	.picture {
		display: grid;
		place-items: center;
		height: 7.5rem;
		overflow: hidden;
		border-bottom: 1px solid var(--color-border-strong);
		border-radius: calc(var(--radius-xl) - 1px) calc(var(--radius-xl) - 1px) 0 0;
		background-color: var(--color-neutral-tint);
		background-image: radial-gradient(var(--color-border-strong) 0.8px, transparent 1px);
		background-size: 14px 14px;
		background-position: center;
		transition:
			background-color var(--duration-base) var(--ease-standard),
			filter var(--duration-base) var(--ease-standard),
			opacity var(--duration-base) var(--ease-standard);
	}
	[aria-expanded='true'] .picture {
		border-bottom-color: var(--color-accent);
		background-color: var(--color-accent-tint);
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
	}
	.name {
		font: 600 var(--text-lg) var(--font-display);
		letter-spacing: -0.01em;
	}
	.body {
		color: var(--color-muted);
		font-size: var(--text-base);
		line-height: var(--leading-normal);
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-top: auto;
		padding-top: var(--space-3);
	}
	.count {
		color: var(--color-accent-ink);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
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
	[aria-expanded='true'] .chevron {
		stroke: var(--color-accent-ink);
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
		font: 600 var(--text-md) var(--font-display);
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
	.list li {
		border-bottom: 1px solid var(--color-ink);
		animation: rise 320ms var(--ease-standard) both;
	}
	.list li:nth-child(2) {
		animation-delay: 50ms;
	}
	.list li:nth-child(3) {
		animation-delay: 100ms;
	}
	.list li:nth-child(4) {
		animation-delay: 150ms;
	}
	.list li:nth-child(n + 5) {
		animation-delay: 200ms;
	}
	/* ---- Soal, grouped by topic ---- */
	.topics {
		border-top: 1px solid var(--color-ink);
	}
	.topic {
		border-bottom: 1px solid var(--color-ink);
	}
	.topic summary {
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr) auto 6rem;
		align-items: center;
		gap: var(--space-2) var(--space-5);
		min-height: var(--target-min);
		padding: var(--space-4) var(--space-3);
		cursor: pointer;
		list-style: none;
	}
	.topic summary::-webkit-details-marker {
		display: none;
	}
	.topic summary:hover {
		background: var(--color-surface);
	}
	.topic summary:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: -2px;
	}
	.chevron {
		fill: none;
		stroke: var(--color-muted);
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform var(--duration-fast) var(--ease-standard);
	}
	.topic[open] .chevron {
		transform: rotate(90deg);
	}
	.topic h3 {
		margin: 0;
		font: 600 var(--text-md) var(--font-display);
	}
	.done {
		color: var(--color-muted);
		font: var(--text-sm) var(--font-notation);
		white-space: nowrap;
	}
	.done.complete {
		color: var(--color-success-ink);
	}
	.bar {
		width: 100%;
		height: 4px;
	}
	.bar .track {
		fill: var(--color-border);
	}
	.bar .fill {
		fill: var(--color-success-ink);
		transition: width var(--duration-fast) var(--ease-standard);
	}
	.list .topic ul {
		border-top: 1px solid var(--color-border);
	}
	.list .topic li {
		border-bottom: 1px solid var(--color-border);
	}
	.list .topic li:last-child {
		border-bottom: 0;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	.list li a {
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
	.list li a:hover {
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
	.check {
		fill: none;
		stroke: var(--color-success-ink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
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
		.topic summary {
			grid-template-columns: 2rem minmax(0, 1fr) auto;
		}
		.bar {
			grid-column: 2 / -1;
		}
		.card[aria-expanded='true']::after {
			display: none;
		}
		.list li a {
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
		.list li a > .arrow {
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
