<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { Params } from '#lib/i18n/translate.ts';
	import { TM_BLANK } from './tm-document.ts';
	import type { TmDocument } from './tm-document.ts';
	import { symbolUseCount } from './tm-table.ts';
	import type { TmTableApply } from './tm-table-props.ts';

	// The Alfabet block of the Tabel tab: chips for Σ and for Γ. Removing a chip of Σ takes the
	// symbol out of the input alphabet only; removing a chip of Γ also takes the transitions that
	// use it. The blank is always in Γ and is never a chip.
	let { doc, onapply }: { doc: TmDocument; onapply: TmTableApply } = $props();

	type SymbolKind = 'input' | 'tape';
	const KINDS: readonly SymbolKind[] = ['input', 'tape'];
	const uid = $props.id();

	let drafts = $state<Record<SymbolKind, string>>({ input: '', tape: '' });
	let refusal = $state<{ kind: SymbolKind; key: MessageKey; params: Params } | null>(null);

	const labelOf = (kind: SymbolKind): MessageKey =>
		kind === 'input' ? 'tm_editor.alphabet_input' : 'tm_editor.alphabet_tape';
	const symbolsOf = (kind: SymbolKind): readonly string[] =>
		kind === 'input' ? doc.inputAlphabet : doc.tapeAlphabet;
	const removeLabel = (kind: SymbolKind): MessageKey =>
		kind === 'input' ? 'tm_editor.remove_input' : 'tm_editor.remove_tape';

	function add(kind: SymbolKind) {
		const symbol = drafts[kind].trim();
		if (/\s/.test(symbol)) {
			refusal = { kind, key: 'tm_editor.one_symbol', params: {} };
			return;
		}
		const refused = onapply(
			kind === 'input' ? { type: 'addInputSymbol', symbol } : { type: 'addTapeSymbol', symbol },
			{ say: { key: 'table.symbol_added', params: { symbol } } }
		);
		refusal = refused === null ? null : { kind, key: refused.key, params: refused.params };
		if (refused === null) drafts[kind] = '';
	}

	function remove(kind: SymbolKind, symbol: string) {
		const refused =
			kind === 'input'
				? onapply(
						{ type: 'removeInputSymbol', symbol },
						{ say: { key: 'tm_editor.input_removed', params: { symbol } }, toast: true }
					)
				: onapply(
						{ type: 'removeTapeSymbol', symbol },
						{
							say: {
								key: 'table.symbol_removed',
								params: { symbol, count: symbolUseCount(doc, symbol) }
							},
							toast: true
						}
					);
		refusal = refused === null ? null : { kind, key: refused.key, params: refused.params };
	}
</script>

<div class="alphabet">
	{#each KINDS as kind (kind)}
		{@const noteId = `${uid}-${kind}`}
		<div class="block" role="group" aria-label={t(labelOf(kind))}>
			<span class="title">{t(labelOf(kind))}</span>
			<ul class="chips">
				{#each symbolsOf(kind) as symbol (symbol)}
					<li class="chip">
						<span class="mono">{symbol}</span>
						<button
							type="button"
							class="remove"
							aria-label={t(removeLabel(kind), { symbol })}
							onclick={() => remove(kind, symbol)}
						>
							<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
					</li>
				{/each}
			</ul>
			<form
				class="add"
				onsubmit={(event) => {
					event.preventDefault();
					add(kind);
				}}
			>
				<input
					type="text"
					class="field"
					value={drafts[kind]}
					oninput={(event) => (drafts[kind] = event.currentTarget.value)}
					aria-label={t('table.symbol_field')}
					aria-invalid={refusal?.kind === kind ? 'true' : undefined}
					aria-describedby={refusal?.kind === kind ? noteId : undefined}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					enterkeyhint="done"
				/>
				<button type="submit" class="add-symbol">{t('table.symbol_add')}</button>
			</form>
			{#if kind === 'tape'}
				<p class="blank">{t('tm_editor.blank_always', { blank: TM_BLANK })}</p>
			{/if}
			{#if refusal?.kind === kind}
				<p class="note" id={noteId} aria-live="polite">{t(refusal.key, refusal.params)}</p>
			{/if}
		</div>
	{/each}
</div>

<style>
	.alphabet {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.title {
		color: var(--color-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	.mono {
		font-family: var(--font-mono);
		font-size: var(--text-md);
	}
	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-muted);
		cursor: pointer;
	}
	.remove svg {
		stroke: currentColor;
		stroke-width: 2;
		fill: none;
	}
	.add {
		display: flex;
		gap: var(--space-2);
	}
	.field {
		flex: 1;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		font-size: var(--text-md);
	}
	.add-symbol {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	.blank {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.note {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.remove:focus-visible,
	.add-symbol:focus-visible,
	.field:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: 2px;
	}
</style>
