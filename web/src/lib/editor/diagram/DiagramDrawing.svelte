<script lang="ts">
	import { t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { INNER_RADIUS, RADIUS, labelLineY, overflowTarget } from './geometry.ts';
	import type { DiagramShapes, StateShape } from './geometry.ts';

	// The inside of a diagram: the lines, the circles and the labels. The read-only view and the
	// editor both use it. All the places come from edgeGeometry (geometry.ts).
	//
	// With `interactive`, each state is a button that the keyboard can reach, with a name for screen
	// readers, a ring when it is selected, and a ring when it has the focus. Each edge has a wide
	// invisible line under the circles (so a finger can hit it, and a state always wins), and a button
	// after the circles for the keyboard (states come first in the Tab order, then edges). The pointer
	// and key handlers are on the svg that holds this (they find a state by its `data-state` and an
	// edge by its `data-edge`, "from>to").
	let {
		shapes,
		arrow,
		selected = new Set<number>(),
		selectedEdge = null,
		flags = new Map(),
		active = new Set<number>(),
		taken = new Set<string>(),
		next = new Set<number>(),
		upcoming = new Set<string>(),
		takenLines,
		dashed = new Set<string>(),
		alsoChosen = new Set<string>(),
		acceptingFlag = 'editor.flag_accepting',
		rejecting,
		rejectingFlag,
		interactive = false
	}: {
		shapes: DiagramShapes;
		/** The id of the arrowhead (it must be unique in the page). */
		arrow: string;
		selected?: ReadonlySet<number>;
		/** The edge that is selected: all the transitions from → to. */
		selectedEdge?: { from: number; to: number } | null;
		/** A state that has something to look at (the checks) gets a small mark. */
		flags?: ReadonlyMap<number, 'error' | 'warning'>;
		/** The states that are active at this step of a run. */
		active?: ReadonlySet<number>;
		/** The edges ("from>to") that led to the active states at this step of a run. */
		taken?: ReadonlySet<string>;
		/** The states of the next step of a run, and the edges to them: drawn dashed. */
		next?: ReadonlySet<number>;
		upcoming?: ReadonlySet<string>;
		/** Per-edge display line indices to emphasize in multi-line labels (PDA simulation). */
		takenLines?: ReadonlyMap<string, ReadonlySet<number>>;
		/** The edges ("from>to") that hold a competing transition: a DPDA's dashed edges (T-070). */
		dashed?: ReadonlySet<string>;
		/** The edges ("from>to") of the shown pair other than the selected one (T-070). */
		alsoChosen?: ReadonlySet<string>;
		/** Accessible flag suffix for double-ring states (default: accepting state). */
		acceptingFlag?: MessageKey;
		/** State ids marked as rejecting (Turing machines). */
		rejecting?: ReadonlySet<number>;
		/** Accessible flag suffix for rejecting states (Turing machines). */
		rejectingFlag?: MessageKey;
		interactive?: boolean;
	} = $props();

	const chosen = (edge: { from: number; to: number }) =>
		selectedEdge !== null && selectedEdge.from === edge.from && selectedEdge.to === edge.to;
	/** The same stroke as the selected edge, but never the selected state (T-070). */
	const alsoChosenEdge = (edge: { from: number; to: number }) =>
		alsoChosen.has(`${edge.from}>${edge.to}`);
	const takenLinesAttr = (key: string): string | undefined => {
		const lines = takenLines?.get(key);
		if (!lines || lines.size === 0) return undefined;
		return [...lines].sort((a, b) => a - b).join(',');
	};
	const nameOfId = (id: number) => shapes.states.find((s) => s.id === id)?.name ?? '';

	/** "State q1, start state, accepting state". */
	function nameOf(state: StateShape): string {
		return (
			t('editor.state', { name: state.name }) +
			(shapes.start?.state === state.id ? t('editor.flag_start') : '') +
			(state.accepting ? t(acceptingFlag) : '') +
			(rejecting?.has(state.id) && rejectingFlag ? t(rejectingFlag) : '') +
			(flags.has(state.id) ? t('editor.flag_issue') : '')
		);
	}
</script>

<defs>
	<marker
		id={arrow}
		viewBox="0 0 10 10"
		refX="10"
		refY="5"
		markerWidth="10"
		markerHeight="10"
		markerUnits="userSpaceOnUse"
		orient="auto"
	>
		<path class="arrowhead" d="M0 0L10 5L0 10z" />
	</marker>
</defs>

<g class="lines">
	{#each shapes.edges as edge (`${edge.from}>${edge.to}`)}
		{#if interactive}
			{@const target = overflowTarget(edge.label)}
			<g
				class="edge"
				class:chosen={chosen(edge)}
				class:taken={taken.has(`${edge.from}>${edge.to}`)}
				class:upcoming={upcoming.has(`${edge.from}>${edge.to}`) &&
					!taken.has(`${edge.from}>${edge.to}`)}
				class:dashed={dashed.has(`${edge.from}>${edge.to}`)}
				class:also-chosen={alsoChosenEdge(edge)}
				data-edge="{edge.from}>{edge.to}"
				data-taken={taken.has(`${edge.from}>${edge.to}`) || undefined}
				data-taken-lines={takenLinesAttr(`${edge.from}>${edge.to}`)}
				data-also-chosen={alsoChosenEdge(edge) || undefined}
			>
				<path class="hit" d={edge.path} />
				<rect
					class="hit-label"
					x={edge.label.box.x}
					y={edge.label.box.y}
					width={edge.label.box.width}
					height={edge.label.box.height}
				/>
				{#if target}
					<rect
						class="hit-overflow"
						x={target.x}
						y={target.y}
						width={target.width}
						height={target.height}
						aria-hidden="true"
					/>
				{/if}
				<path class="line" d={edge.path} marker-end="url(#{arrow})" />
			</g>
		{:else}
			<path class="line" d={edge.path} marker-end="url(#{arrow})" />
		{/if}
	{/each}
	{#if shapes.start}
		<path class="start" d={shapes.start.path} />
	{/if}
</g>

<g class="states">
	{#each shapes.states as state (state.id)}
		{#if interactive}
			<g
				class="node"
				class:active={active.has(state.id)}
				data-active={active.has(state.id) || undefined}
				data-state={state.id}
				role="button"
				tabindex="0"
				aria-label={nameOf(state)}
				aria-pressed={selected.has(state.id)}
			>
				{#if state.text.truncated}<title>{state.name}</title>{/if}
				<circle class="focus-ring" cx={state.x} cy={state.y} r={RADIUS + 9} />
				{#if selected.has(state.id)}
					<circle class="selection" cx={state.x} cy={state.y} r={RADIUS + 5} />
				{/if}
				{#if next.has(state.id)}
					<circle class="next" cx={state.x} cy={state.y} r={RADIUS + 6} />
				{/if}
				<circle class="state" cx={state.x} cy={state.y} r={RADIUS} />
				{#if state.accepting}
					<circle class="inner" cx={state.x} cy={state.y} r={INNER_RADIUS} />
				{/if}
				<text class="name" x={state.x} y={state.y} font-size={state.text.fontSize}>
					{state.text.content}
				</text>
				{#if flags.has(state.id)}
					<g class="flag" data-flag={flags.get(state.id)} aria-hidden="true">
						<circle cx={state.x + RADIUS * 0.72} cy={state.y - RADIUS * 0.72} r="9" />
						<text x={state.x + RADIUS * 0.72} y={state.y - RADIUS * 0.72}>!</text>
					</g>
				{/if}
			</g>
		{:else}
			<g>
				{#if state.text.truncated}<title>{state.name}</title>{/if}
				<circle class="state" cx={state.x} cy={state.y} r={RADIUS} />
				{#if state.accepting}
					<circle class="inner" cx={state.x} cy={state.y} r={INNER_RADIUS} />
				{/if}
				<text class="name" x={state.x} y={state.y} font-size={state.text.fontSize}>
					{state.text.content}
				</text>
			</g>
		{/if}
	{/each}
</g>

{#if interactive}
	<g class="edge-buttons">
		{#each shapes.edges as edge (`${edge.from}>${edge.to}`)}
			<g
				class="edge-node"
				data-edge="{edge.from}>{edge.to}"
				role="button"
				tabindex="0"
				aria-label={t('editor.edge', {
					from: nameOfId(edge.from),
					to: nameOfId(edge.to),
					symbols: edge.label.text
				})}
				aria-pressed={chosen(edge)}
			>
				<path class="ring" d={edge.path} />
			</g>
		{/each}
	</g>
{/if}

<g class="labels">
	{#each shapes.edges as edge (`${edge.from}>${edge.to}`)}
		{#if edge.label.lines.length <= 1}
			<text
				class="label"
				class:chosen={chosen(edge)}
				class:also-chosen={alsoChosenEdge(edge)}
				class:taken={taken.has(`${edge.from}>${edge.to}`)}
				x={edge.label.center.x}
				y={edge.label.center.y}
			>
				{edge.label.text}
			</text>
		{:else}
			{@const edgeKey = `${edge.from}>${edge.to}`}
			{@const edgeTakenLines = takenLines?.get(edgeKey)}
			{@const hasTakenLines = edgeTakenLines !== undefined && edgeTakenLines.size > 0}
			<text
				class="label"
				class:chosen={chosen(edge)}
				class:also-chosen={alsoChosenEdge(edge)}
				class:taken={taken.has(edgeKey) && !hasTakenLines}
				x={edge.label.center.x}
				y={edge.label.center.y}
			>
				{#each edge.label.lines as line, i (i)}
					<tspan
						x={edge.label.center.x}
						y={labelLineY(edge.label.box, i)}
						class:overflow-line={edge.label.overflow && i === edge.label.lines.length - 1}
						class:taken={hasTakenLines && edgeTakenLines.has(i)}>{line}</tspan
					>
				{/each}
			</text>
		{/if}
	{/each}
	{#if shapes.start}
		<text class="start-label" x={shapes.start.label.center.x} y={shapes.start.label.center.y}>
			{shapes.start.label.text}
		</text>
	{/if}
</g>

<style>
	.line {
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.start {
		fill: var(--color-surface);
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
	.arrowhead {
		fill: var(--color-neutral-ink);
	}
	.state {
		fill: var(--color-surface);
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.inner {
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	.name,
	.label,
	.start-label {
		text-anchor: middle;
		dominant-baseline: central;
	}
	.name {
		font-family: var(--font-ui);
		font-weight: var(--weight-strong);
		fill: var(--color-ink);
		/* A tap or a click is on the circle, not on the text. */
		pointer-events: none;
	}
	.label {
		font-family: var(--font-mono);
		font-size: var(--text-md);
		fill: var(--color-ink);
		/* A halo in the color of the canvas, so that a line never cuts the text. */
		paint-order: stroke;
		stroke: var(--color-ground);
		stroke-width: 4px;
		stroke-linejoin: round;
		pointer-events: none;
	}
	.overflow-line {
		fill: var(--color-accent-ink);
		text-decoration: underline;
	}
	.start-label {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		fill: var(--color-muted);
		pointer-events: none;
	}

	/* The editor: a state is something to press, and it keeps the touch for itself (no scroll). */
	.node {
		cursor: pointer;
		touch-action: none;
		outline: none;
	}
	/* The mark of a check: small, warm and quiet. It is not part of the picture of the machine. */
	.flag {
		pointer-events: none;
	}
	.flag circle {
		fill: var(--color-warning-tint);
		stroke: var(--color-warning);
		stroke-width: 1.5;
	}
	.flag text {
		text-anchor: middle;
		dominant-baseline: central;
		font-family: var(--font-ui);
		font-size: 12px;
		font-weight: var(--weight-strong);
		fill: var(--color-warning-ink);
	}
	.selection {
		fill: none;
		stroke: var(--color-accent);
		stroke-width: 2;
	}
	.focus-ring {
		fill: none;
		stroke: var(--focus-ring-color);
		stroke-width: var(--focus-ring-width);
		visibility: hidden;
	}
	.node:focus-visible .focus-ring {
		visibility: visible;
	}
	/* The edges of the editor. The invisible lines are what a pointer hits; the circles are above them. */
	.edge {
		cursor: pointer;
	}
	.hit {
		fill: none;
		stroke: transparent;
		stroke-width: 44px;
		/* 44 px on the screen at every zoom. */
		vector-effect: non-scaling-stroke;
		stroke-linecap: round;
		pointer-events: stroke;
	}
	.hit-label {
		fill: transparent;
		pointer-events: all;
	}
	.hit-overflow {
		fill: transparent;
		pointer-events: all;
		cursor: pointer;
	}
	/* A DPDA's competing edges are dashed in the warning colour (T-070): the dash is the sign
	   that is not a colour, the colour is the second. */
	.edge.dashed .line {
		stroke: var(--color-warning);
		stroke-dasharray: 6 4;
	}
	.edge.chosen .line,
	.edge.taken .line,
	.edge.also-chosen .line {
		stroke: var(--color-accent);
		stroke-width: 3;
	}
	/* A competing edge that is selected, or the second edge of the shown pair, keeps its dash and
	   takes the accent stroke: the selection must not hide the fault. */
	.edge.dashed.chosen .line,
	.edge.dashed.also-chosen .line {
		stroke-dasharray: 6 4;
	}
	.label.chosen,
	.label.taken,
	.label.also-chosen,
	.label tspan.taken {
		fill: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	/* The next step of a run: a dashed accent ring and a dashed edge (the dash is the sign that is
	   not a colour), lighter than the step that is shown. */
	.next {
		fill: none;
		stroke: var(--color-accent);
		stroke-width: 2;
		stroke-dasharray: 5 4;
	}
	.edge.upcoming .line {
		stroke: var(--color-accent);
		stroke-width: 2;
		stroke-dasharray: 6 4;
	}
	/* A run: the active states are filled and drawn with a thick line (not by color alone). */
	.node.active .state {
		fill: var(--color-accent-tint);
		stroke: var(--color-accent);
		stroke-width: 3.5;
	}
	.node.active .inner {
		stroke: var(--color-accent);
	}
	.edge-node {
		outline: none;
		pointer-events: none;
	}
	.ring {
		fill: none;
		stroke: var(--focus-ring-color);
		stroke-width: calc(var(--focus-ring-width) * 2);
		visibility: hidden;
	}
	.edge-node:focus-visible .ring {
		visibility: visible;
	}
	.node[aria-pressed='true'] .state {
		fill: var(--color-accent-tint);
	}
</style>
