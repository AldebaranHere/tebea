<script lang="ts">
	import EngineNotice from '#lib/components/EngineNotice.svelte';
	import type { EngineProblem } from '#lib/engine/problem.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { TmDocument } from './tm-document.ts';
	import { formatTmSymbols, tmRefusalText } from './tm-run.ts';
	import type { TmTestOutcome, TmText } from './tm-run.ts';
	import type { TestStatus } from './tester.ts';

	let {
		doc,
		rows,
		status,
		problem,
		onadd,
		onremove,
		onrun,
		onretry
	}: {
		doc: TmDocument;
		rows: { text: string; outcome: TmTestOutcome | undefined }[];
		status: TestStatus;
		problem: EngineProblem | undefined;
		onadd: (text: string) => TmText | null;
		onremove: (text: string) => void;
		onrun: (text: string) => void;
		onretry: () => void;
	} = $props();

	const hintId = $props.id();
	let draft = $state('');
	let note = $state<TmText | null>(null);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const refusal = onadd(draft);
		note = refusal;
		if (!refusal) draft = '';
	}

	const shown = (text: string) => (text === '' ? 'ε' : text);
	const spoken = (text: string) => (text === '' ? t('test.epsilon') : text);

	function badge(outcome: TmTestOutcome | undefined): { key: MessageKey; kind: string } {
		if (!outcome) return { key: 'test.pending', kind: 'pending' };
		if (outcome.result === 'accepted') return { key: 'run.accepted', kind: 'accepted' };
		if (outcome.result === 'rejected') return { key: 'run.rejected', kind: 'rejected' };
		if (outcome.result === 'crashed') return { key: 'tm_sim.crashed', kind: 'crashed' };
		if (outcome.result === 'stopped') return { key: 'tm_sim.stopped', kind: 'refused' };
		return { key: 'test.refused', kind: 'refused' };
	}

	function outputOf(outcome: TmTestOutcome | undefined): string {
		if (!outcome || outcome.result === 'refused') return '—';
		const formatted = formatTmSymbols(outcome.output, doc.tapeAlphabet);
		return formatted === '' ? 'ε' : formatted;
	}

	function why(outcome: TmTestOutcome | undefined): TmText | undefined {
		if (outcome?.result === 'refused') return tmRefusalText(outcome.error, doc);
		if (outcome?.result === 'stopped') {
			if (outcome.shared) {
				return { key: 'tm_sim.max_total_steps', params: { limit: 5_000, total: 100_000 } };
			}
			return outcome.reason === 'max_cells'
				? { key: 'tm.sim.max_cells', params: { limit: 10_000 } }
				: { key: 'tm.sim.max_steps', params: { limit: 5_000 } };
		}
		return undefined;
	}
</script>

<div class="tests" aria-busy={status === 'checking'}>
	{#if status === 'failed' && problem}
		<EngineNotice {problem} {onretry} />
	{/if}

	<h3>{t('test.title')}</h3>
	<div class="head" aria-hidden="true">
		<span>{t('tm_sim.column_string')}</span>
		<span>{t('tm_sim.column_result')}</span>
		<span>{t('tm_sim.column_output')}</span>
	</div>
	{#if rows.length === 0}
		<p class="muted">{t('test.empty')}</p>
	{:else}
		<ul class="rows">
			{#each rows as row (row.text)}
				{@const mark = badge(status === 'failed' ? undefined : row.outcome)}
				{@const reason = status === 'failed' ? undefined : why(row.outcome)}
				<li>
					<span class="string-cell">
						<button
							type="button"
							class="run-row"
							aria-label={t('tm_sim.run_row', { input: spoken(row.text) })}
							onclick={() => onrun(row.text)}
						>
							<span translate="no">{shown(row.text)}</span>
						</button>
						<button
							type="button"
							class="remove"
							aria-label={t('test.remove', { string: spoken(row.text) })}
							onclick={() => onremove(row.text)}
						>
							<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
					</span>
					<span class="badge" data-outcome={mark.kind}>{t(mark.key)}</span>
					<span class="out" translate="no"
						>{outputOf(status === 'failed' ? undefined : row.outcome)}</span
					>
					{#if reason}<p class="why">{t(reason.key, reason.params)}</p>{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<form onsubmit={submit}>
		<div class="field">
			<input
				type="text"
				bind:value={draft}
				oninput={() => (note = null)}
				placeholder={t('test.add_label')}
				aria-label={t('test.add_label')}
				aria-describedby={hintId}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				enterkeyhint="done"
			/>
			<button type="submit" class="add">{t('test.add_button')}</button>
		</div>
		<p id={hintId} class="muted">{t('test.hint')}</p>
		{#if note}<p class="note" aria-live="polite">{t(note.key, note.params)}</p>{/if}
	</form>
</div>

<style>
	.tests {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	h3 {
		margin: 0;
		font-size: var(--text-base);
	}
	.head,
	.rows li {
		display: grid;
		grid-template-columns: 1fr auto minmax(3rem, auto);
		align-items: center;
		column-gap: var(--space-2);
	}
	.head {
		padding: 0 var(--space-2);
		color: var(--color-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.head span:last-child {
		text-align: right;
	}
	.rows {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
	}
	.rows li {
		padding: 0 var(--space-2);
		border-top: 1px solid var(--color-border);
	}
	.rows li:first-child {
		border-top: 0;
	}
	.out {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		text-align: right;
		overflow-wrap: anywhere;
	}
	.muted {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.string-cell {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
	}
	.run-row {
		flex: 1;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.run-row:hover {
		background: var(--color-neutral-tint);
	}
	.remove {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
	}
	.remove svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}
	.remove:hover {
		background: var(--color-neutral-tint);
		color: var(--color-ink);
	}
	.badge {
		padding: 2px var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		white-space: nowrap;
	}
	.badge[data-outcome='accepted'] {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.badge[data-outcome='refused'],
	.badge[data-outcome='crashed'] {
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
	}
	.why {
		grid-column: 1 / -1;
		margin: 0 0 var(--space-2);
		color: var(--color-warning-ink);
		font-size: var(--text-xs);
	}
	.field {
		display: flex;
		gap: var(--space-2);
	}
	input {
		flex: 1;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
	.add {
		flex: none;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		cursor: pointer;
	}
	.note {
		margin: 0;
		padding: var(--space-2);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-sm);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
</style>
