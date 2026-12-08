<script lang="ts">
	import { getLocale, setLocale, t } from '#lib/i18n/index.svelte.ts';
	import { LOCALES } from '#lib/i18n/translate.ts';
</script>

<div class="switch" role="group" aria-label={t('lang.label')}>
	{#each LOCALES as code (code)}
		<button
			type="button"
			lang={code}
			aria-pressed={getLocale() === code}
			aria-label={t(`lang.${code}_name`)}
			onclick={() => setLocale(code)}
		>
			{t(`lang.${code}`)}
		</button>
	{/each}
</div>

<style>
	/* A segmented pill: the edge is the 3:1 control edge, the chosen language is filled with ink. */
	.switch {
		display: flex;
		padding: 1px;
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
	}
	button {
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--color-muted);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		letter-spacing: 0.02em;
		cursor: pointer;
		transition:
			background var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);
	}
	button:hover {
		color: var(--color-ink);
	}
	button[aria-pressed='true'] {
		background: var(--color-ink);
		color: var(--color-on-ink);
	}
	button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
</style>
