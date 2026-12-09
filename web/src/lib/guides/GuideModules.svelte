<script lang="ts">
	// The guides as the modules of a course, one per topic, as on a learning platform: each module
	// has its totals, its progress and one way in; each lesson its reading time and its practice. A
	// guide's practice is the questions that train its pattern; what is solved of them is its progress.
	// Used by /panduan (the course) and /mulai (the list under the Panduan card).
	import { resolve } from '$app/paths';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { statusOf } from '#lib/storage/progress.ts';
	import type { Progress } from '#lib/storage/progress.ts';
	import { TOPICS } from './list.ts';
	import type { GuideListItem } from './list.ts';
	import type { GuideTopic } from './types.ts';

	let {
		guides,
		practice,
		progress,
		only = null,
		level = 2
	}: {
		guides: readonly GuideListItem[];
		/** The questions, by the pattern that each trains. */
		practice: readonly { id: string; pattern: string }[];
		progress: ReadonlyMap<string, Progress>;
		/** Show this module alone; its number stays the one it has in the course. */
		only?: GuideTopic | null;
		/** The level of a module's heading; a lesson's is one deeper. */
		level?: 2 | 3;
	} = $props();

	const locale = $derived(getLocale());
	const text = (value: { id: string; en?: string }) => value[locale] ?? value.id;
	const plural = (n: number, one: MessageKey, many: MessageKey) => t(n === 1 ? one : many, { n });

	const modules = $derived(
		TOPICS.map((topic) => {
			const lessons = guides
				.filter((guide) => guide.topic === topic)
				.map((guide) => {
					const own = practice.filter((q) => q.pattern === guide.id);
					const done = own.filter((q) => statusOf(progress.get(q.id)) === 'solved').length;
					return { guide, total: own.length, done };
				});
			const started = lessons.some((l) => l.done > 0);
			// The way in: the first guide whose practice is not finished (a guide without practice
			// counts as not finished until a later one is started).
			const next =
				lessons.find((l, i) =>
					l.total > 0 ? l.done < l.total : !lessons.slice(i + 1).some((m) => m.done > 0)
				) ?? lessons[0];
			return {
				topic,
				lessons,
				started,
				next,
				minutes: lessons.reduce((sum, l) => sum + l.guide.readingMinutes, 0),
				total: lessons.reduce((sum, l) => sum + l.total, 0),
				done: lessons.reduce((sum, l) => sum + l.done, 0)
			};
		}).filter((module) => module.lessons.length > 0)
	);
	// Only one module asks to be opened: the first that is not finished.
	const current = $derived(
		modules.findIndex((module) => module.total === 0 || module.done < module.total)
	);
</script>

{#snippet arrow()}
	<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
		<path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" />
	</svg>
{/snippet}

<div class="modules">
	{#each modules as module, m (module.topic)}
		{#if only === null || only === module.topic}
			{@const name = t(`panduan.topic.${module.topic}`)}
			<section class="module" class:current={m === current} aria-labelledby="module-{module.topic}">
				<header class="head">
					<p class="num">{t('start.module', { n: m + 1 })}</p>
					<svelte:element this={`h${level}`} class="title" id="module-{module.topic}">
						{name}
					</svelte:element>
					<p class="meta">
						{plural(module.lessons.length, 'start.count_guides_one', 'start.count_guides_many')}
						· {t('start.minutes', { n: module.minutes })}
					</p>
					{#if module.done > 0}
						<span
							class="done"
							aria-label={t('start.topic_done_label', { done: module.done, total: module.total })}
						>
							<span class="meter" aria-hidden="true">
								<span style:--done={module.done / module.total}></span>
							</span>
							{t('start.topic_done', { done: module.done, total: module.total })}
						</span>
					{/if}
					{#if module.next}
						<a
							class="next"
							href={resolve('/panduan/[id]', { id: module.next.guide.id })}
							aria-label={t(
								module.started ? 'start.topic_continue_label' : 'start.topic_start_label',
								{ topic: name }
							)}
						>
							<span class="next-text">
								{t(module.started ? 'start.topic_continue' : 'start.topic_start')}
							</span>
							{@render arrow()}
						</a>
					{/if}
				</header>
				<ol class="lessons">
					{#each module.lessons as lesson, i (lesson.guide.id)}
						{@const complete = lesson.total > 0 && lesson.done === lesson.total}
						<li class:complete>
							<article>
								<a href={resolve('/panduan/[id]', { id: lesson.guide.id })}>
									<span class="glyph" aria-hidden="true">
										<svg viewBox="0 0 20 20" width="20" height="20">
											{#if complete}
												<path d="m5.5 10.5 3 3 6-7" />
											{:else}
												<path d="M5.5 2.75h6l3 3v11.5h-9z" />
												<path d="M8 9.5h4.5M8 12.5h4.5" />
											{/if}
										</svg>
									</span>
									<span class="lesson-text">
										<svelte:element this={`h${level + 1}`} class="lesson-title">
											<span class="index">{m + 1}.{i + 1}</span>
											{text(lesson.guide.cardTitle)}
										</svelte:element>
										<span class="lesson-body">{text(lesson.guide.summary)}</span>
									</span>
									<span class="lesson-meta">
										<span class="time">
											<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
												<circle cx="8" cy="8" r="6" />
												<path d="M8 5v3.25l2 1.25" />
											</svg>
											{t('start.minutes', { n: lesson.guide.readingMinutes })}
										</span>
										{#if lesson.total === 0}
											<span class="chip">{t('start.theory')}</span>
										{:else if lesson.done > 0}
											<span
												class="chip practice"
												class:complete
												aria-label={t('start.topic_done_label', {
													done: lesson.done,
													total: lesson.total
												})}
											>
												{t('start.topic_done', { done: lesson.done, total: lesson.total })}
											</span>
										{:else}
											<span class="chip practice">
												{plural(lesson.total, 'start.count_soal_one', 'start.count_soal_many')}
											</span>
										{/if}
									</span>
									{@render arrow()}
								</a>
							</article>
						</li>
					{/each}
				</ol>
			</section>
		{/if}
	{/each}
</div>

<style>
	.modules {
		display: grid;
		gap: var(--space-5);
	}
	.module {
		overflow: hidden;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		background: var(--color-surface);
		animation: rise 320ms var(--ease-standard) both;
	}
	.module:nth-child(2) {
		animation-delay: 60ms;
	}
	.module:nth-child(n + 3) {
		animation-delay: 120ms;
	}
	.module.current {
		border-color: var(--color-border-strong);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	/* ---- The head of a module: number, name, totals, progress, the way in ---- */
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		padding: var(--space-5) var(--space-5) var(--space-4);
		border-bottom: 1px solid var(--color-border);
	}
	.num {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--color-accent);
		font: var(--weight-strong) var(--text-xs) / 1 var(--font-notation);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.title {
		margin: 0;
		font: 500 var(--text-xl) / 1.15 var(--font-display);
		letter-spacing: -0.02em;
	}
	.meta {
		grid-column: 1;
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.done {
		grid-column: 2;
		grid-row: 2 / span 2;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-success-ink);
		font-size: var(--text-sm);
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
	.next {
		grid-column: 3;
		grid-row: 2 / span 2;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--target-min);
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

	/* ---- The lessons of a module ---- */
	.lessons {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lessons li + li {
		border-top: 1px solid var(--color-border);
	}
	.lessons a {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-4);
		min-height: 4rem;
		padding: var(--space-3) var(--space-5);
		color: var(--color-ink);
		text-decoration: none;
		transition: background var(--duration-fast) var(--ease-standard);
	}
	.lessons a:hover {
		background: var(--color-ground);
	}
	.lessons a:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(-1 * var(--focus-ring-width));
	}
	.glyph {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: var(--radius-md);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		transition:
			background var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);
	}
	.lessons a:hover .glyph {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.complete .glyph {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.glyph path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.lesson-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.lesson-title {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
		font: var(--weight-strong) var(--text-md) / var(--leading-tight) var(--font-body);
	}
	.index {
		color: var(--color-muted);
		font: var(--text-xs) var(--font-notation);
		transition: color var(--duration-fast) var(--ease-standard);
	}
	a:hover .index {
		color: var(--color-accent-ink);
	}
	.lesson-body {
		overflow: hidden;
		color: var(--color-muted);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.lesson-meta {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-3);
		color: var(--color-muted);
		font-size: var(--text-sm);
		white-space: nowrap;
	}
	.time {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-variant-numeric: tabular-nums;
	}
	.time svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
	}
	.time path {
		fill: none;
		stroke: currentColor;
	}
	.chip {
		min-width: 4.5rem;
		padding: 2px var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		color: var(--color-neutral-ink);
		font-size: var(--text-xs);
		text-align: center;
	}
	.chip.practice {
		border-color: transparent;
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.chip.practice.complete {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.arrow {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform var(--duration-fast) var(--ease-standard);
	}
	.arrow path {
		fill: none;
		stroke: currentColor;
	}
	a:hover .arrow {
		transform: translateX(3px);
	}

	@media (max-width: 48rem) {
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
		.lessons a {
			grid-template-columns: 2.25rem minmax(0, 1fr) auto;
			grid-template-areas:
				'glyph text arrow'
				'. meta arrow';
			row-gap: var(--space-2);
			padding-inline: var(--space-4);
		}
		.glyph {
			grid-area: glyph;
		}
		.lesson-text {
			grid-area: text;
		}
		.lesson-body {
			white-space: normal;
		}
		.lesson-meta {
			grid-area: meta;
			justify-content: flex-start;
		}
		.lessons a > .arrow {
			grid-area: arrow;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.module {
			animation: none;
		}
	}
</style>
