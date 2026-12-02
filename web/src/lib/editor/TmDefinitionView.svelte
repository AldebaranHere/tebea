<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import { tmDefinitionOf } from './tm-definition.ts';
	import type { TmDocument } from './tm-document.ts';

	let { doc }: { doc: TmDocument } = $props();

	const def = $derived(tmDefinitionOf(doc));
</script>

<section class="definition" aria-labelledby="tm-definition-title">
	<h3 id="tm-definition-title" class="sr-only">{t('panel.tab_definition')}</h3>
	<p class="tuple">{def.heading}</p>
	<dl>
		{#each def.sets as [letter, value] (letter)}
			<div>
				<dt>{letter}</dt>
				<dd>= {value}</dd>
			</div>
		{/each}
		{#if def.rejecting}
			<div>
				<dt>{t('tm_editor.rejecting_label')}</dt>
				<dd>= {def.rejecting}</dd>
			</div>
		{/if}
		<div>
			<dt>δ</dt>
		</div>
	</dl>
	{#if def.transitions.length === 0}
		<p class="muted">{t('definition.no_transitions')}</p>
	{:else}
		<ul class="transitions">
			{#each def.transitions as line, i (i)}
				<li>{line}</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.definition {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	h3,
	p,
	dl,
	dd,
	dt {
		margin: 0;
	}
	h3 {
		font-size: var(--text-base);
	}
	.tuple,
	dt,
	dd,
	.transitions {
		font-family: var(--font-mono);
		font-size: var(--text-md);
		overflow-wrap: anywhere;
	}
	.tuple,
	dt {
		font-weight: var(--weight-strong);
	}
	dl {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	dl > div {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
	}
	.muted {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.transitions {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
