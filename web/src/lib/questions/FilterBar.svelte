<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { Filters, facets } from './list.ts';

	// The three filters of the list on a laptop: one bar, a native dropdown for each (week, type,
	// difficulty), split by hairlines. A native <select> gives the keyboard and a screen reader the
	// list for free; its <label> names it. "Semua" is no filter. On a phone the filters are in the
	// sheet of FilterGroups instead.
	let {
		available,
		value,
		onchange
	}: {
		available: ReturnType<typeof facets>;
		value: Filters;
		onchange: (next: Filters) => void;
	} = $props();

	type Field = 'week' | 'type' | 'difficulty';
	const fields = $derived([
		{
			field: 'week' as Field,
			label: t('soal.filter.week'),
			options: available.weeks.map((week) => ({ value: week, text: String(week) }))
		},
		{
			field: 'type' as Field,
			label: t('soal.filter.type'),
			options: available.types.map((type) => ({ value: type, text: t(`soal.type.${type}`) }))
		},
		{
			field: 'difficulty' as Field,
			label: t('soal.filter.difficulty'),
			options: available.difficulties.map((d) => ({ value: d, text: t(`soal.difficulty.${d}`) }))
		}
	]);

	// A <select> holds text; the filter holds the option itself (a number or a type).
	function choose(field: Field, options: { value: number | string }[], picked: string) {
		const option = options.find((o) => String(o.value) === picked);
		onchange({ ...value, [field]: option ? option.value : null });
	}
</script>

<div class="bar">
	{#each fields as { field, label, options } (field)}
		<label class="field" class:set={value[field] !== null}>
			<span class="label">{label}</span>
			<span class="control">
				<select
					value={value[field] === null ? '' : String(value[field])}
					onchange={(event) => choose(field, options, event.currentTarget.value)}
				>
					<option value="">{t('soal.filter.all')}</option>
					{#each options as option (option.value)}
						<option value={String(option.value)}>{option.text}</option>
					{/each}
				</select>
				<svg class="chevron" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
					<path d="m4 6 4 4 4-4" />
				</svg>
			</span>
		</label>
	{/each}
</div>

<style>
	.bar {
		display: flex;
		align-items: stretch;
		min-width: 0;
	}
	.field {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: 0 var(--space-4);
	}
	.field:first-child {
		padding-left: 0;
	}
	.field + .field {
		border-left: 1px solid var(--color-border);
	}
	.label {
		color: var(--color-muted);
		font: var(--weight-strong) var(--text-xs) / 1 var(--font-notation);
		letter-spacing: 0.06em;
		text-transform: uppercase;
		white-space: nowrap;
	}
	.control {
		position: relative;
		display: inline-flex;
		align-items: center;
	}
	select {
		min-height: var(--target-min);
		padding: 0 calc(var(--space-3) + 14px + var(--space-2)) 0 var(--space-3);
		border: 1px solid transparent;
		border-radius: var(--radius-lg);
		background: transparent;
		color: var(--color-ink);
		font: var(--weight-strong) var(--text-base) var(--font-body);
		cursor: pointer;
		appearance: none;
		transition:
			background var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard);
	}
	select:hover {
		background: var(--color-ground);
	}
	select:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	/* A filter that is set stands out from the ones that show everything. */
	.set select {
		border-color: var(--color-accent);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.chevron {
		position: absolute;
		right: var(--space-3);
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		color: var(--color-muted);
		pointer-events: none;
	}
	.set .chevron {
		color: var(--color-accent-ink);
	}
</style>
