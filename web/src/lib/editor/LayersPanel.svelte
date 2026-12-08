<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MachineDocument } from './document.ts';
	import type { Editor } from './interaction/editor.ts';

	// The layers of the machine, as in a design tool: one row per state, and under it one row per edge
	// that leaves it (the symbols of all the transitions to the same target). A row selects its state or
	// edge on the canvas and brings it into view; a double click renames the state or edits the symbols.
	// The small buttons of a row make it the start state, make it accepting, or delete it, each as one
	// undo step through the editor. This is a second way to reach what the canvas does, never the only one.
	let {
		editor,
		doc,
		selection,
		edge,
		allowed
	}: {
		editor: Editor;
		doc: MachineDocument;
		selection: readonly number[];
		edge: { from: number; to: number } | null;
		/** The alphabet of a question: a symbol that is not in it is marked. */
		allowed?: readonly string[];
	} = $props();
	const inAlphabet = $derived(allowed ? new Set(allowed) : null);
	const outside = (symbol: string) =>
		inAlphabet !== null && symbol !== 'ε' && !inAlphabet.has(symbol);

	const nameOf = (id: number) => doc.states.find((s) => s.id === id)?.name ?? String(id);
	const accepting = $derived(new Set(doc.accepting));
	const selected = $derived(new Set(selection));

	// The edges that leave each state, in the order of their targets.
	const edges = $derived.by(() => {
		const byState: Record<number, { to: number; symbols: string[] }[]> = {};
		for (const transition of doc.transitions) {
			const list = (byState[transition.from] ??= []);
			let entry = list.find((e) => e.to === transition.to);
			if (!entry) list.push((entry = { to: transition.to, symbols: [] }));
			entry.symbols.push(transition.on ?? 'ε');
		}
		for (const list of Object.values(byState)) list.sort((a, b) => a.to - b.to);
		return byState;
	});

	// Closed rows, by state id. Everything starts open: a machine of a course is small.
	let closed = $state<Record<number, boolean>>({});

	function pickState(id: number, event: MouseEvent) {
		if (event.shiftKey || event.metaKey || event.ctrlKey) editor.toggle(id);
		else editor.focusState(id, { keepSelection: false });
	}
	function renameState(id: number) {
		editor.selectOnly(id);
		editor.startRename();
	}
	function pickEdge(from: number, to: number) {
		editor.selectEdge(from, to);
	}
	function editEdge(from: number, to: number) {
		editor.selectEdge(from, to);
		editor.editEdge();
	}
	function makeStart(id: number) {
		const name = nameOf(id);
		if (doc.start === id) {
			editor.apply({ type: 'setStart', id: null }, { say: { key: 'editor.start_cleared' } });
		} else {
			editor.apply(
				{ type: 'setStart', id },
				{ say: { key: 'editor.start_set', params: { name } } }
			);
		}
	}
	function makeAccepting(id: number) {
		const name = nameOf(id);
		const on = !accepting.has(id);
		editor.apply(
			{ type: 'setAccepting', id, accepting: on },
			{ say: { key: on ? 'editor.accepting_on' : 'editor.accepting_off', params: { name } } }
		);
	}
</script>

<div class="layers">
	{#if doc.states.length === 0}
		<p class="empty">{t('layers.empty')}</p>
	{:else}
		<ul class="tree" role="list">
			{#each doc.states as state (state.id)}
				{@const out = edges[state.id] ?? []}
				{@const open = !closed[state.id]}
				<li>
					<div
						class="row state"
						class:selected={selected.has(state.id)}
						class:start={doc.start === state.id}
					>
						{#if out.length > 0}
							<button
								type="button"
								class="caret"
								aria-expanded={open}
								aria-label={t('layers.toggle', { name: state.name })}
								onclick={() => (closed[state.id] = open)}
							>
								<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
									<path d="M4.5 3l3 3-3 3" />
								</svg>
							</button>
						{:else}
							<span class="caret-space" aria-hidden="true"></span>
						{/if}
						<button
							type="button"
							class="name"
							aria-pressed={selected.has(state.id)}
							onclick={(event) => pickState(state.id, event)}
							ondblclick={() => renameState(state.id)}
						>
							<svg class="glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
								<circle cx="8" cy="8" r="6" />
								{#if accepting.has(state.id)}<circle cx="8" cy="8" r="3.6" />{/if}
							</svg>
							<span class="text">{state.name}</span>
							{#if doc.start === state.id}
								<span class="badge start-badge">{t('layers.start_badge')}</span>
							{/if}
						</button>
						<span class="tools">
							<button
								type="button"
								class="mini"
								aria-pressed={doc.start === state.id}
								aria-label={t('layers.start', { name: state.name })}
								title={t('layers.start', { name: state.name })}
								onclick={() => makeStart(state.id)}
							>
								<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
									<path d="M2 8h8M7 4.5L10.5 8 7 11.5" />
									<circle cx="13" cy="8" r="1.4" />
								</svg>
							</button>
							<button
								type="button"
								class="mini"
								aria-pressed={accepting.has(state.id)}
								aria-label={t('layers.accepting', { name: state.name })}
								title={t('layers.accepting', { name: state.name })}
								onclick={() => makeAccepting(state.id)}
							>
								<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
									<circle cx="8" cy="8" r="6" />
									<circle cx="8" cy="8" r="3.4" />
								</svg>
							</button>
							<button
								type="button"
								class="mini danger"
								aria-label={t('layers.delete', { name: state.name })}
								title={t('layers.delete', { name: state.name })}
								onclick={() => editor.deleteStates([state.id])}
							>
								<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
									<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
								</svg>
							</button>
						</span>
					</div>
					{#if open && out.length > 0}
						<ul class="children" role="list">
							{#each out as e (e.to)}
								{@const symbols = e.symbols.join(', ')}
								{@const bad = e.symbols.filter(outside)}
								<li>
									<button
										type="button"
										class="row edge"
										class:selected={edge?.from === state.id && edge?.to === e.to}
										class:warn={bad.length > 0}
										aria-pressed={edge?.from === state.id && edge?.to === e.to}
										aria-label={[
											t('layers.edge', { from: state.name, to: nameOf(e.to), symbols }),
											...bad.map((symbol) => t('layers.outside', { symbol }))
										].join('. ')}
										title={bad.map((symbol) => t('layers.outside', { symbol })).join('. ') ||
											undefined}
										onclick={() => pickEdge(state.id, e.to)}
										ondblclick={() => editEdge(state.id, e.to)}
									>
										<svg
											class="glyph"
											width="16"
											height="16"
											viewBox="0 0 16 16"
											aria-hidden="true"
										>
											{#if e.to === state.id}
												<path d="M11.5 5.5A4.5 4.5 0 1 0 12.5 9" />
												<path d="M12.6 3.4l-.9 2.4-2.4-.6" />
											{:else}
												<path d="M2.5 8h10M9.5 5l3 3-3 3" />
											{/if}
										</svg>
										<span class="text">{nameOf(e.to)}</span>
										<code class="symbols"
											>{#each e.symbols as symbol, k (k)}<span class:outside={outside(symbol)}
													>{symbol}</span
												>{/each}</code
										>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.layers {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.empty {
		margin: 0;
		padding: var(--space-2) var(--space-4);
		color: var(--color-muted);
		font-size: var(--text-sm);
		line-height: var(--leading-normal);
	}
	.tree,
	.children {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 2.25rem;
		margin: 0 var(--space-2);
		border-radius: var(--radius-md);
		color: var(--color-ink);
	}
	.row:hover {
		background: var(--color-neutral-tint);
	}
	.row.selected {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	button {
		font: inherit;
		color: inherit;
	}
	.caret,
	.caret-space {
		flex: none;
		width: 1.25rem;
		height: 2.25rem;
	}
	.caret {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
	}
	.caret svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform var(--duration-fast) var(--ease-standard);
	}
	.caret[aria-expanded='true'] svg {
		transform: rotate(90deg);
	}
	.name,
	.edge {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		min-height: 2.25rem;
		padding: 0 var(--space-2) 0 0;
		border: 0;
		background: transparent;
		text-align: left;
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.edge {
		width: calc(100% - 2 * var(--space-2));
		padding-left: 2.75rem;
	}
	.glyph {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		color: var(--color-muted);
	}
	.selected .glyph {
		color: currentColor;
	}
	.text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.state .text {
		font-weight: var(--weight-strong);
	}
	.symbols {
		margin-left: auto;
		padding: 0 var(--space-1-5);
		border-radius: var(--radius-sm);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		white-space: nowrap;
	}
	.selected .symbols {
		background: var(--color-surface);
	}
	.badge {
		padding: 0 var(--space-1-5);
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		line-height: 1.6;
	}
	.start-badge {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.selected .start-badge {
		background: var(--color-surface);
	}
	/* The buttons of a row show when the row is hovered or has the focus, and always when one is on. */
	.tools {
		display: flex;
		flex: none;
		gap: 1px;
		padding-right: var(--space-1);
	}
	.mini {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
		opacity: 0;
	}
	.mini svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.mini[aria-pressed='true'] {
		color: var(--color-accent-ink);
		opacity: 1;
	}
	.row:hover .mini,
	.row:focus-within .mini {
		opacity: 1;
	}
	.mini:hover {
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.mini.danger:hover {
		color: var(--color-warning-ink);
	}
	button:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: calc(var(--focus-ring-width) * -1);
	}
	/* A finger needs the full 44 px. */
	@media (pointer: coarse) {
		.row,
		.name,
		.edge,
		.caret,
		.caret-space {
			min-height: var(--target-min);
		}
		.mini {
			width: var(--target-min);
			height: var(--target-min);
			opacity: 1;
		}
	}
	.symbols span + span::before {
		content: ', ';
		color: var(--color-neutral-ink);
		font-weight: var(--weight-regular);
		text-decoration: none;
	}
	/* A symbol that is not in the alphabet of the question: marked, and the row says why on hover. */
	.symbols .outside {
		color: var(--color-warning-ink);
		font-weight: var(--weight-strong);
		text-decoration: underline wavy var(--color-warning);
		text-underline-offset: 2px;
	}
	.edge.warn .glyph {
		color: var(--color-warning-ink);
	}
	.edge.warn .symbols {
		background: var(--color-warning-tint);
	}
</style>
