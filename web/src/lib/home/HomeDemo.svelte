<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.svelte.ts';
	import ToolIcon from '#lib/editor/ToolIcon.svelte';

	// The live demo of the home page: a small copy of the Sandbox that runs a DFSM of its own. It
	// never starts the engine, so the home page loads no worker and no WASM.
	// The demo machine: a DFSM over {0, 1} that accepts the strings that end with 10 (the solution of
	// the question berakhiran-10, drawn by hand). The card is a small copy of the Sandbox: the canvas
	// with its tool bar, and the tab Simulasi with the same controls and the same computation rows.
	type Q = 'q0' | 'q1' | 'q2';
	const DELTA: Record<Q, Record<string, Q>> = {
		q0: { 0: 'q0', 1: 'q1' },
		q1: { 0: 'q2', 1: 'q1' },
		q2: { 0: 'q0', 1: 'q1' }
	};
	const START: Q = 'q0';
	const ACCEPTING: Q = 'q2';
	const STATES: { id: Q; x: number }[] = [
		{ id: 'q0', x: 110 },
		{ id: 'q1', x: 250 },
		{ id: 'q2', x: 390 }
	];
	const STATE_Y = 130;
	const EDGES = [
		{ key: 'q0-0', d: 'M98 107C82 56 138 56 122 107', lx: 110, ly: 58, on: '0' },
		{ key: 'q0-1', d: 'M136 130H224', lx: 180, ly: 130, on: '1' },
		{ key: 'q1-1', d: 'M238 107C222 56 278 56 262 107', lx: 250, ly: 58, on: '1' },
		{ key: 'q1-0', d: 'M272 116Q320 90 368 116', lx: 320, ly: 103, on: '0' },
		{ key: 'q2-1', d: 'M368 144Q320 170 272 144', lx: 320, ly: 157, on: '1' },
		{ key: 'q2-0', d: 'M378 153Q250 250 124 152', lx: 250, ly: 202, on: '0' }
	];
	const TABS = [
		'panel.tab_simulation',
		'panel.tab_table',
		'panel.tab_definition',
		'panel.tab_conversion'
	] as const;
	const PRESETS = ['0110', '1010', '101', '100', ''];
	const MAX = 12;
	const clean = (s: string) => s.replace(/[^01]/g, '').slice(0, MAX);

	let input = $state('0110');
	const word = $derived(clean(input));
	// path[k] is the state after k symbols; the run is only a position in it.
	const path = $derived.by(() => {
		const states: Q[] = [START];
		for (const a of word) {
			const from = states[states.length - 1] ?? START;
			states.push(DELTA[from][a] ?? from);
		}
		return states;
	});
	let pos = $state(0);
	let started = $state(false);
	let playing = $state(false);
	let timer: ReturnType<typeof setInterval> | undefined;
	let autoPlayTimer: ReturnType<typeof setTimeout> | undefined;
	let reduce = false;

	const current = $derived(path[pos] ?? START);
	const finished = $derived(started && pos >= word.length);
	const accepted = $derived(current === ACCEPTING);
	const taken = $derived(pos > 0 ? `${path[pos - 1]}-${word.charAt(pos - 1)}` : null);
	const rows = $derived(
		Array.from({ length: pos }, (_, k) => `${path[k]} –${word.charAt(k)}→ ${path[k + 1]}`)
	);

	// The computation list scrolls inside a fixed height; it keeps the last step in view.
	let rowsBox = $state<HTMLDivElement>();
	$effect(() => {
		if (rows.length > 0 && rowsBox) rowsBox.scrollTop = rowsBox.scrollHeight;
	});
	// A long string stays on one line that scrolls sideways; the symbol being read stays in view.
	let symbolsBox = $state<HTMLDivElement>();
	$effect(() => {
		const box = symbolsBox;
		const chip = box?.querySelectorAll('li')[Math.max(0, pos - 1)];
		if (!box || !chip) return;
		const left = chip.offsetLeft - box.offsetLeft;
		if (left < box.scrollLeft) box.scrollLeft = left;
		else if (left + chip.offsetWidth > box.scrollLeft + box.clientWidth)
			box.scrollLeft = left + chip.offsetWidth - box.clientWidth;
	});

	const circles: Partial<Record<Q, SVGCircleElement>> = $state({});
	let stage: HTMLDivElement;
	let field: HTMLCanvasElement;
	let demo: HTMLDivElement;
	let pulse: (from: Element | undefined) => void = () => {};

	function stop() {
		clearTimeout(autoPlayTimer);
		autoPlayTimer = undefined;
		clearInterval(timer);
		timer = undefined;
		playing = false;
	}
	function toStart() {
		stop();
		pos = 0;
		started = false;
	}
	function advance() {
		started = true;
		if (pos < word.length) pos += 1;
		pulse(circles[path[pos] ?? START]);
		if (pos >= word.length) stop();
	}
	function back() {
		stop();
		if (pos > 0) pos -= 1;
		pulse(circles[path[pos] ?? START]);
	}
	function forward() {
		stop();
		advance();
	}
	function play() {
		if (playing) return stop();
		if (finished) pos = 0;
		started = true;
		pulse(circles[path[pos] ?? START]);
		if (pos >= word.length) return;
		playing = true;
		timer = setInterval(advance, reduce ? 250 : 700);
	}
	function choose(s: string) {
		input = s;
		toStart();
		play();
	}
	function onInput(event: Event & { currentTarget: HTMLInputElement }) {
		const value = clean(event.currentTarget.value);
		event.currentTarget.value = value;
		input = value;
		toStart();
	}

	// The ASCII field behind the demo: drifting glyphs, and a ring that runs out from the active
	// state at each step. One loop, about 22 frames a second, paused when the panel is off screen.
	function startField() {
		const ctx = field.getContext('2d');
		if (!ctx) return () => {};
		const RAMP = ' .·:-=+01δq';
		const CW = 11;
		const CH = 16;
		const glyph = getComputedStyle(stage).getPropertyValue('--color-field-dot').trim();
		const font = getComputedStyle(stage).getPropertyValue('--font-notation').trim();
		const rings: { x: number; y: number; t: number }[] = [];
		let w = 0;
		let h = 0;
		let cols = 0;
		let rows = 0;
		let visible = true;
		let frame = 0;
		let last = 0;

		function draw(time: number) {
			ctx!.clearRect(0, 0, w, h);
			const bx = 0.5 + 0.32 * Math.sin(time * 0.13);
			const by = 0.45 + 0.25 * Math.cos(time * 0.11);
			for (let r = 0; r < rows; r++) {
				const y = r * CH + CH / 2;
				const ny = r / rows;
				for (let c = 0; c < cols; c++) {
					const x = c * CW + CW / 2;
					const nx = c / cols;
					let v =
						Math.sin(c * 0.085 + time * 0.55) * Math.cos(r * 0.14 - time * 0.38) +
						Math.sin(c * 0.035 + r * 0.07 + time * 0.27) +
						1.3 * Math.exp(-((nx - bx) ** 2) * 7 - (ny - by) ** 2 * 9);
					const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
					v += (hash - Math.floor(hash) - 0.5) * 0.9;
					for (const ring of rings) {
						const age = time - ring.t;
						const d = Math.hypot(x - ring.x, y - ring.y) - age * 520;
						v += 1.6 * Math.exp(-((d / 34) ** 2)) * Math.max(0, 1 - age / 1.5);
					}
					let n = (v + 2) / 4.6;
					if (n < 0.2) continue;
					if (n > 1) n = 1;
					ctx!.globalAlpha = 0.1 + n * 0.55;
					ctx!.fillText(RAMP.charAt(Math.min(RAMP.length - 1, Math.floor(n * RAMP.length))), x, y);
				}
			}
		}
		function size() {
			const dpr = Math.min(devicePixelRatio || 1, 2);
			w = stage.clientWidth;
			h = stage.clientHeight;
			field.width = w * dpr;
			field.height = h * dpr;
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx!.font = `500 12px ${font}`;
			ctx!.textAlign = 'center';
			ctx!.textBaseline = 'middle';
			ctx!.fillStyle = glyph;
			cols = Math.ceil(w / CW);
			rows = Math.ceil(h / CH);
			if (reduce) draw(8);
		}
		function loop(ms: number) {
			frame = requestAnimationFrame(loop);
			if (!visible || ms - last < 45) return;
			last = ms;
			const time = ms / 1000;
			while (rings.length && time - (rings[0]?.t ?? time) > 1.6) rings.shift();
			draw(time);
		}

		const resizes = new ResizeObserver(size);
		resizes.observe(stage);
		const sight = new IntersectionObserver((e) => (visible = e[0]?.isIntersecting ?? true));
		sight.observe(stage);
		document.fonts?.ready.then(size);
		if (!reduce) frame = requestAnimationFrame(loop);
		pulse = (from) => {
			if (reduce || !from) return;
			const a = from.getBoundingClientRect();
			const b = stage.getBoundingClientRect();
			rings.push({
				x: a.left + a.width / 2 - b.left,
				y: a.top + a.height / 2 - b.top,
				t: performance.now() / 1000
			});
		};
		return () => {
			cancelAnimationFrame(frame);
			resizes.disconnect();
			sight.disconnect();
		};
	}

	onMount(() => {
		reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let stopField = () => {};
		const startLater = setTimeout(() => {
			stopField = startField();
		}, 150);
		// One orchestrated moment: the first time the demo comes into view, it runs 0110.
		const once = new IntersectionObserver(
			(e) => {
				if (!e[0]?.isIntersecting) return;
				once.disconnect();
				if (!started && !playing) {
					autoPlayTimer = setTimeout(
						() => {
							autoPlayTimer = undefined;
							if (!started && !playing) play();
						},
						reduce ? 0 : 600
					);
				}
			},
			{ threshold: 0.45 }
		);
		once.observe(demo);
		return () => {
			clearTimeout(startLater);
			stopField();
			once.disconnect();
			stop();
		};
	});
</script>

<div class="stage" id="demo" bind:this={stage}>
	<canvas bind:this={field} aria-hidden="true"></canvas>

	<div class="demo" bind:this={demo}>
		<div class="demo-top">
			<div>
				<h2>{t('home.demo_title')}</h2>
				<p class="count">{t('editor.count', { count: STATES.length })}</p>
			</div>
			<span class="kind">{t('home.demo_kind')}</span>
		</div>

		<div class="workspace">
			<div class="canvas">
				<svg class="diagram" viewBox="0 0 460 232" role="img" aria-label={t('home.demo_diagram')}>
					<defs>
						<marker
							id="home-arrow"
							class="arrow"
							viewBox="0 0 10 10"
							refX="9"
							refY="5"
							markerWidth="10"
							markerHeight="10"
							markerUnits="userSpaceOnUse"
							orient="auto-start-reverse"><path d="M0 1 9 5 0 9z" /></marker
						>
						<marker
							id="home-arrow-on"
							class="arrow on"
							viewBox="0 0 10 10"
							refX="9"
							refY="5"
							markerWidth="12"
							markerHeight="12"
							markerUnits="userSpaceOnUse"
							orient="auto-start-reverse"><path d="M0 1 9 5 0 9z" /></marker
						>
					</defs>
					<text class="start-label" x="38" y={STATE_Y}>{t('diagram.start')}</text>
					<path class="start" d="M58 {STATE_Y - 13}L84 {STATE_Y}L58 {STATE_Y + 13}Z" />
					{#each EDGES as e (e.key)}
						<path
							class="edge"
							class:taken={taken === e.key}
							d={e.d}
							marker-end={taken === e.key ? 'url(#home-arrow-on)' : 'url(#home-arrow)'}
						/>
					{/each}
					{#each EDGES as e (e.key)}
						<text class="label" class:taken={taken === e.key} x={e.lx} y={e.ly}>{e.on}</text>
					{/each}
					{#each STATES as s (s.id)}
						<g class="state" class:active={started && s.id === current}>
							<circle bind:this={circles[s.id]} class="ring" cx={s.x} cy={STATE_Y} r="26" />
							{#if s.id === ACCEPTING}<circle class="inner" cx={s.x} cy={STATE_Y} r="21" />{/if}
							<text class="name" x={s.x} y={STATE_Y}>{s.id}</text>
						</g>
					{/each}
				</svg>

				<!-- The tool bar of the Sandbox, as a picture: the demo machine is not edited here. -->
				<div class="toolbar" aria-hidden="true">
					<span class="tool on"><ToolIcon name="select" /></span>
					<span class="tool"><ToolIcon name="state" /></span>
					<span class="tool"><ToolIcon name="transition" /></span>
					<span class="tool"><ToolIcon name="delete" /></span>
					<span class="gap"></span>
					<span class="tool"><ToolIcon name="undo" /></span>
					<span class="tool"><ToolIcon name="redo" /></span>
				</div>
			</div>

			<div class="panel">
				<div class="tabs" aria-hidden="true">
					{#each TABS as tab, k (tab)}
						<span class:on={k === 0}>{t(tab)}</span>
					{/each}
				</div>

				<form
					class="sim"
					onsubmit={(e) => {
						e.preventDefault();
						play();
					}}
				>
					<label for="home-string">{t('run.input_label')}</label>
					<input
						id="home-string"
						type="text"
						value={input}
						oninput={onInput}
						inputmode="numeric"
						autocomplete="off"
						autocapitalize="off"
						spellcheck="false"
						enterkeyhint="go"
						maxlength={MAX}
						aria-describedby="home-hint"
					/>
					<p id="home-hint" class="hint">{t('run.input_hint')}</p>

					<!-- The row keeps its height for ε too, so the card does not move. -->
					<div class="chips-row">
						{#if word.length > 0}
							<!-- svelte-ignore a11y_no_noninteractive_tabindex (a region that scrolls must take the keyboard: axe scrollable-region-focusable) -->
							<div
								class="symbols-box"
								bind:this={symbolsBox}
								role="region"
								aria-label={t('run.symbols')}
								tabindex="0"
							>
								<ol class="symbols">
									{#each word as symbol, k (k)}
										<li
											class:current={started && k + 1 === pos}
											aria-current={started && k + 1 === pos ? 'step' : undefined}
										>
											{symbol}
										</li>
									{/each}
								</ol>
							</div>
							<p class="progress">
								{t('run.progress', { position: pos, total: word.length })}
							</p>
						{/if}
					</div>

					<div class="controls">
						<button
							type="button"
							class="icon"
							aria-label={t('run.to_start')}
							disabled={!started}
							onclick={toStart}
						>
							<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M6 5v14M19 5L9 12l10 7z" />
							</svg>
						</button>
						<button
							type="button"
							class="icon"
							aria-label={t('run.step_back')}
							disabled={pos === 0}
							onclick={back}
						>
							<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M16 5L7 12l9 7z" />
							</svg>
						</button>
						<button type="submit" class="go">
							{playing ? t('run.pause') : t('run.go')}
						</button>
						<button
							type="button"
							class="icon"
							aria-label={t('run.step_forward')}
							disabled={finished}
							onclick={forward}
						>
							<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M8 5l9 7-9 7z" />
							</svg>
						</button>
					</div>
				</form>

				<!-- The verdict has its place before the run ends, so the card does not grow when it comes. -->
				<div class="verdict-slot" aria-live="polite">
					{#if finished}
						<div class="verdict" class:accepted>
							<p class="title">{accepted ? t('run.accepted') : t('run.rejected')}</p>
							{#if !accepted}<p>{t('run.rejected_end')}</p>{/if}
						</div>
					{/if}
				</div>

				<div class="computation">
					<div class="heading">
						<h3>{t('run.computation')}</h3>
						{#if pos > 0}
							<p class="hint">
								{t('run.step_of', { position: pos, total: word.length })}
							</p>
						{/if}
					</div>
					<!-- A fixed height that scrolls and follows the last step: a long string does not
						 stretch the card. It takes the keyboard, so it can be scrolled without a mouse. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex (a region that scrolls must take the keyboard: axe scrollable-region-focusable) -->
					<div
						class="rows-box"
						bind:this={rowsBox}
						role="region"
						aria-label={t('run.computation')}
						tabindex="0"
					>
						{#if rows.length === 0}
							<p class="hint">{t('run.nothing_read')}</p>
						{:else}
							<ol class="rows">
								{#each rows as row, k (k)}
									<li class:current={k === rows.length - 1}>{row}</li>
								{/each}
							</ol>
						{/if}
					</div>
				</div>
			</div>
		</div>
	</div>

	<div class="presets" role="group" aria-label={t('home.demo_examples')}>
		{#each PRESETS as s (s)}
			<button type="button" class="chip" aria-pressed={word === s} onclick={() => choose(s)}
				>{s === '' ? 'ε' : s}</button
			>
		{/each}
	</div>

	<p class="caption" id="home-caption">
		{t('home.demo_caption')}
		<a href={resolve('/soal/[id]', { id: 'berakhiran-10' })}>
			{t('home.demo_link')}
			<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"
				><path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" /></svg
			>
		</a>
	</p>
</div>

<style>
	/* The stage: flat, the ground of the editor, with the ASCII field drawn faintly over it. Each
	   step of the run sends a ring through the glyphs. */
	.stage {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		padding: clamp(var(--space-4), 4vw, var(--space-10)) clamp(var(--space-3), 4vw, var(--space-10))
			clamp(var(--space-4), 3vw, var(--space-6));
		scroll-margin-top: var(--space-6);
		background: var(--color-ground);
	}
	.stage canvas {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
	}
	.caption {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		margin: var(--space-6) 0 0;
		font-size: var(--text-base);
		color: var(--color-muted);
	}
	.caption a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--target-min);
		color: var(--color-accent);
		font-weight: var(--weight-strong);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.caption a:hover {
		text-decoration-thickness: 2px;
	}
	.caption svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* The demo card: a small Sandbox. The canvas, the diagram, the tool bar and the tab Simulasi copy
	   the styles of the editor (EditorCanvas, DiagramDrawing, ToolRail, SidePanel, RunPanel), so the
	   picture on the home page is the interface a student then opens. */
	.demo {
		max-width: 60rem;
		margin-inline: auto;
		overflow: hidden;
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		box-shadow: var(--shadow-window);
		font-family: var(--font-body);
		font-size: var(--text-base);
		text-align: left;
	}
	.demo p,
	.demo h3 {
		margin: 0;
	}
	.demo-top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--color-border);
	}
	.demo-top h2 {
		margin: 0;
		font: var(--weight-strong) var(--text-base) / var(--leading-tight) var(--font-body);
	}
	.count {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.kind {
		padding: 2px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(17rem, 20rem);
	}

	/* The canvas */
	.canvas {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 24rem;
		padding: var(--space-4) var(--space-4) 5rem;
		background-color: var(--color-ground);
		background-image: radial-gradient(var(--color-canvas-dot) 1px, transparent 1px);
		background-size: 20px 20px;
	}
	.diagram {
		display: block;
		width: 100%;
		height: auto;
		max-height: 17rem;
	}
	.edge,
	.start {
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
		transition:
			stroke var(--duration-base) var(--ease-standard),
			stroke-width var(--duration-base) var(--ease-standard);
	}
	.edge {
		fill: none;
	}
	.start {
		fill: var(--color-surface);
		stroke-linejoin: round;
	}
	.edge.taken {
		stroke: var(--color-accent);
		stroke-width: 3;
	}
	.arrow path {
		fill: var(--color-neutral-ink);
	}
	.arrow.on path {
		fill: var(--color-accent);
	}
	.label,
	text.name,
	.start-label {
		text-anchor: middle;
		dominant-baseline: central;
	}
	.label {
		font-family: var(--font-notation);
		font-size: var(--text-md);
		fill: var(--color-ink);
		/* A halo in the color of the canvas, so that a line never cuts the text. */
		paint-order: stroke;
		stroke: var(--color-ground);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
	.label.taken {
		fill: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.start-label {
		font-family: var(--font-body);
		font-size: var(--text-xs);
		fill: var(--color-muted);
	}
	.state .ring {
		fill: var(--color-surface);
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
		transition:
			fill var(--duration-base) var(--ease-standard),
			stroke var(--duration-base) var(--ease-standard),
			stroke-width var(--duration-base) var(--ease-standard);
	}
	.state .inner {
		fill: none;
		stroke: var(--color-neutral-ink);
		stroke-width: 1.5;
	}
	text.name {
		font-family: var(--font-body);
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
		fill: var(--color-ink);
	}
	/* The active state is filled and drawn with a thick line (not by color alone). */
	.state.active .ring {
		fill: var(--color-accent-tint);
		stroke: var(--color-accent);
		stroke-width: 3.5;
	}
	.state.active .inner {
		stroke: var(--color-accent);
	}
	.toolbar {
		position: absolute;
		bottom: var(--space-4);
		left: 50%;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1-5);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		box-shadow: var(--shadow-popover);
		color: var(--color-ink);
		transform: translateX(-50%);
	}
	.tool {
		display: grid;
		place-items: center;
		width: var(--target-min);
		height: var(--target-min);
		border-radius: var(--radius-lg);
	}
	.tool.on {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.toolbar .gap {
		width: 1px;
		height: calc(var(--target-min) * 0.6);
		margin: 0 var(--space-1);
		background: var(--color-border);
	}

	/* The side panel, open on the tab Simulasi */
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		border-left: 1px solid var(--color-border);
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tabs span {
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min);
		padding: 0 var(--space-2);
		border-radius: var(--radius-lg);
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.tabs span.on {
		background: var(--color-ink);
		color: var(--color-on-ink);
		font-weight: var(--weight-strong);
	}
	.sim {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.sim label {
		font-weight: var(--weight-strong);
	}
	.sim input {
		min-height: var(--target-min);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		color: var(--color-ink);
		font-family: var(--font-notation);
		font-size: var(--text-md);
	}
	.hint {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.chips-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.symbols {
		display: flex;
		flex-wrap: nowrap;
		width: max-content;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.symbols li {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 2.25rem;
		min-height: 2.25rem;
		padding: 0 var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font-family: var(--font-notation);
		font-size: var(--text-md);
	}
	.symbols li.current {
		border: 2px solid var(--color-accent);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
		font-weight: var(--weight-strong);
	}
	.progress {
		flex: none;
		color: var(--color-muted);
		font-size: var(--text-sm);
		white-space: nowrap;
	}
	.controls {
		display: grid;
		grid-template-columns: auto auto 1fr auto;
		gap: var(--space-2);
	}
	.controls button {
		min-height: var(--target-min);
		border-radius: var(--radius-lg);
		font: inherit;
		cursor: pointer;
	}
	.controls button:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.controls .icon {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: var(--target-min);
		padding: 0;
		border: 1px solid var(--color-border-strong);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.controls .icon svg {
		fill: currentColor;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.controls .go {
		border: 0;
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}
	.demo button:focus-visible,
	.demo input:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	/* A rejection is not an error: it is calm, in neutral colors. */
	.verdict {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
	}
	.verdict.accepted {
		background: var(--color-success-tint);
		color: var(--color-success-ink);
	}
	.verdict .title {
		font-weight: var(--weight-strong);
	}
	.verdict p:not(.title) {
		font-size: var(--text-sm);
	}
	.computation {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.computation h3 {
		font-size: var(--text-base);
	}
	.heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.chips-row {
		min-height: 2.25rem;
	}
	.symbols-box {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
		border-radius: var(--radius-md);
	}
	.symbols-box::-webkit-scrollbar {
		display: none;
	}
	.symbols-box:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	/* Room for the tallest verdict (a title and one line), there before the verdict comes. */
	.verdict-slot {
		min-height: 3.75rem;
	}
	/* Four rows show; the rest scroll. */
	.rows-box {
		height: 7.75rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		border-radius: var(--radius-md);
	}
	.rows-box:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-family: var(--font-notation);
		font-size: var(--text-sm);
	}
	.rows li {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-md);
		color: var(--color-muted);
	}
	.rows li.current {
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}

	/* The sample strings, under the card */
	.presets {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
		margin-top: var(--space-6);
	}
	.chip {
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0 var(--space-4);
		border: 1px solid var(--color-border-strong);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-ink);
		font: var(--text-sm) var(--font-notation);
		cursor: pointer;
		transition:
			background var(--duration-base) var(--ease-standard),
			color var(--duration-base) var(--ease-standard);
	}
	.chip:hover {
		border-color: var(--color-ink);
	}
	.chip[aria-pressed='true'] {
		border-color: var(--color-ink);
		background: var(--color-ink);
		color: var(--color-on-ink);
	}
	/* A phone keeps the five strings on one row: ε alone on a second row reads as a stray button. */
	@media (max-width: 30rem) {
		.presets {
			gap: var(--space-1-5);
		}
		.chip {
			padding: 0 var(--space-3);
		}
	}

	@media (max-width: 52rem) {
		.workspace {
			grid-template-columns: minmax(0, 1fr);
		}
		.canvas {
			min-height: 0;
			padding: var(--space-2) var(--space-2) 4.25rem;
		}
		.panel {
			border-top: 1px solid var(--color-border);
			border-left: 0;
		}
	}
	@media (max-width: 26rem) {
		.toolbar .gap,
		.toolbar .gap ~ .tool {
			display: none;
		}
	}
	@media (max-width: 42.5rem) {
		.stage {
			border-radius: 1.25rem;
		}
	}
</style>
