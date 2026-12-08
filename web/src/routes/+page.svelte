<script lang="ts">
	import { onMount } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import ToolIcon from '#lib/editor/ToolIcon.svelte';

	const localeTag = $derived(ogLocale(getLocale()));

	// The home page never starts the engine: the demo below is a few lines of its own, so the page
	// loads no worker and no WASM. The engine version and its notice are on /tentang.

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

	const circles: Partial<Record<Q, SVGCircleElement>> = {};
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

	// The conversions of the Sandbox, each with the notation a student knows it by.
	const OPS = [
		{ key: 'home.op_subset', math: 'N → D' },
		{ key: 'home.op_minimize', math: 'min(M)' },
		{ key: 'home.op_complement', math: 'Σ* − L' },
		{ key: 'home.op_combine', math: 'L₁ ∪ L₂' },
		{ key: 'home.op_regex', math: 'r → M' },
		{ key: 'home.op_eliminate', math: 'M → r' }
	] as const;
	// The sample feedback: a student's machine for "ends with 10" with δ(q2, 1) = q0 instead of q1.
	// The strings are the shortest ones that it gets wrong, worked out from that machine.
	const WRONG = ['1010', '01010', '11010', '001010'];
	const SAMPLE_TRACE = ['δ(q0, 1) = q1', 'δ(q1, 0) = q2', 'δ(q2, 1) = q0', 'δ(q0, 0) = q0'];
	const SAMPLE_WRONG_STEP = 2;
	// The three members of STUROTECH; a member without a photo would be a grey circle. The faces are
	// decoration: the pill's text says who built Tebea.
	const TEAM: { id: string; photo?: string }[] = [
		{ id: 'aldebaran', photo: asset('team/aldebaran.webp') },
		{ id: 'zhillan', photo: asset('team/zhillan.webp') },
		{ id: 'rebecca', photo: asset('team/rebecca.webp') }
	];
	const PROOF = [
		{ title: 'home.proof_login', body: 'home.proof_login_body' },
		{ title: 'home.proof_check', body: 'home.proof_check_body' },
		{ title: 'home.proof_device', body: 'home.proof_device_body' },
		{ title: 'home.proof_course', body: 'home.proof_course_body' }
	] as const;

	// The ASCII field behind the demo: drifting glyphs, and a ring that runs out from the active
	// state at each step. One loop, about 22 frames a second, paused when the panel is off screen.
	function startField() {
		const ctx = field.getContext('2d');
		if (!ctx) return () => {};
		const RAMP = ' .·:-=+01δq';
		const CW = 11;
		const CH = 16;
		const glyph = getComputedStyle(stage).getPropertyValue('--color-stage-glyph').trim();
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
					ctx!.globalAlpha = 0.12 + n * 0.75;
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

<svelte:head>
	<title>{t('app.name')}</title>
	<meta name="description" content={t('home.description')} />
	<meta property="og:title" content={t('app.name')} />
	<meta property="og:description" content={t('home.description')} />
	<meta property="og:type" content={OG_TYPE_WEBSITE} />
	<meta property="og:locale" content={localeTag} />
</svelte:head>

<div class="home">
	<section class="wrap hero" aria-labelledby="home-title">
		<p class="team">
			<span class="faces" aria-hidden="true">
				{#each TEAM as member (member.id)}
					{#if member.photo}
						<img
							class="face"
							src={member.photo}
							alt=""
							width="96"
							height="96"
							decoding="async"
							fetchpriority="low"
						/>
					{:else}
						<span class="face"></span>
					{/if}
				{/each}
			</span>
			<span>{t('home.built_by', { team: 'STUROTECH' })}</span>
		</p>
		<h1 id="home-title">{t('home.title')} <span>{t('home.title_2')}</span></h1>
		<p class="lead">{t('home.lead')}</p>
		<div class="ctas">
			<a class="btn solid" href={resolve('/mulai')}>{t('home.cta_start')}</a>
			<a class="btn line" href={resolve('/sandbox')}>{t('home.cta_sandbox')}</a>
		</div>

		<div class="stage" id="demo" bind:this={stage}>
			<canvas bind:this={field} aria-hidden="true"></canvas>
			<div class="vignette" aria-hidden="true"></div>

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
						<svg
							class="diagram"
							viewBox="0 0 460 232"
							role="img"
							aria-label={t('home.demo_diagram')}
						>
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

		<div class="ops">
			<p>{t('home.ops_intro')}</p>
			<ul>
				{#each OPS as op (op.key)}
					<li><span class="math">{op.math}</span>{t(op.key)}</li>
				{/each}
			</ul>
		</div>
	</section>

	<section class="wrap why" aria-labelledby="home-statement">
		<h2 class="statement" id="home-statement">
			{t('home.statement_1')}
			<span>{t('home.statement_2')}</span>
			{t('home.statement_3')}
			<span>{t('home.statement_4')}</span>
		</h2>

		<article class="feedback" aria-label={t('home.fb_label')}>
			<p class="fb-question">{t('home.fb_question')}</p>
			<p class="fb-valid">
				<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
					<path d="m3.5 8.5 3 3 6-7" />
				</svg>
				{t('feedback.structure_valid')}
				{t('feedback.structure_valid_complete', { symbols: '0, 1' })}
			</p>
			<p class="fb-verdict">{t('home.fb_verdict')}</p>
			<div class="fb-lists">
				<div>
					<h3>{t('feedback.list_rejected')}</h3>
					<div class="fb-chips">
						{#each WRONG as w (w)}<code>{w}</code>{/each}
					</div>
				</div>
				<div>
					<h3>{t('feedback.list_accepted')}</h3>
					<p>{t('feedback.list_none')}</p>
				</div>
			</div>
			<div class="fb-computation">
				<h3>{t('feedback.computation_heading', { string: '1010' })}</h3>
				<ol>
					{#each SAMPLE_TRACE as line, k (k)}
						<li class:here={k === SAMPLE_WRONG_STEP}>
							<span>{line}</span>
							{#if k === SAMPLE_WRONG_STEP}
								<span class="here-mark">
									<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"
										><path d="M13 8H3.5M7 4.5 3.5 8 7 11.5" /></svg
									>
									{t('feedback.here')}
								</span>
							{/if}
						</li>
					{/each}
					<li class="stops">{t('home.fb_stops', { state: 'q0' })}</li>
				</ol>
				<p class="ask">{t('feedback.guide_end', { string: '1010', states: 'q0' })}</p>
			</div>
		</article>
		<p class="fb-note">{t('home.fb_note')}</p>
	</section>

	<section class="wrap proof" aria-labelledby="home-proof">
		<h2 class="sr-only" id="home-proof">{t('home.proof_heading')}</h2>
		<ul>
			{#each PROOF as item (item.title)}
				<li>
					<h3>{t(item.title)}</h3>
					<p>{t(item.body)}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="wrap outro" aria-labelledby="home-outro">
		<div class="bar">
			<svg viewBox="0 0 96 36" aria-hidden="true">
				<circle cx="14" cy="18" r="11" />
				<circle cx="48" cy="18" r="11" />
				<circle cx="82" cy="18" r="11" />
				<circle cx="82" cy="18" r="7.5" />
				<path d="M25 18h10.5M59 18h10.5" />
			</svg>
			<p id="home-outro">{t('home.outro')}</p>
			<a
				class="btn"
				href="https://github.com/AldebaranHere/tebea"
				target="_blank"
				rel="noopener noreferrer">{t('home.outro_cta')}</a
			>
		</div>
	</section>
</div>

<style>
	/*
	 * VOICE   calm and exact, the tone of a good teaching assistant
	 * IDEA    the tape of a machine: a string read one symbol at a time, every step visible
	 * PICTURE a cobalt field of drifting 0/1/δ glyphs; a real DFSM runs on top, each step sends a ring through it
	 * TYPE    Space Grotesk for display, Inter for reading, IBM Plex Mono for notation only
	 */
	.home {
		font-family: var(--font-body);
		font-size: var(--text-md);
		line-height: var(--leading-normal);
		color: var(--color-ink);
	}
	.wrap {
		width: min(72rem, 100% - 2 * max(5vw, var(--space-4)));
		margin-inline: auto;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--target-min);
		padding: 0 var(--space-6);
		border-radius: var(--radius-pill);
		border: 1px solid transparent;
		font: var(--weight-strong) var(--text-base) / 1 var(--font-body);
		text-decoration: none;
		cursor: pointer;
		transition:
			background var(--duration-base) var(--ease-standard),
			border-color var(--duration-base) var(--ease-standard),
			color var(--duration-base) var(--ease-standard);
	}
	.btn.solid {
		background: var(--color-ink);
		color: var(--color-on-ink);
	}
	.btn.solid:hover:not(:disabled) {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
	.btn.line {
		border-color: var(--color-border-strong);
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.btn.line:hover {
		border-color: var(--color-ink);
	}
	.btn:disabled {
		cursor: default;
		opacity: 0.45;
	}

	/* Hero */
	.hero {
		padding-top: clamp(var(--space-10), 7vw, 5.5rem);
		text-align: center;
	}
	/* Who made it: a pill with the team's faces overlapping on its left. */
	.team {
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		margin: 0 0 var(--space-6);
		padding: var(--space-1) var(--space-4) var(--space-1) var(--space-1);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-neutral-ink);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.faces {
		display: flex;
	}
	.face {
		width: 1.75rem;
		height: 1.75rem;
		border: 2px solid var(--color-surface);
		border-radius: 50%;
		background: var(--color-border);
		object-fit: cover;
	}
	.face + .face {
		margin-left: calc(-1 * var(--space-2));
	}
	h1 {
		max-width: 28ch;
		margin: 0 auto;
		font: 700 clamp(2.625rem, 6.2vw, 4.5rem) / 1.04 var(--font-display);
		letter-spacing: -0.025em;
		text-wrap: balance;
	}
	/* The full name of Tebea, in two lines: the line breaks after "dan". */
	h1 span {
		display: block;
	}
	.lead {
		max-width: 38rem;
		margin: var(--space-6) auto 0;
		font-size: 1.125rem;
		line-height: 1.55;
		color: var(--color-muted);
		text-wrap: pretty;
	}
	.ctas {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
		margin-top: var(--space-8);
	}

	.stage {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		margin-top: clamp(var(--space-10), 6vw, var(--space-16));
		padding: clamp(var(--space-4), 6vw, 4.5rem) clamp(var(--space-3), 5vw, var(--space-16))
			clamp(var(--space-5), 4vw, var(--space-10));
		border-radius: var(--radius-stage);
		scroll-margin-top: var(--space-6);
		background: linear-gradient(
			to bottom,
			var(--color-stage-bright) 0%,
			var(--color-stage) 38%,
			var(--color-stage-dusk) 68%,
			var(--color-stage-deep) 100%
		);
	}
	/* The clouds: soft lit masses across the top, a warm saffron light breaking through on the right,
	   blurred so they read as vapour, not shapes. They drift slowly. */
	.stage::before {
		content: '';
		position: absolute;
		inset: -12%;
		z-index: -2;
		background:
			radial-gradient(26% 22% at 22% 14%, var(--color-stage-ice) 0%, transparent 70%),
			radial-gradient(34% 30% at 36% 22%, var(--color-stage-mist) 0%, transparent 72%),
			radial-gradient(30% 26% at 60% 10%, var(--color-stage-sky) 0%, transparent 70%),
			radial-gradient(22% 20% at 82% 20%, var(--color-stage-haze) 0%, transparent 70%),
			radial-gradient(30% 32% at 90% 30%, var(--color-stage-glow) 0%, transparent 72%),
			radial-gradient(24% 26% at 72% 40%, var(--color-stage-ember) 0%, transparent 70%),
			radial-gradient(40% 34% at 10% 42%, var(--color-stage-sky) 0%, transparent 75%),
			radial-gradient(50% 40% at 50% 46%, var(--color-stage-bright) 0%, transparent 75%);
		opacity: 0.9;
		filter: blur(36px) saturate(1.05);
		animation: stage-drift 38s var(--ease-standard) infinite alternate;
	}
	/* A fine grain over everything, as in a photographed sky. */
	.stage::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: var(--stage-grain);
		opacity: 0.16;
		mix-blend-mode: overlay;
	}
	@keyframes stage-drift {
		from {
			transform: translate3d(-2%, -1%, 0) scale(1);
		}
		to {
			transform: translate3d(3%, 2%, 0) scale(1.06);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.stage::before {
			animation: none;
		}
	}
	.stage canvas {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		mix-blend-mode: soft-light;
	}
	.vignette {
		position: absolute;
		inset: 0;
		z-index: -1;
		opacity: 0.5;
		background: var(--stage-vignette);
	}
	.caption {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		margin: var(--space-6) 0 0;
		font-size: var(--text-base);
		color: var(--color-stage-caption);
	}
	.caption a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--target-min);
		color: var(--color-stage-caption);
		font-weight: var(--weight-strong);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.caption a:hover {
		text-decoration-thickness: 2px;
	}
	.caption svg,
	.here-mark svg,
	.fb-valid svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.caption a:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-stage-caption);
		outline-offset: var(--focus-ring-offset);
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
		box-shadow: var(--shadow-stage-card);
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
	.name,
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
	.name {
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

	/* The sample strings, on the stage under the card */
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
		border: 1px solid var(--color-stage-chip-line);
		border-radius: var(--radius-pill);
		background: var(--color-stage-chip);
		color: var(--color-stage-caption);
		font: var(--text-sm) var(--font-notation);
		cursor: pointer;
		transition:
			background var(--duration-base) var(--ease-standard),
			color var(--duration-base) var(--ease-standard);
	}
	.chip:hover {
		background: var(--color-stage-chip-hover);
	}
	.chip[aria-pressed='true'] {
		border-color: var(--color-surface);
		background: var(--color-surface);
		color: var(--color-stage-deep);
	}
	.chip:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-stage-caption);
		outline-offset: var(--focus-ring-offset);
	}

	.ops {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding-top: var(--space-8);
	}
	.ops p {
		margin: 0;
		font-size: var(--text-base);
		color: var(--color-muted);
	}
	/* What the Sandbox converts: quiet cards (they are not links), each with its notation. */
	.ops ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
		gap: var(--space-3);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		font: 500 var(--text-base) var(--font-display);
		color: var(--color-neutral-ink);
	}
	.ops li {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		background: var(--color-surface);
	}
	.ops .math {
		font: var(--text-sm) var(--font-notation);
		color: var(--color-accent-ink);
	}

	/* Why (below the fold: defer initial layout/paint per modern-web-guidance) */
	.why {
		padding: clamp(var(--space-16), 9vw, 7rem) 0 var(--space-10);
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 760px;
	}
	.statement {
		max-width: 21em;
		margin: 0 auto;
		font: 500 clamp(1.75rem, 3.9vw, 2.75rem) / 1.18 var(--font-display);
		letter-spacing: -0.02em;
		text-align: center;
		text-wrap: balance;
	}
	.statement span {
		color: var(--color-quiet);
	}

	/* The proof of the statement: the feedback that a student really gets, as the tab Umpan balik shows it. */
	.feedback {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: 40rem;
		margin: var(--space-10) auto 0;
		padding: var(--space-6);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		box-shadow: var(--shadow-feedback);
		font-size: var(--text-base);
	}
	.feedback p,
	.feedback h3,
	.feedback ol {
		margin: 0;
	}
	.feedback h3 {
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
	.fb-question {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.fb-valid {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-success-ink);
	}
	.fb-verdict {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-lg);
		background: var(--color-warning-tint);
		color: var(--color-warning-ink);
		font-weight: var(--weight-strong);
	}
	.fb-lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-4);
	}
	.fb-lists > div {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.fb-lists p {
		color: var(--color-muted);
	}
	.fb-chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1-5);
	}
	.fb-chips code {
		padding: 2px var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font: var(--text-sm) var(--font-notation);
	}
	.fb-computation {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding-top: var(--space-4);
		border-top: 1px solid var(--color-border);
	}
	.fb-computation ol {
		padding: 0;
		list-style: none;
		font: var(--text-sm) / 1.9 var(--font-notation);
		color: var(--color-muted);
	}
	.fb-computation li {
		display: flex;
		gap: var(--space-3);
	}
	.fb-computation .here {
		color: var(--color-warning-ink);
		font-weight: 500;
	}
	.here-mark {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-body);
	}
	.fb-computation .stops {
		font-family: var(--font-body);
	}
	.ask {
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--color-accent);
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.fb-note {
		max-width: 40rem;
		margin: var(--space-3) auto 0;
		color: var(--color-muted);
		font-size: var(--text-sm);
		text-align: center;
	}

	/* What a student gets: four plain facts. */
	.proof {
		padding: var(--space-10) 0 var(--space-16);
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 360px;
	}
	.proof ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: var(--space-6);
		margin: 0;
		padding: var(--space-8) 0 0;
		border-top: 1px solid var(--color-border);
		list-style: none;
	}
	.proof h3 {
		margin: 0 0 var(--space-1-5);
		font: 600 var(--text-md) var(--font-display);
	}
	.proof p {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-base);
		line-height: var(--leading-normal);
	}
	/* Outro */
	.outro {
		padding-bottom: var(--space-16);
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 160px;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-5);
		max-width: 50rem;
		margin: 0 auto;
		padding: var(--space-3) var(--space-3) var(--space-3) var(--space-5);
		border-radius: var(--radius-pill);
		background:
			radial-gradient(60% 140% at 100% 100%, var(--color-stage-glow) 0%, transparent 60%),
			linear-gradient(120deg, var(--color-bar) 0%, var(--color-bar-deep) 100%);
		color: var(--color-bar-ink);
	}
	.bar svg {
		flex: none;
		width: 6rem;
		height: 2.25rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
	}
	.bar p {
		flex: 1;
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.35;
	}
	.bar .btn {
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.bar .btn:hover {
		background: var(--color-stage-glow);
		color: var(--color-bar-deep);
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
		.ops ul {
			gap: var(--space-2) var(--space-6);
			font-size: var(--text-md);
		}
		.bar {
			flex-wrap: wrap;
			padding: var(--space-5);
			border-radius: var(--radius-2xl);
		}
		.bar p {
			flex-basis: calc(100% - 7.5rem);
		}
		.bar .btn {
			width: 100%;
		}
	}
</style>
