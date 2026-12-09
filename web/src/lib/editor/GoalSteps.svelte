<script lang="ts">
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { t } from '#lib/i18n/index.svelte.ts';

	// What to do next, as a short list of steps with a check for each one that is done. The first step that
	// is not done is the current one: it is marked and says how to do it. A step is a button that does the
	// step, or the first part of it (it chooses a tool, marks a state, or runs the last action).
	export interface Step {
		label: MessageKey;
		hint: MessageKey;
		done: boolean;
		/** False while an earlier step is needed first. */
		ready: boolean;
		run: () => void;
	}

	let { steps }: { steps: readonly Step[] } = $props();

	const doneCount = $derived(steps.filter((s) => s.done).length);
	const current = $derived(steps.findIndex((s) => !s.done));
	// Through the CSS object model: the page does not allow an inline style attribute.
	let fill = $state<HTMLElement>();
	$effect(() => fill?.style.setProperty('--done', `${(doneCount / steps.length) * 100}%`));
</script>

<div class="goal">
	<div class="meter" aria-hidden="true">
		<span class="fill" bind:this={fill}></span>
	</div>
	<p class="count">{t('goal.progress', { done: doneCount, total: steps.length })}</p>
	<ol>
		{#each steps as step, i (step.label)}
			<li class:done={step.done} class:current={i === current}>
				<button type="button" disabled={!step.ready && !step.done} onclick={step.run}>
					<span class="mark" aria-hidden="true">
						{#if step.done}
							<svg width="12" height="12" viewBox="0 0 12 12">
								<path d="M2.5 6.2l2.3 2.3L9.5 3.8" />
							</svg>
						{:else}
							{i + 1}
						{/if}
					</span>
					<span class="words">
						<span class="label">{t(step.label)}</span>
						{#if i === current}<span class="hint">{t(step.hint)}</span>{/if}
					</span>
					{#if step.done}<span class="sr-only">{t('goal.done')}</span>{/if}
				</button>
			</li>
		{/each}
	</ol>
</div>

<style>
	.goal {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: 0 var(--space-2) var(--space-2);
	}
	.meter {
		height: 4px;
		margin: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-neutral-tint);
		overflow: hidden;
	}
	.fill {
		display: block;
		width: var(--done);
		height: 100%;
		background: var(--color-success);
		transition: width var(--duration-base) var(--ease-standard);
	}
	.count {
		margin: 0 var(--space-2);
		color: var(--color-muted);
		font-size: var(--text-xs);
	}
	ol {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		width: 100%;
		min-height: 2.25rem;
		padding: var(--space-1-5) var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-muted);
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: var(--color-neutral-tint);
	}
	button:disabled {
		cursor: default;
	}
	button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(var(--focus-ring-width) * -1);
	}
	.current button {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.current button:hover {
		background: var(--color-accent-tint);
	}
	.done button {
		color: var(--color-ink);
	}
	.mark {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 1.25rem;
		height: 1.25rem;
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		font-weight: var(--weight-strong);
	}
	.current .mark {
		border-color: var(--color-accent);
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.done .mark {
		border-color: var(--color-success);
		background: var(--color-success);
		color: var(--color-on-accent);
	}
	.mark svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		padding-top: 1px;
	}
	.current .label {
		font-weight: var(--weight-strong);
	}
	.done .label {
		text-decoration: line-through;
		text-decoration-color: var(--color-border-strong);
	}
	.hint {
		font-size: var(--text-xs);
		line-height: var(--leading-normal);
	}
	@media (pointer: coarse) {
		button {
			min-height: var(--target-min);
		}
	}
</style>
