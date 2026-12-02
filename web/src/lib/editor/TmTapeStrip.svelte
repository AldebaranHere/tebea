<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import { TM_BLANK } from './tm-document.ts';
	import type { TapeWindow } from './tm-run.ts';

	let {
		tape,
		stateName,
		number
	}: {
		tape: TapeWindow;
		stateName: string;
		/** The number of the tape when the machine has several. */
		number?: number;
	} = $props();

	const name = $derived(
		number === undefined ? t('tm_sim.tape') : t('tm_editor.tape_n', { n: number })
	);

	const glyph = (symbol: string | null) => symbol ?? TM_BLANK;
	const spokenSymbol = (symbol: string | null) => symbol ?? t('tm_sim.blank_name');

	// The head cell stays in view when the panel is narrower than the tape. Only the strip scrolls,
	// never the page (so no `scrollIntoView`).
	let scroller = $state<HTMLDivElement | null>(null);
	let width = $state(0);
	$effect(() => {
		void tape;
		void width;
		const head = scroller?.querySelector<HTMLElement>('[data-head]');
		if (!scroller || !head) return;
		const from = head.getBoundingClientRect();
		const view = scroller.getBoundingClientRect();
		scroller.scrollLeft += from.left + from.width / 2 - (view.left + view.width / 2);
	});
</script>

<div class="tape-block" role="region" aria-label={name}>
	<p class="tape-label">{name}</p>
	<div class="tape-scroll" bind:this={scroller} bind:clientWidth={width}>
		<div class="tape-track">
			<span class="ellipsis" aria-hidden="true">…</span>
			<ol class="cells" aria-label={name}>
				{#each tape.cells as cell (cell.index)}
					<li
						class="cell"
						class:head={cell.isHead}
						data-head={cell.isHead || undefined}
						aria-label={cell.isHead
							? t('tm_sim.cell_head_aria', {
									index: cell.index,
									symbol: spokenSymbol(cell.symbol)
								})
							: t('tm_sim.cell_aria', {
									index: cell.index,
									symbol: spokenSymbol(cell.symbol)
								})}
					>
						<span class="cell-glyph" translate="no">{glyph(cell.symbol)}</span>
					</li>
				{/each}
			</ol>
			<span class="ellipsis" aria-hidden="true">…</span>
		</div>
	</div>
	<p class="head-caption">
		<span class="arrow" aria-hidden="true">▲</span>
		<span>{t('tm_sim.head_label', { state: stateName })}</span>
	</p>
</div>

<style>
	.tape-block {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
		max-width: 100%;
	}
	.tape-label {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		color: var(--color-ink);
	}
	.tape-scroll {
		max-width: 100%;
		overflow-x: auto;
	}
	.tape-track {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-width: max-content;
		margin: 0 auto;
	}
	.ellipsis {
		color: var(--color-muted);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		user-select: none;
	}
	.cells {
		display: inline-flex;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--color-surface);
	}
	.cell {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		min-width: 2rem;
		height: 2rem;
		border-left: 1px solid var(--color-border);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--color-ink);
	}
	.cell:first-child {
		border-left: 0;
	}
	.cell.head {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
		box-shadow: inset 0 0 0 2px var(--color-accent);
	}
	.head-caption {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		margin: 0;
		font-size: var(--text-xs);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.arrow {
		color: var(--color-accent);
	}
</style>
