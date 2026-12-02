<script lang="ts">
	import EngineNotice from '#lib/components/EngineNotice.svelte';
	import type { EngineProblem } from '#lib/engine/problem.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { Message } from '../engine/types.ts';
	import type { TmDocument } from './tm-document.ts';
	import { formatTmSymbols, shownTmRows, tmOutcomeDetail, tmRefusalText } from './tm-run.ts';
	import type { TmReadingMode, TmRunStatus, TmRunView, TmText } from './tm-run.ts';
	import TmTapeStrip from './TmTapeStrip.svelte';

	let {
		doc,
		status,
		view,
		refusal,
		problem,
		said,
		text,
		reading,
		ontext,
		onreading,
		onstart,
		onplay,
		onpause,
		onstep,
		onback,
		onreset,
		onjump,
		onedit
	}: {
		doc: TmDocument;
		status: TmRunStatus;
		view: TmRunView | undefined;
		refusal: Message | undefined;
		problem: EngineProblem | undefined;
		said: TmText | undefined;
		text: string;
		reading: TmReadingMode;
		ontext: (value: string) => void;
		onreading: (mode: TmReadingMode) => void;
		onstart: (input: string, play: boolean) => void;
		onplay: () => void;
		onpause: () => void;
		onstep: () => void;
		onback: () => void;
		onreset: () => void;
		onjump: (index: number) => void;
		onedit: () => void;
	} = $props();

	const uid = $props.id();
	const inputId = `${uid}-input`;
	const hintId = `${uid}-hint`;
	const ready = $derived(status === 'ready' && view !== undefined);
	const rowWindow = $derived(view ? shownTmRows(view.rows) : { shown: [], hidden: 0 });

	const verdictTitleKey = $derived.by((): MessageKey | null => {
		const outcome = view?.verdict?.outcome;
		if (!outcome) return null;
		switch (outcome) {
			case 'accepted':
				return 'run.accepted';
			case 'rejected':
				return 'run.rejected';
			case 'crashed':
				return 'tm_sim.crashed';
			case 'stopped':
				return 'tm_sim.stopped';
		}
	});

	const verdictDetail = $derived(
		view?.verdict ? tmOutcomeDetail(view.verdict.message, doc) : undefined
	);

	const outputText = $derived(
		view?.verdict ? formatTmSymbols(view.verdict.output, doc.tapeAlphabet) : ''
	);

	const spoken = $derived.by(() => {
		if (!view) return '';
		const parts: string[] = [];
		if (said) parts.push(t(said.key, said.params));
		if (verdictTitleKey) parts.push(t(verdictTitleKey));
		if (verdictDetail) parts.push(t(verdictDetail.key, verdictDetail.params));
		return parts.join(' ');
	});

	function step() {
		if (ready) onstep();
		else onstart(text.trim(), false);
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (status === 'working') return;
		if (ready) {
			if (view!.playing) onpause();
			else onplay();
		} else {
			onstart(text.trim(), true);
		}
	}
</script>

<div class="run" aria-busy={status === 'working'}>
	<form onsubmit={submit}>
		<label for={inputId}>{t('run.input_label')}</label>
		<input
			id={inputId}
			type="text"
			value={text}
			oninput={(event) => {
				ontext(event.currentTarget.value);
				onedit();
			}}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			enterkeyhint="go"
			aria-describedby={hintId}
		/>
		<p id={hintId} class="hint">{t('run.input_hint')}</p>

		<div class="controls">
			<button
				type="button"
				class="icon"
				aria-label={t('run.to_start')}
				disabled={!ready || view?.atStart}
				onclick={onreset}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 5v14M19 5L9 12l10 7z" />
				</svg>
			</button>
			<button
				type="button"
				class="icon"
				aria-label={t('run.step_back')}
				disabled={!ready || view?.atStart}
				onclick={onback}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
					<path d="M16 5L7 12l9 7z" />
				</svg>
			</button>
			<button type="submit" class="go" disabled={status === 'working'}>
				{view?.playing ? t('run.pause') : t('run.go')}
			</button>
			<button
				type="button"
				class="icon"
				aria-label={t('run.step_forward')}
				disabled={status === 'working' || (ready && view?.atEnd)}
				onclick={step}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
					<path d="M8 5l9 7-9 7z" />
				</svg>
			</button>
		</div>
	</form>

	<fieldset class="reading-switch">
		<legend>{t('tm_sim.read_as')}</legend>
		<label class="radio">
			<input
				type="radio"
				name="tm-reading"
				value="recognizer"
				checked={reading === 'recognizer'}
				onchange={() => onreading('recognizer')}
			/>
			<span>{t('tm_sim.mode_recognizer')}</span>
		</label>
		<label class="radio">
			<input
				type="radio"
				name="tm-reading"
				value="function"
				checked={reading === 'function'}
				onchange={() => onreading('function')}
			/>
			<span>{t('tm_sim.mode_function')}</span>
		</label>
	</fieldset>

	{#if status === 'refused'}
		{@const refText = tmRefusalText(refusal, doc)}
		<p class="note">{t(refText.key, refText.params)}</p>
	{:else if status === 'failed' && problem}
		<EngineNotice {problem} onretry={() => onstart(text.trim(), true)} />
	{/if}

	{#if ready && view}
		{#each view.tapes as tape, i (i)}
			<TmTapeStrip
				{tape}
				stateName={view.stateName}
				number={view.tapes.length > 1 ? i + 1 : undefined}
			/>
		{/each}

		{#if view.verdict}
			<div class="verdict" data-verdict={view.verdict.outcome}>
				{#if reading === 'function' && (view.verdict.outcome === 'accepted' || view.verdict.outcome === 'rejected')}
					<p class="title">
						{outputText === ''
							? t('tm_sim.output_empty')
							: t('tm_sim.output', { output: outputText })}
					</p>
					{#if !view.verdict.clean}
						<p>{t('tm_sim.not_clean')}</p>
					{/if}
					{#if view.verdict.headUnconventional}
						<p>{t('tm_sim.head_unconventional')}</p>
					{/if}
				{:else}
					{#if verdictTitleKey}<p class="title">{t(verdictTitleKey)}</p>{/if}
					{#if verdictDetail}<p>{t(verdictDetail.key, verdictDetail.params)}</p>{/if}
				{/if}
			</div>
		{/if}

		<div class="computation">
			<div class="heading">
				<h3>{t('run.computation')}</h3>
				<p class="muted">
					{t('run.step_of', { position: view.stepsTaken, total: view.totalSteps })}
				</p>
			</div>
			<ol class="rows">
				{#if rowWindow.hidden > 0}
					<li class="muted">{t('run.earlier', { count: rowWindow.hidden })}</li>
				{/if}
				{#each rowWindow.shown as row (row.index)}
					<li>
						<button
							type="button"
							class="row"
							class:current={row.index === view.index}
							onclick={() => onjump(row.index)}
						>
							<span class="n">{row.index}</span>
							<span class="config" translate="no">
								({row.stateName}{#each row.parts as part, i (i)}, {part.left.join('')}<u
										class="head-char">{part.headGlyph}</u
									><span class="sr-only">{t('tm_sim.head_here')}</span>{part.right.join('')}{/each})
							</span>
							{#if row.label}<span class="label" translate="no">{row.label}</span>{/if}
						</button>
					</li>
				{/each}
			</ol>
		</div>

		<div class="sr-only" aria-live="polite" aria-atomic="true">
			{#key view.index}{spoken}{/key}
		</div>
	{/if}
</div>

<style>
	.run {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	label {
		font-weight: var(--weight-strong);
	}
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: var(--text-base);
	}
	input[type='text'] {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-md);
	}
	.hint,
	.muted {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.controls {
		display: grid;
		grid-template-columns: auto auto 1fr auto;
		gap: var(--space-2);
	}
	button {
		min-height: var(--target-min);
		border-radius: var(--radius-lg);
		font: inherit;
		cursor: pointer;
	}
	button:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.icon {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		padding: 0;
		border: 1px solid var(--color-border-strong);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.icon svg {
		fill: currentColor;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.go {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}
	.reading-switch {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	.reading-switch legend {
		padding: 0 var(--space-1);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		color: var(--color-muted);
	}
	.radio {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--target-min);
		font-size: var(--text-sm);
		font-weight: normal;
		cursor: pointer;
	}
	.radio input {
		width: 1.125rem;
		height: 1.125rem;
	}
	.note {
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.verdict {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
	}
	.verdict[data-verdict='accepted'] {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.verdict .title {
		font-weight: var(--weight-strong);
	}
	.verdict p:not(.title) {
		font-size: var(--text-sm);
	}
	.computation {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
	.rows li.muted {
		padding: var(--space-1) var(--space-2);
	}
	.row {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		width: 100%;
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-muted);
		font: inherit;
		text-align: left;
		overflow-wrap: anywhere;
	}
	.row:hover {
		background: var(--color-neutral-tint);
	}
	.row.current {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.row .n {
		min-width: 1.5rem;
		font-weight: var(--weight-strong);
	}
	.row .config {
		color: var(--color-ink);
	}
	.row.current .config {
		color: var(--color-accent-ink);
	}
	.head-char {
		font-weight: var(--weight-strong);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
</style>
