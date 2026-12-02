<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import type { EditorCore } from './interaction/editor.ts';
	import type { TmCommand } from './tm-commands.ts';
	import { TM_BLANK } from './tm-document.ts';
	import type { TmDocument, TmMove } from './tm-document.ts';
	import { emptyTmRow, tmRowCommands, tmRowsOf } from './tm-label.ts';
	import type { TmRow } from './tm-label.ts';

	let {
		editor,
		doc,
		labeling
	}: {
		editor: EditorCore<TmDocument, TmCommand>;
		doc: TmDocument;
		labeling: { from: number; to: number };
	} = $props();

	const MOVES: readonly TmMove[] = ['L', 'R', 'S'];
	const MOVE_LABELS: Record<TmMove, MessageKey> = {
		L: 'tm_sim.move_left',
		R: 'tm_sim.move_right',
		S: 'tm_sim.move_stay'
	};
	const problemId = $props.id();
	const SETTLE_MS = 400;
	const openedAt = performance.now();

	let container: HTMLDivElement;
	let refusalText = $state<string | null>(null);

	const initialRows = untrack(() => tmRowsOf(doc, labeling.from, labeling.to));
	let rows = $state<TmRow[]>(
		untrack(() => (initialRows.length > 0 ? initialRows : [emptyTmRow(doc.tapes)]))
	);

	let activeInput = $state<HTMLInputElement | null>(null);
	let activeRowIndex = $state(0);
	let activeFieldName = $state<'read' | 'write'>('read');
	let activeTape = $state(0);

	/** "Baca", or "Baca pita 2" when the machine has several tapes. */
	const fieldName = (field: MessageKey, tape: number) =>
		doc.tapes === 1 ? t(field) : t('tm_editor.tape_field', { field: t(field), n: tape + 1 });

	const fromName = $derived(
		doc.states.find((s) => s.id === labeling.from)?.name ?? `q${labeling.from}`
	);
	const toName = $derived(doc.states.find((s) => s.id === labeling.to)?.name ?? `q${labeling.to}`);

	onMount(async () => {
		await tick();
		const first = container.querySelector<HTMLInputElement>('input');
		if (first) {
			first.focus();
			first.select();
			first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			activeInput = first;
		}
	});

	function commit(): void {
		const cmds = tmRowCommands(doc, labeling.from, labeling.to, rows);
		if ('key' in cmds) {
			refusalText = t(cmds.key, cmds.params);
			return;
		}
		const result = editor.commitEdge(cmds);
		if (result !== null) {
			refusalText = t(result.key, result.params);
			return;
		}
		refusalText = null;
	}

	async function insertBlank(): Promise<void> {
		const input = activeInput;
		const r = rows[activeRowIndex]?.tapes[activeTape];
		if (!input || !r) return;
		r[activeFieldName] = TM_BLANK;
		input.focus();
		await tick();
		input.setSelectionRange(TM_BLANK.length, TM_BLANK.length);
	}

	function addRow(): void {
		rows.push(emptyTmRow(doc.tapes));
		void tick().then(() => {
			const inputs = container.querySelectorAll<HTMLInputElement>('.row:last-child input');
			const lastFirst = inputs[0];
			lastFirst?.focus();
			lastFirst?.scrollIntoView({ block: 'nearest' });
		});
	}

	async function deleteRow(index: number): Promise<void> {
		const addBtn = container?.querySelector<HTMLButtonElement>('.add-row-btn');
		addBtn?.focus();

		if (rows.length === 1) {
			rows.splice(0, 1);
		} else {
			rows.splice(index, 1);
		}

		await tick();
		if (!container) return;
		const rowEls = container.querySelectorAll<HTMLElement>('.row');
		if (rowEls.length > 0) {
			const targetIndex = Math.min(index, rowEls.length - 1);
			const baca = rowEls[targetIndex]?.querySelector<HTMLInputElement>('.row-inputs input');
			if (baca) {
				baca.focus();
				activeInput = baca;
				activeRowIndex = targetIndex;
				activeTape = 0;
				activeFieldName = 'read';
				return;
			}
		}
		addBtn?.focus();
	}

	function onkeydown(event: KeyboardEvent): void {
		event.stopPropagation();
		if (event.key === 'Enter') {
			event.preventDefault();
			commit();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			editor.cancelLabel();
		}
	}

	function onfocusout(event: FocusEvent): void {
		if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) {
			return;
		}
		if (performance.now() - openedAt < SETTLE_MS) {
			activeInput?.focus();
			return;
		}
		editor.cancelLabel();
	}

	const keep = (event: MouseEvent) => event.preventDefault();
</script>

<div
	class="form tm-label-form"
	bind:this={container}
	role="dialog"
	aria-label={t('tm_editor.form_title', { from: fromName, to: toName })}
	{onfocusout}
>
	<p class="form-title">{t('tm_editor.form_title', { from: fromName, to: toName })}</p>

	<div class="rows">
		{#each rows as row, i (row)}
			<div class="row">
				{#each row.tapes as tape, k (k)}
					{#if doc.tapes > 1}
						<span class="field-head">{t('tm_editor.tape_n', { n: k + 1 })}</span>
					{/if}
					<div class="row-inputs">
						<label class="field">
							<span class="field-head">{t('tm_editor.col_read')}</span>
							<input
								type="text"
								enterkeyhint="done"
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								placeholder={TM_BLANK}
								bind:value={tape.read}
								aria-label={t('tm_editor.field_label', {
									n: i + 1,
									field: fieldName('tm_editor.col_read', k)
								})}
								aria-invalid={refusalText !== null}
								aria-describedby={refusalText !== null ? problemId : undefined}
								onfocus={(e) => {
									activeInput = e.currentTarget;
									activeRowIndex = i;
									activeTape = k;
									activeFieldName = 'read';
								}}
								{onkeydown}
							/>
						</label>
						<label class="field">
							<span class="field-head">{t('tm_editor.col_write')}</span>
							<input
								type="text"
								enterkeyhint="done"
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								placeholder={TM_BLANK}
								bind:value={tape.write}
								aria-label={t('tm_editor.field_label', {
									n: i + 1,
									field: fieldName('tm_editor.col_write', k)
								})}
								aria-invalid={refusalText !== null}
								aria-describedby={refusalText !== null ? problemId : undefined}
								onfocus={(e) => {
									activeInput = e.currentTarget;
									activeRowIndex = i;
									activeTape = k;
									activeFieldName = 'write';
								}}
								{onkeydown}
							/>
						</label>
					</div>

					<div class="row-move">
						<span class="field-head">{t('tm_editor.col_move')}</span>
						<div
							class="move-group"
							role="group"
							aria-label={t('tm_editor.field_label', {
								n: i + 1,
								field: fieldName('tm_editor.col_move', k)
							})}
						>
							{#each MOVES as dir (dir)}
								<button
									type="button"
									class="move-btn"
									class:selected={tape.move === dir}
									aria-pressed={tape.move === dir}
									aria-label={t(MOVE_LABELS[dir])}
									onmousedown={keep}
									onclick={() => (tape.move = dir)}
								>
									{dir}
								</button>
							{/each}
						</div>
						{#if k === 0}
							<button
								type="button"
								class="delete-btn"
								aria-label={t('tm_editor.row_delete', { n: i + 1 })}
								onmousedown={keep}
								onclick={() => void deleteRow(i)}
							>
								<svg
									width="18"
									height="18"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									aria-hidden="true"
								>
									<line x1="18" y1="6" x2="6" y2="18" />
									<line x1="6" y1="6" x2="18" y2="18" />
								</svg>
							</button>
						{/if}
					</div>
				{/each}
			</div>
		{/each}
	</div>

	{#if refusalText !== null}
		<p class="problem" id={problemId} role="alert">{refusalText}</p>
	{/if}

	<div class="actions">
		<button type="button" class="blank-btn" onmousedown={keep} onclick={() => void insertBlank()}>
			{t('tm_editor.type_blank')}
		</button>
		<button
			type="button"
			class="cancel-btn"
			onmousedown={keep}
			onclick={() => editor.cancelLabel()}
		>
			{t('tm_editor.cancel')}
		</button>
		<button type="button" class="save-btn" onmousedown={keep} onclick={commit}>
			{t('tm_editor.save')}
		</button>
	</div>

	<button type="button" class="add-row-btn" onmousedown={keep} onclick={addRow}>
		{t('tm_editor.add_row')}
	</button>
</div>

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		width: 100%;
		min-width: 17rem;
		max-width: 22rem;
		padding: var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		box-shadow: var(--shadow-popover);
	}
	.form-title {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		color: var(--color-ink);
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-height: 15rem;
		overflow-y: auto;
	}
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-ground);
	}
	.row-inputs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.field-head {
		font-size: var(--text-xs);
		color: var(--color-muted);
		font-weight: var(--weight-strong);
	}
	.row-inputs input {
		width: 100%;
		min-width: 0;
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-size: var(--text-md);
	}
	.row-move {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.move-group {
		display: inline-flex;
		gap: var(--space-1);
	}
	.move-btn {
		min-width: var(--target-min);
		min-height: var(--target-min);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-mono);
		font-weight: var(--weight-strong);
		cursor: pointer;
	}
	.move-btn.selected {
		border-color: var(--color-accent);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.delete-btn {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		min-height: var(--target-min);
		border: 1px solid transparent;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
	}
	.delete-btn:hover {
		background: var(--color-neutral-tint);
		color: var(--color-ink);
	}
	.problem {
		margin: 0;
		padding: var(--space-2);
		border-left: 3px solid var(--color-warning);
		border-radius: var(--radius-sm);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-size: var(--text-sm);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: flex-end;
	}
	.blank-btn,
	.cancel-btn,
	.save-btn,
	.add-row-btn {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border-radius: var(--radius-md);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		cursor: pointer;
	}
	.blank-btn {
		margin-right: auto;
		border: 1px solid var(--color-border-strong);
		background: var(--color-ground);
		color: var(--color-ink);
		font-family: var(--font-mono);
	}
	.cancel-btn {
		border: 1px solid var(--color-border-strong);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.save-btn {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.add-row-btn {
		border: 1px dashed var(--color-border-strong);
		background: transparent;
		color: var(--color-accent);
		text-align: center;
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
</style>
