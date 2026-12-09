<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { hintButton } from './feedback-view.ts';
	import { readOpen, saveOpen } from './statement-fold.ts';
	import { chipsOf, paragraphsOf } from './statement.ts';
	import type { Status } from '#lib/storage/progress.ts';
	import type { QuestionPage } from './summaries.ts';

	// The left column of the page of a question (a bar above the canvas on a phone): where the question is in
	// the syllabus, its title, the statement and the chips. The statement is plain text, shown as paragraphs and
	// code, never as HTML. A laptop always shows all of it. A phone shows only the title and a button until the
	// student opens the statement, so that the canvas and the panel have the room; the choice is remembered.
	//
	// As a `strip` (the editor on a wide screen) it is pinned across the top of the canvas, where the student
	// works: the place, the title, the chips and the statement, with the hints under it. It folds to one line
	// (the title and the start of the statement) when the student wants more of the canvas.
	let {
		question,
		status = 'none',
		strip = false
	}: { question: QuestionPage; status?: Status; strip?: boolean } = $props();
	let folded = $state(false);

	const english = $derived(getLocale() === 'en');
	const title = $derived(english ? question.title.en : question.title.id);
	const statement = $derived(
		paragraphsOf(english && question.statement.en ? question.statement.en : question.statement.id)
	);
	const chips = $derived(chipsOf(question));
	const firstLine = $derived(statement[0]?.map((piece) => piece.text).join('') ?? '');
	const pattern = $derived(question.pattern.replaceAll('-', ' '));

	// The hints: one at a time, only when the student asks, and only while the page is open.
	const hints = $derived(
		(question.hints ?? []).map((hint) =>
			paragraphsOf(english && hint.en ? hint.en : hint.id).flat()
		)
	);
	let shown = $state(0);
	const next = $derived(hintButton(shown, hints.length));

	// Hidden in the prerendered page; the saved choice is read once the page is in the browser.
	let open = $state(false);
	onMount(() => {
		open = readOpen();
	});
	function toggle() {
		open = !open;
		saveOpen(open);
	}
</script>

{#snippet paragraph(pieces: { kind: 'text' | 'code'; text: string }[])}
	<p class="extra">
		{#each pieces as piece, i (i)}{#if piece.kind === 'code'}<code>{piece.text}</code
				>{:else}{piece.text}{/if}{/each}
	</p>
{/snippet}

{#snippet hintList()}
	{#if hints.length > 0}
		<section class="hints extra" aria-labelledby="hints-heading">
			<h2 id="hints-heading">{t('feedback.hints_heading')}</h2>
			<ol aria-live="polite">
				{#each hints.slice(0, shown) as pieces, i (i)}
					<li>
						{#each pieces as piece, j (j)}{#if piece.kind === 'code'}<code>{piece.text}</code
								>{:else}{piece.text}{/if}{/each}
					</li>
				{/each}
			</ol>
			{#if next}
				<button type="button" class="hint-button" onclick={() => (shown += 1)}>
					{t(next.key, next.params)}
				</button>
			{/if}
		</section>
	{/if}
{/snippet}

{#if strip}
	<section class="strip" class:folded aria-labelledby="question-title">
		<div class="strip-head">
			<p class="strip-meta">
				<a href={resolve('/soal')}>{t('nav.soal')}</a>
				<span aria-hidden="true">›</span>
				<span>{t('soal.week', { week: question.week })}</span>
				<span aria-hidden="true">·</span>
				<span>{t('soal.position', question.position)}</span>
				<span aria-hidden="true">·</span>
				{#if question.hasGuide}<a href={resolve('/panduan/[id]', { id: question.pattern })}
						>{t('soal.pattern', { pattern })}</a
					>{:else}<span>{t('soal.pattern', { pattern })}</span>{/if}
				{#if status !== 'none'}
					<span aria-hidden="true">·</span>
					<span class="status {status}">{t(`soal.status.${status}`)}</span>
				{/if}
			</p>
			<span class="strip-actions">
				{#if next && !folded}
					<button
						type="button"
						class="fold hint-small"
						aria-label={t(next.key, next.params)}
						onclick={() => (shown += 1)}
					>
						<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
							<path
								d="M6 1.5a3.2 3.2 0 0 0-1.9 5.8V8.5h3.8V7.3A3.2 3.2 0 0 0 6 1.5zM4.6 10.5h2.8"
							/>
						</svg>
						{t('soal.hint_short', next.params)}
					</button>
				{/if}
				<button
					type="button"
					class="fold"
					aria-expanded={!folded}
					onclick={() => (folded = !folded)}
				>
					{folded ? t('soal.show_statement') : t('soal.hide_statement')}
					<svg class="chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
						<path d="M3 4.5l3 3 3-3" />
					</svg>
				</button>
			</span>
		</div>
		<div class="strip-title">
			<h1 id="question-title">{title}</h1>
			{#if folded}
				<p class="one-line">{firstLine}</p>
			{:else}
				<ul class="chips">
					{#each chips as chip (chip.key)}
						<li>{t(chip.key as MessageKey, chip.params)}</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if !folded}
			<div class="strip-body">
				{#each statement as pieces, i (i)}{@render paragraph(pieces)}{/each}
				{#if question.type === 'write-regex'}
					<p class="note">{t('soal.regex_soon')}</p>
				{/if}
			</div>
			{#if shown > 0}
				<section class="hints strip-hints" aria-labelledby="hints-heading">
					<h2 id="hints-heading">{t('feedback.hints_heading')}</h2>
					<ol aria-live="polite">
						{#each hints.slice(0, shown) as pieces, i (i)}
							<li>
								{#each pieces as piece, j (j)}{#if piece.kind === 'code'}<code>{piece.text}</code
										>{:else}{piece.text}{/if}{/each}
							</li>
						{/each}
					</ol>
				</section>
			{/if}
		{/if}
	</section>
{:else}
	<aside class="statement" class:open aria-labelledby="question-title">
		<nav class="crumbs extra" aria-label={t('soal.crumbs')}>
			<a href={resolve('/soal')}>{t('nav.soal')}</a>
			<span aria-hidden="true">›</span>
			<span>{t('soal.week', { week: question.week })}</span>
		</nav>
		<p class="meta extra">
			{t('soal.position', question.position)} · {#if question.hasGuide}<a
					href={resolve('/panduan/[id]', { id: question.pattern })}
					>{t('soal.pattern', { pattern })}</a
				>{:else}{t('soal.pattern', {
					pattern
				})}{/if}{#if status !== 'none'}
				· <span class="status {status}">{t(`soal.status.${status}`)}</span>{/if}
		</p>
		<div class="top">
			<h1 id="question-title">{title}</h1>
			<button type="button" class="toggle" aria-expanded={open} onclick={toggle}>
				{open ? t('soal.hide_statement') : t('soal.show_statement')}
			</button>
		</div>

		{#each statement as pieces, i (i)}{@render paragraph(pieces)}{/each}
		<ul class="chips extra">
			{#each chips as chip (chip.key)}
				<li>{t(chip.key as MessageKey, chip.params)}</li>
			{/each}
		</ul>
		{#if question.type === 'write-regex'}
			<p class="note extra">{t('soal.regex_soon')}</p>
		{/if}
		{@render hintList()}
	</aside>
{/if}

<style>
	.statement {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		background: var(--color-surface);
		overflow-y: auto;
	}
	h1,
	p,
	ul {
		margin: 0;
	}
	h1 {
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.crumbs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.crumbs a,
	.meta a {
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min);
		color: var(--color-accent-ink);
	}
	.meta {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.status.solved {
		color: var(--color-success-ink);
		font-weight: var(--weight-strong);
	}
	code {
		padding: 0 var(--space-1);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		font-family: var(--font-mono);
		font-size: 0.95em;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: 0;
		list-style: none;
	}
	.chips li {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-pill);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-sm);
	}
	.note {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.hints {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.hints h2 {
		margin: 0;
		font-size: var(--text-base);
	}
	.hints ol {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.hints li {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
	}
	.hint-button {
		align-self: flex-start;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	.hint-button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.toggle {
		display: none;
		flex: none;
		align-items: center;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	.toggle:focus-visible,
	.crumbs a:focus-visible,
	.meta a:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	/* A phone: the statement is a bar above the canvas. Closed, it is one line (the title and a button), so
	   that the canvas and the panel have the room; open, it is at most half of the height and scrolls. */
	@media (max-width: 63.99rem) {
		.statement {
			flex: none;
			gap: var(--space-2);
			max-height: 50dvh;
			padding: var(--space-1) var(--space-4);
			border-bottom: 1px solid var(--color-border);
		}
		.statement:not(.open) .extra {
			display: none;
		}
		.top h1 {
			min-width: 0;
			overflow: hidden;
			font-size: var(--text-lg);
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.statement.open .top h1 {
			white-space: normal;
		}
		.toggle {
			display: inline-flex;
		}
	}
	/* ---- The strip across the top of the canvas (a wide screen) ---- */
	.strip {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-height: 40dvh;
		padding: var(--space-3) var(--space-5) var(--space-4);
		overflow-y: auto;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.strip.folded {
		gap: var(--space-1);
		padding-bottom: var(--space-3);
	}
	.strip-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.strip-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1-5);
		color: var(--color-muted);
		font-size: var(--text-xs);
	}
	.strip-meta a {
		color: var(--color-accent-ink);
	}
	.fold {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-1-5);
		min-height: 2rem;
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-muted);
		font: inherit;
		font-size: var(--text-xs);
		cursor: pointer;
	}
	.fold:hover {
		background: var(--color-neutral-tint);
		color: var(--color-ink);
	}
	.fold svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transform: rotate(180deg);
	}
	.hint-small svg {
		transform: none;
	}
	.folded .fold svg {
		transform: none;
	}
	.strip-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		min-width: 0;
	}
	.strip h1 {
		font-size: var(--text-lg);
	}
	.folded .strip-title {
		flex-wrap: nowrap;
	}
	.folded h1 {
		flex: none;
		font-size: var(--text-md);
	}
	.one-line {
		min-width: 0;
		overflow: hidden;
		color: var(--color-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.strip .chips li {
		padding: 2px var(--space-2);
		font-size: var(--text-xs);
	}
	.strip-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-1-5);
		max-width: 52rem;
		font-size: var(--text-md);
		line-height: var(--leading-normal);
	}
	.strip .hints {
		max-width: 52rem;
	}
	.strip .hints h2 {
		font-size: var(--text-sm);
	}
	.strip .hint-button {
		min-height: 2.25rem;
		font-size: var(--text-sm);
	}
	.strip-meta a:focus-visible,
	.fold:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	@media (pointer: coarse) {
		.fold,
		.strip .hint-button {
			min-height: var(--target-min);
		}
	}
	.strip-actions {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
	}
	.hint-small {
		border: 1px solid var(--color-border);
		color: var(--color-ink);
	}
	.strip-hints li {
		padding: var(--space-1-5) var(--space-3);
		font-size: var(--text-sm);
	}
</style>
