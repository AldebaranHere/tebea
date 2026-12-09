<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { Filters, facets } from './list.ts';

	// The three groups of filters (week, type, difficulty). One choice in each group, and "Semua" for no
	// filter. Native radio buttons, so the keyboard and a screen reader work with no extra code; the
	// chip is the label. The groups are drawn twice (in the page on a laptop, in the sheet on a phone),
	// so `name` keeps the radio groups of the two apart.
	let {
		name,
		available,
		value,
		onchange
	}: {
		name: string;
		available: ReturnType<typeof facets>;
		value: Filters;
		onchange: (next: Filters) => void;
	} = $props();
</script>

{#snippet group<T extends number | string>(
	field: 'week' | 'type' | 'difficulty',
	label: string,
	options: readonly T[],
	text: (option: T) => string
)}
	<fieldset>
		<legend>{label}</legend>
		<div class="chips">
			<label class="chip">
				<input
					type="radio"
					name="{name}-{field}"
					checked={value[field] === null}
					onchange={() => onchange({ ...value, [field]: null })}
				/>
				<span>{t('soal.filter.all')}</span>
			</label>
			{#each options as option (option)}
				<label class="chip">
					<input
						type="radio"
						name="{name}-{field}"
						checked={value[field] === option}
						onchange={() => onchange({ ...value, [field]: option })}
					/>
					<span>{text(option)}</span>
				</label>
			{/each}
		</div>
	</fieldset>
{/snippet}

<div class="groups">
	{@render group('week', t('soal.filter.week'), available.weeks, (week) => String(week))}
	{@render group('type', t('soal.filter.type'), available.types, (type) => t(`soal.type.${type}`))}
	{@render group('difficulty', t('soal.filter.difficulty'), available.difficulties, (d) =>
		t(`soal.difficulty.${d}`)
	)}
</div>

<style>
	/* Each group is a segmented control: one track, the chosen option raised on it. The label sits at
	   the left of its track, or above it where the space is narrow (the sheet on a phone). */
	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		container-type: inline-size;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		float: left;
		width: 6.5rem;
		padding: 0;
		/* one line, centred on the track: the option (44 px) and the two edges of the track */
		line-height: calc(var(--target-min) + 6px);
		color: var(--color-ink);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.chips {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 2px;
		max-width: calc(100% - 6.5rem);
		padding: 3px;
		border-radius: var(--radius-xl);
		background: var(--color-neutral-tint);
	}
	.chip {
		position: relative;
		display: inline-flex;
	}
	.chip input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.chip span {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		border-radius: var(--radius-lg);
		color: var(--color-neutral-ink);
		font-size: var(--text-base);
		transition:
			background var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);
	}
	.chip:hover input:not(:checked) + span {
		color: var(--color-ink);
		background: var(--color-surface);
	}
	.chip input:checked + span {
		background: var(--color-surface);
		color: var(--color-ink);
		font-weight: var(--weight-strong);
		box-shadow: 0 0 0 1px var(--color-border);
	}
	.chip input:focus-visible + span {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	@container (max-width: 34rem) {
		legend {
			float: none;
			width: auto;
			margin-bottom: var(--space-2);
			line-height: var(--leading-tight);
		}
		/* A track that wraps looks broken: in a narrow place the options are pills that wrap. */
		.chips {
			gap: var(--space-2);
			max-width: 100%;
			padding: 0;
			background: none;
		}
		.chip span {
			border: 1px solid var(--color-border-strong);
			border-radius: var(--radius-pill);
		}
		.chip input:checked + span {
			border-color: var(--color-ink);
			background: var(--color-ink);
			color: var(--color-on-ink);
			box-shadow: none;
		}
	}
</style>
