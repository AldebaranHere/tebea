<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { Params } from '#lib/i18n/translate.ts';
	import { applyTmCommand } from './tm-commands.ts';
	import type { TmCommand } from './tm-commands.ts';
	import { TM_BLANK } from './tm-document.ts';
	import type { TmDocument, TmMove, TmTransitionEntry } from './tm-document.ts';
	import { draftCommand, editRowCommand, rowFields } from './tm-table.ts';
	import type { TmRowFields } from './tm-table.ts';
	import type { TmTableProps } from './tm-table-props.ts';

	// The editable transitions of the Tabel tab: Dari, Baca, Tulis, Gerak and Ke on every row, in
	// the engine's order, and a draft row until its Dari and Ke are chosen. The table scrolls
	// sideways with the first column fixed.
	let { doc, marked, onapply }: TmTableProps = $props();

	type Field = keyof TmRowFields;
	const COLUMN = {
		from: 'tm_editor.col_from',
		read: 'tm_editor.col_read',
		write: 'tm_editor.col_write',
		move: 'tm_editor.col_move',
		to: 'tm_editor.col_to'
	} as const satisfies Record<Field, MessageKey>;
	const FIELDS: readonly Field[] = ['from', 'read', 'write', 'move', 'to'];
	const MOVES: readonly TmMove[] = ['L', 'R', 'S'];

	const uid = $props.id();
	let container = $state<HTMLDivElement | null>(null);
	let draft = $state<TmRowFields | null>(null);
	let refusal = $state<{ row: number | 'draft'; key: MessageKey; params: Params } | null>(null);

	const keyOf = (row: TmTransitionEntry) => JSON.stringify([row.from, row.actions, row.to]);
	const rows = $derived(
		doc.transitions.map((row, index) => ({
			index,
			key: keyOf(row),
			fields: rowFields(doc, index)!
		}))
	);

	// A draft survives the other edits of the document; a Dari or Ke whose state is gone goes back
	// to empty, and a symbol that is gone goes back to the blank.
	const hasState = (id: number | null) => doc.states.some((state) => state.id === id);
	const kept = (symbol: string) => (doc.tapeAlphabet.includes(symbol) ? symbol : '');
	const shownDraft = $derived(
		draft === null
			? null
			: {
					from: hasState(draft.from) ? draft.from : null,
					to: hasState(draft.to) ? draft.to : null,
					read: kept(draft.read),
					write: kept(draft.write),
					move: draft.move
				}
	);

	const optionsOf = (field: Field): readonly { value: string; text: string }[] => {
		if (field === 'move') return MOVES.map((move) => ({ value: move, text: move }));
		if (field === 'from' || field === 'to') {
			return doc.states.map((state) => ({ value: String(state.id), text: state.name }));
		}
		return [
			{ value: '', text: TM_BLANK },
			...doc.tapeAlphabet.map((symbol) => ({ value: symbol, text: symbol }))
		];
	};

	/** The fields with one control changed; the text of a `<select>` becomes the type of the field. */
	function changed(fields: TmRowFields, field: Field, value: string): TmRowFields {
		if (field === 'from' || field === 'to') {
			return { ...fields, [field]: value === '' ? null : Number(value) };
		}
		if (field === 'move') {
			return { ...fields, move: MOVES.find((move) => move === value) ?? fields.move };
		}
		return { ...fields, [field]: value };
	}

	const noteIdOf = (row: number | 'draft') => `${uid}-${row}`;
	const describedBy = (row: number | 'draft') => (refusal?.row === row ? noteIdOf(row) : undefined);

	/** The row of `after` that was not in `doc`: the transition that the edit added. */
	function landedIndex(after: TmDocument): number {
		const before = new Set(doc.transitions.map(keyOf));
		return after.transitions.findIndex((row) => !before.has(keyOf(row)));
	}

	async function focusRow(index: number, field: Field = 'from') {
		await tick();
		const element = container?.querySelectorAll<HTMLElement>('tbody tr.row')[index];
		element?.querySelector<HTMLElement>(`.f-${field}`)?.focus();
	}

	/** Sends a command, announces it with the row's number after the edit, and moves the focus. */
	async function send(
		row: number | 'draft',
		command: TmCommand,
		say: MessageKey,
		field: Field
	): Promise<boolean> {
		// The dry run gives the row's new number before the document reaches this component.
		const after = applyTmCommand(doc, command);
		const landed = Math.max(0, after.ok ? landedIndex(after.doc) : 0);
		const refused = onapply(command, { say: { key: say, params: { n: landed + 1 } } });
		if (refused !== null) {
			refusal = { row, key: refused.key, params: refused.params };
			return false;
		}
		refusal = null;
		if (row === 'draft') draft = null;
		await focusRow(landed, field);
		return true;
	}

	async function edit(index: number, field: Field, select: HTMLSelectElement): Promise<void> {
		const before = rowFields(doc, index);
		if (!before) return;
		const command = editRowCommand(doc, index, changed(before, field, select.value));
		if (command === null) return;
		const done = await send(index, command, 'tm_editor.row_changed', field);
		// A refused edit leaves the document as it was: the control shows the document again.
		if (!done) select.value = String(before[field]);
	}

	async function editDraft(field: Field, value: string) {
		if (shownDraft === null) return;
		draft = changed(shownDraft, field, value);
		const command = draftCommand(doc, draft);
		// Only a choice of Dari or of Ke sends the row, so the other three can be chosen first.
		if (command !== null && (field === 'from' || field === 'to')) {
			await send('draft', command, 'tm_editor.row_added', 'from');
		}
	}

	async function removeRow(index: number) {
		const row = doc.transitions[index];
		if (row === undefined) return;
		const refused = onapply(
			{ type: 'removeTransition', from: row.from, to: row.to, actions: row.actions },
			{ say: { key: 'tm_editor.row_removed', params: { n: index + 1 } }, toast: true }
		);
		if (refused !== null) {
			refusal = { row: index, key: refused.key, params: refused.params };
			return;
		}
		refusal = null;
		await tick();
		const left = container?.querySelectorAll('tbody tr.row').length ?? 0;
		if (left === 0) container?.querySelector<HTMLElement>('.add-transition')?.focus();
		else await focusRow(Math.min(index, left - 1), 'to');
	}

	function addDraft() {
		draft = { from: null, to: null, read: '', write: '', move: 'R' };
		refusal = null;
		void focusRow(rows.length, 'from');
	}
</script>

{#snippet control(field: Field, n: number, fields: TmRowFields, row: number | 'draft')}
	<select
		class="f-{field}"
		aria-label={t('tm_editor.field_label', { n, field: t(COLUMN[field]) })}
		aria-describedby={describedBy(row)}
		value={String(fields[field] ?? '')}
		onchange={(event) =>
			row === 'draft'
				? void editDraft(field, event.currentTarget.value)
				: void edit(row, field, event.currentTarget)}
	>
		{#if row === 'draft' && (field === 'from' || field === 'to')}
			<option value="">{t('table.none')}</option>
		{/if}
		{#each optionsOf(field) as option (option.value)}
			<option value={option.value}>{option.text}</option>
		{/each}
	</select>
{/snippet}

{#snippet line(n: number, fields: TmRowFields, row: number | 'draft')}
	<tr
		class="row"
		class:marked={row !== 'draft' && marked.has(row)}
		aria-current={row !== 'draft' && marked.has(row) ? 'true' : undefined}
	>
		{#each FIELDS as field (field)}
			{#if field === 'from'}
				<th scope="row" class="from">{@render control(field, n, fields, row)}</th>
			{:else if field === 'to'}
				<td class="to">
					{@render control(field, n, fields, row)}
					<button
						type="button"
						class="delete"
						aria-label={t('tm_editor.row_delete', { n })}
						onclick={() => {
							if (row === 'draft') {
								draft = null;
								refusal = null;
							} else void removeRow(row);
						}}
					>
						<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
							<path d="M6 6l12 12M18 6L6 18" />
						</svg>
					</button>
				</td>
			{:else}
				<td>{@render control(field, n, fields, row)}</td>
			{/if}
		{/each}
	</tr>
	{#if refusal?.row === row}
		<tr class="note-row">
			<td colspan="5">
				<p class="note" id={noteIdOf(row)} aria-live="polite">{t(refusal.key, refusal.params)}</p>
			</td>
		</tr>
	{/if}
{/snippet}

<div class="transitions" bind:this={container}>
	<h3 class="title">{t('tm_editor.table_title', { count: doc.transitions.length })}</h3>
	{#if rows.length === 0 && shownDraft === null}
		<p class="empty">{t('tm_editor.table_empty')}</p>
	{:else}
		<!-- The region scrolls sideways; every cell holds a control, so the keyboard reaches all of it. -->
		<div class="wrap">
			<table>
				<caption class="sr-only">
					{t('tm_editor.table_title', { count: doc.transitions.length })}
				</caption>
				<thead>
					<tr>
						{#each FIELDS as field (field)}
							<th scope="col" class={field}>{t(COLUMN[field])}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.key)}
						{@render line(row.index + 1, row.fields, row.index)}
					{/each}
					{#if shownDraft !== null}
						{@render line(rows.length + 1, shownDraft, 'draft')}
					{/if}
				</tbody>
			</table>
		</div>
	{/if}
	<button type="button" class="add-transition" onclick={addDraft}>
		{t('tm_editor.add_transition')}
	</button>
</div>

<style>
	.transitions {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.title {
		margin: 0;
		font-size: var(--text-base);
		font-weight: var(--weight-strong);
	}
	.empty {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.wrap {
		overflow-x: auto;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		width: 100%;
		min-width: 30rem;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
		text-align: left;
		font-weight: inherit;
		vertical-align: middle;
		white-space: nowrap;
	}
	thead th {
		background: var(--color-neutral-tint);
		font-weight: var(--weight-strong);
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	/* The first column stays sticky while the table scrolls sideways. */
	.from {
		position: sticky;
		left: 0;
		z-index: 1;
		min-width: 4.5rem;
		border-right: 1px solid var(--color-border);
	}
	.to {
		min-width: 6rem;
	}
	/* Only the body cell of the last column holds two controls. */
	td.to {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	select {
		min-height: var(--target-min);
		max-width: 100%;
		padding: 0 var(--space-1);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
	}
	select {
		min-width: var(--target-min);
		font-family: var(--font-mono);
		font-size: var(--text-md);
	}
	.delete {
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
	.delete svg {
		stroke: currentColor;
		stroke-width: 2;
		fill: none;
	}
	tr.marked th,
	tr.marked td {
		background: var(--color-accent-tint);
	}
	tr.marked th.from {
		border-left: 3px solid var(--color-accent);
	}
	.note-row td {
		padding: 0;
		border-bottom: 1px solid var(--color-border);
	}
	.note {
		margin: var(--space-1) var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
		white-space: normal;
	}
	.add-transition {
		align-self: flex-start;
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font: inherit;
		cursor: pointer;
	}
	select:focus-visible,
	.delete:focus-visible,
	.add-transition:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: 2px;
	}
</style>
