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

	// Everything Tebea does, each with the notation a student knows it by, in two lanes that slide
	// from right to left: finite machines above, grammars, other machines and tools below. The tone
	// tints the notation by family. A lane holds its list twice so the loop has no seam; the copy is
	// hidden from assistive tech. Hover, focus or the button pauses it; reduced motion stops it.
	type Tone = 'fsm' | 'grammar' | 'machine' | 'tool';
	const FEATURE_LANES = [
		[
			{ key: 'home.feat_simulate', math: 'δ(q, a)', tone: 'fsm' },
			{ key: 'home.feat_subset', math: 'N → D', tone: 'fsm' },
			{ key: 'home.feat_minimize', math: 'min(M)', tone: 'fsm' },
			{ key: 'home.feat_complement', math: 'Σ* − L', tone: 'fsm' },
			{ key: 'home.feat_combine', math: 'L₁ ∪ L₂', tone: 'fsm' },
			{ key: 'home.feat_regex', math: 'r → M', tone: 'fsm' },
			{ key: 'home.feat_eliminate', math: 'M → r', tone: 'fsm' },
			{ key: 'home.feat_compare', math: 'L(M) ≟ L(r)', tone: 'fsm' },
			{ key: 'home.feat_test', math: 'w₁ … wₙ', tone: 'fsm' },
			{ key: 'home.feat_views', math: '(Q, Σ, δ, q₀, F)', tone: 'fsm' }
		],
		[
			{ key: 'home.feat_language', math: '{w ∈ L}', tone: 'grammar' },
			{ key: 'home.feat_cnf', math: 'A → BC', tone: 'grammar' },
			{ key: 'home.feat_cyk', math: 'V[i, j]', tone: 'grammar' },
			{ key: 'home.feat_pda', math: '(q, a, X)', tone: 'machine' },
			{ key: 'home.feat_cfg_pda', math: 'G ⇄ P', tone: 'machine' },
			{ key: 'home.feat_tm', math: 'q₀ ⊢* h', tone: 'machine' },
			{ key: 'home.feat_soal', math: 'w ∉ L(M)', tone: 'tool' },
			{ key: 'home.feat_jff', math: '.jff', tone: 'tool' },
			{ key: 'home.feat_code', math: 'fn δ()', tone: 'tool' },
			{ key: 'home.feat_share', math: '#m=…', tone: 'tool' },
			{ key: 'home.feat_layout', math: '(x, y)', tone: 'tool' },
			{ key: 'home.feat_autosave', math: 'IndexedDB', tone: 'tool' }
		]
	] as const satisfies readonly (readonly { key: string; math: string; tone: Tone }[])[];
	const SECONDS_PER_FEATURE = 4.5; // the pace of a lane, so a longer lane does not run faster
	let featuresPaused = $state(false);
	// The light under the pointer: the card under it takes the pointer's place in its own box.
	// Decoration only, so it is attached and not a handler: nothing here is interactive.
	function spotlight(marquee: HTMLElement) {
		const move = (event: PointerEvent) => {
			const card = (event.target as Element).closest<HTMLElement>('.feature');
			if (!card) return;
			const box = card.getBoundingClientRect();
			card.style.setProperty('--spot-x', `${event.clientX - box.left}px`);
			card.style.setProperty('--spot-y', `${event.clientY - box.top}px`);
		};
		marquee.addEventListener('pointermove', move);
		return () => marquee.removeEventListener('pointermove', move);
	}
	// What students who used Tebea said, in their own words. The first is the featured card.
	const VOICES = [
		{ quote: 'home.voice_alyssa', name: 'home.voice_alyssa_name', role: 'home.voice_alyssa_role' },
		{
			quote: 'home.voice_paramita',
			name: 'home.voice_paramita_name',
			role: 'home.voice_paramita_role'
		}
	] as const;
	// The quotes are a deck: one card in front, the other behind it, and every few seconds the front
	// card slides out and goes to the back. The front card can be dragged aside to turn it by hand; the
	// dots below pick a card. The turn waits while a pointer or the focus is on the deck, and with
	// reduced motion it never turns by itself.
	const VOICE_TURN_MS = 3500;
	const VOICE_FLING_PX = 70; // a drag past this turns the card; a shorter one springs back
	let front = $state(0);
	let shuffled = $state(false); // no slide on the first paint, only after a real turn
	let held = $state(false);
	let still = $state(false);
	let dragX = $state(0);
	let dragging = $state(false);
	let flungFrom = $state(0); // where a dragged card was let go, so its slide starts there
	let dragStart = 0;
	function showVoice(k: number, from = 0) {
		if (k === front) return;
		flungFrom = from;
		front = k;
		shuffled = true;
	}
	function grab(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		dragging = true;
		dragStart = event.clientX;
		dragX = 0;
		event.currentTarget.setPointerCapture(event.pointerId);
	}
	function drag(event: PointerEvent) {
		if (dragging) dragX = event.clientX - dragStart;
	}
	function drop() {
		if (!dragging) return;
		dragging = false;
		if (Math.abs(dragX) > VOICE_FLING_PX) showVoice((front + 1) % VOICES.length, dragX);
		dragX = 0;
	}
	$effect(() => {
		if (still || held || dragging) return;
		// Reading front here restarts the clock after every turn, by hand or not.
		void front;
		const turn = setTimeout(() => showVoice((front + 1) % VOICES.length), VOICE_TURN_MS);
		return () => clearTimeout(turn);
	});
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
		still = reduce;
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

		<div class="features" role="region" aria-label={t('home.features_label')}>
			<div class="features-head">
				<p>{t('home.features_intro')}</p>
				<button
					type="button"
					class="features-toggle"
					aria-label={featuresPaused ? t('home.features_play') : t('home.features_pause')}
					onclick={() => (featuresPaused = !featuresPaused)}
				>
					<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
						{#if featuresPaused}
							<path class="fill" d="M5 3.5v9l7.5-4.5z" />
						{:else}
							<path d="M5.5 3.5v9M10.5 3.5v9" />
						{/if}
					</svg>
				</button>
			</div>
			<div class="marquee" class:paused={featuresPaused} {@attach spotlight}>
				{#each FEATURE_LANES as lane, l (l)}
					<div
						class="lane"
						style:--lane-duration="{lane.length * SECONDS_PER_FEATURE}s"
						style:--lane-delay="{-l * 7}s"
					>
						<div class="track">
							{#each [false, true] as copy (copy)}
								<ul aria-hidden={copy || undefined} inert={copy}>
									{#each lane as f (f.key)}
										<li class="feature tone-{f.tone}">
											<span class="glyph">{f.math}</span>
											<span class="name">{t(f.key)}</span>
										</li>
									{/each}
								</ul>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<section class="wrap why" aria-labelledby="home-statement">
		<h2 class="statement" id="home-statement">
			{t('home.statement_1')}
			<span>{t('home.statement_2')}</span>
			{t('home.statement_3')}
			<span>{t('home.statement_4')}</span>
		</h2>

		<div
			class="voices"
			role="group"
			aria-labelledby="home-voices"
			onpointerenter={() => (held = true)}
			onpointerleave={() => (held = false)}
			onfocusin={() => (held = true)}
			onfocusout={() => (held = false)}
		>
			<h3 class="voices-title" id="home-voices">{t('home.voices_heading')}</h3>
			<ul class="deck">
				{#each VOICES as voice, k (voice.quote)}
					<li
						class:featured={k === 0}
						class:front={k === front}
						class:shuffled
						class:dragging={dragging && k === front}
						inert={k !== front}
						aria-hidden={k !== front}
						style:--flung-x={k !== front ? `${flungFrom}px` : undefined}
						style:--flung-r={k !== front ? `${flungFrom / 28}deg` : undefined}
						style:--fling={flungFrom < 0 ? -1 : 1}
						style:transform={k === front && dragging
							? `translateX(${dragX}px) rotate(${dragX / 28}deg)`
							: undefined}
						onpointerdown={k === front ? grab : undefined}
						onpointermove={drag}
						onpointerup={drop}
						onpointercancel={drop}
					>
						<figure>
							<svg class="mark" viewBox="0 0 33 24" aria-hidden="true">
								<path
									d="M0 24V14C0 6 4.5 1.5 12 0l1.5 3C9 4.5 7 7.5 7 12h6v12H0Zm19 0V14c0-8 4.5-12.5 12-14l1.5 3C28 4.5 26 7.5 26 12h6v12H19Z"
								/>
							</svg>
							<blockquote><p>{t(voice.quote)}</p></blockquote>
							<figcaption>
								<span class="avatar" aria-hidden="true">
									<svg viewBox="0 0 24 24"
										><circle cx="12" cy="8.5" r="4" /><path
											d="M4.5 20.5c.8-3.9 3.8-6 7.5-6s6.7 2.1 7.5 6"
										/></svg
									>
								</span>
								<span class="who">
									<span class="name">{t(voice.name)}</span>
									<span class="role">{t(voice.role)}</span>
								</span>
							</figcaption>
						</figure>
					</li>
				{/each}
			</ul>
			<div class="deck-controls">
				{#each VOICES as voice, k (voice.quote)}
					<button
						type="button"
						class="dot"
						aria-label={t('home.voices_show', { name: t(voice.name) })}
						aria-pressed={k === front}
						onclick={() => showVoice(k)}
					></button>
				{/each}
			</div>
		</div>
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
		/* The testimonial card slides past the right edge on its turn; no sideways scroll. */
		overflow-x: clip;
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
	.caption svg {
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
	/* A phone keeps the five strings on one row: ε alone on a second row reads as a stray button. */
	@media (max-width: 30rem) {
		.presets {
			gap: var(--space-1-5);
		}
		.chip {
			padding: 0 var(--space-3);
		}
	}

	/* Features: two lanes of quiet cards (they are not links) sliding from right to left. */
	.features {
		--lane-gap: var(--space-3);
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-8);
	}
	.features-head {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: var(--space-2);
	}
	.features-head p {
		margin: 0;
		font-size: var(--text-base);
		color: var(--color-muted);
	}
	.features-toggle {
		display: grid;
		place-items: center;
		width: var(--target-min);
		height: var(--target-min);
		margin-block: calc((var(--text-base) * var(--leading-normal) - var(--target-min)) / 2);
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
		transition:
			background var(--duration-base) var(--ease-standard),
			color var(--duration-base) var(--ease-standard);
	}
	.features-toggle:hover {
		background: var(--color-neutral-tint);
		color: var(--color-ink);
	}
	.features-toggle svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
	}
	.features-toggle .fill {
		fill: currentColor;
		stroke-linejoin: round;
	}

	/* The two ends fade into the page, so a card arrives and leaves instead of being cut. A mask reads
	   only the alpha of its colors: any opaque token keeps the middle fully shown. */
	.marquee {
		display: grid;
		gap: var(--lane-gap);
		mask-image: linear-gradient(
			to right,
			transparent,
			var(--color-ink) clamp(var(--space-8), 9%, var(--space-16)),
			var(--color-ink) calc(100% - clamp(var(--space-8), 9%, var(--space-16))),
			transparent
		);
	}
	.lane {
		overflow: hidden;
		/* room for the lift and the shadow of a hovered card */
		padding-block: var(--space-1-5) var(--space-3);
		margin-block: calc(-1 * var(--space-1-5)) calc(-1 * var(--space-3));
	}
	.track {
		display: flex;
		width: max-content;
		animation: features-slide var(--lane-duration) linear var(--lane-delay) infinite;
		will-change: transform;
	}
	.marquee:hover .track,
	.marquee:focus-within .track,
	.marquee.paused .track {
		animation-play-state: paused;
	}
	/* Each copy ends with a gap of its own, so half the track is one whole copy: no seam. */
	@keyframes features-slide {
		to {
			transform: translateX(-50%);
		}
	}
	.track ul {
		display: flex;
		gap: var(--lane-gap);
		margin: 0;
		padding: 0 var(--lane-gap) 0 0;
		list-style: none;
	}

	.feature {
		--tone-tint: var(--color-accent-tint);
		--tone-ink: var(--color-accent-ink);
		--tone-line: var(--color-accent);
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-5) var(--space-2) var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		white-space: nowrap;
		overflow: hidden;
		transition:
			transform var(--duration-base) var(--ease-standard),
			border-color var(--duration-base) var(--ease-standard),
			box-shadow var(--duration-base) var(--ease-standard);
	}
	.feature.tone-grammar {
		--tone-tint: var(--color-stage-ice);
		--tone-ink: var(--color-stage-deep);
		--tone-line: var(--color-stage);
	}
	.feature.tone-machine {
		--tone-tint: var(--color-stage-haze);
		--tone-ink: var(--color-bar);
		--tone-line: var(--color-stage-ember);
	}
	.feature.tone-tool {
		--tone-tint: var(--color-neutral-tint);
		--tone-ink: var(--color-neutral-ink);
		--tone-line: var(--color-border-strong);
	}
	/* The light that follows the pointer over a card. */
	.feature::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: radial-gradient(
			10rem circle at var(--spot-x, 50%) var(--spot-y, 50%),
			color-mix(in srgb, var(--tone-tint) 85%, transparent),
			transparent 70%
		);
		opacity: 0;
		transition: opacity var(--duration-base) var(--ease-standard);
	}
	.feature:hover {
		transform: translateY(-2px);
		border-color: color-mix(in srgb, var(--tone-line) 45%, var(--color-border));
		box-shadow: var(--shadow-popover);
	}
	.feature:hover::before {
		opacity: 1;
	}
	.glyph {
		display: grid;
		place-items: center;
		min-width: 2.75rem;
		height: 2.25rem;
		padding: 0 var(--space-2);
		border-radius: var(--radius-xl);
		background: var(--tone-tint);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone-line) 18%, transparent);
		font: var(--text-sm) var(--font-notation);
		color: var(--tone-ink);
		transition: transform var(--duration-base) var(--ease-standard);
	}
	.feature:hover .glyph {
		transform: scale(1.06);
	}
	.feature .name {
		font: 500 var(--text-md) var(--font-display);
		letter-spacing: -0.01em;
		color: var(--color-neutral-ink);
	}

	/* Without motion the lanes stand still and wrap: every feature stays in view, once. */
	@media (prefers-reduced-motion: reduce) {
		.features-toggle {
			display: none;
		}
		.marquee {
			mask-image: none;
		}
		.track {
			width: auto;
			animation: none;
		}
		.track ul {
			flex-wrap: wrap;
			justify-content: center;
			padding: 0;
		}
		.track ul[aria-hidden] {
			display: none;
		}
	}

	/* Why (below the fold: defer initial layout/paint per modern-web-guidance) */
	.why {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: var(--space-10) clamp(var(--space-10), 6vw, 5rem);
		padding: clamp(var(--space-16), 9vw, 7rem) 0 var(--space-10);
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 760px;
	}
	.statement {
		margin: 0;
		font: 500 clamp(1.75rem, 3.4vw, 2.625rem) / 1.18 var(--font-display);
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.statement span {
		color: var(--color-quiet);
	}

	/* The proof of the statement, from students: a deck of two cards, one in front of the other. */
	.voices {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.voices-title {
		margin: 0 0 var(--space-2);
		font: 600 clamp(var(--text-lg), 2.1vw, 1.625rem) / 1.2 var(--font-display);
		letter-spacing: -0.015em;
	}
	/* Both cards sit in one grid cell, so the deck is as tall as the taller card. The padding leaves
	   room for the card behind, which peeks out at the top right. */
	.deck {
		display: grid;
		margin: 0;
		padding: var(--deck-peek) var(--deck-peek) 0 0;
		list-style: none;
		touch-action: pan-y; /* a sideways drag turns the card; an up-and-down one still scrolls */
		user-select: none;
		--deck-peek: 1.25rem;
		--deck-back: translate(var(--deck-peek), calc(-1 * var(--deck-peek))) scale(0.94);
	}
	.deck li {
		display: flex;
		grid-area: 1 / 1;
		z-index: 1;
		opacity: 0.55;
		transform: var(--deck-back);
		transform-origin: 100% 0;
	}
	.deck li.front {
		z-index: 2;
		opacity: 1;
		transform: none;
		cursor: grab;
		transition: transform 320ms var(--ease-standard); /* a short drag springs back */
	}
	.deck li.front.dragging {
		cursor: grabbing;
		animation: none;
		transition: none;
	}
	/* A turn: the front card slides out to the side, then tucks in behind; the other one comes forward.
	   z-index steps in the middle of the slide, so the leaving card stays on top until it is clear. */
	.deck li.shuffled {
		animation: voice-to-back 760ms var(--ease-standard);
	}
	.deck li.front.shuffled {
		animation-name: voice-to-front;
	}
	@keyframes voice-to-back {
		0% {
			z-index: 3;
			opacity: 1;
			transform: translateX(var(--flung-x, 0px)) rotate(var(--flung-r, 0deg));
		}
		45% {
			z-index: 3;
			opacity: 1;
			/* out to the side it was dragged to (the right, on a timed turn) */
			transform: translate(calc(var(--fling) * 42%), 6%) rotate(calc(var(--fling) * 5deg));
		}
		55% {
			z-index: 1;
		}
		100% {
			z-index: 1;
			opacity: 0.55;
			transform: var(--deck-back);
		}
	}
	@keyframes voice-to-front {
		0%,
		30% {
			opacity: 0.55;
			transform: var(--deck-back);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.deck li.shuffled,
		.deck li.front.shuffled {
			animation: none;
		}
	}
	.voices figure {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-5);
		margin: 0;
		padding: var(--space-8);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-2xl);
		background: var(--color-surface);
		box-shadow: var(--shadow-feedback);
	}
	.voices .mark {
		flex: none;
		width: 2rem;
		height: 1.5rem;
		fill: var(--color-accent);
	}
	.voices blockquote {
		flex: 1;
		margin: 0;
	}
	.voices blockquote p {
		margin: 0;
		/* The short quote is set large so that it holds its card; the long one is smaller. */
		font: 500 clamp(1.375rem, 2.5vw, 1.875rem) / 1.3 var(--font-display);
		letter-spacing: -0.015em;
		text-wrap: pretty;
	}
	.voices figcaption {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-top: var(--space-5);
		border-top: 1px solid var(--color-border);
	}
	.avatar {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		background: var(--color-accent-tint);
		color: var(--color-accent-ink);
	}
	.avatar svg {
		width: 1.375rem;
		height: 1.375rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
	}
	.who {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.who .name {
		font-weight: var(--weight-strong);
	}
	.who .role {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	/* The featured quote is set in ink, the black of the buttons, with a faint light at its corner. */
	.voices .featured figure {
		border-color: transparent;
		background:
			radial-gradient(70% 90% at 100% 0%, var(--color-neutral-ink) 0%, transparent 70%),
			var(--color-ink);
		box-shadow: var(--shadow-stage-card);
		color: var(--color-on-ink);
	}
	.voices .featured .mark {
		width: 2.75rem;
		height: 2rem;
		fill: var(--color-stage-glow);
	}
	.voices .featured blockquote p {
		font-size: clamp(var(--text-lg), 1.75vw, var(--text-xl));
		line-height: 1.38;
	}
	.voices .featured figcaption {
		border-top-color: var(--color-neutral-ink);
	}
	.voices .featured .avatar {
		background: var(--color-neutral-ink);
		color: var(--color-on-ink);
	}
	.voices .featured .role {
		color: var(--color-neutral-tint);
	}
	/* Which card is in front: two small dots under the deck, each on a target of full size. */
	.deck-controls {
		display: flex;
		justify-content: center;
	}
	.dot {
		display: grid;
		place-items: center;
		min-width: var(--target-min);
		min-height: var(--target-min);
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: transparent;
		cursor: pointer;
	}
	.dot::before {
		content: '';
		width: 0.5rem;
		height: 0.5rem;
		border-radius: var(--radius-pill);
		background: var(--color-border-strong);
		transition:
			width var(--duration-base) var(--ease-standard),
			background var(--duration-base) var(--ease-standard);
	}
	.dot[aria-pressed='true']::before {
		width: 1.5rem;
		background: var(--color-ink);
	}
	@media (max-width: 52rem) {
		.why {
			grid-template-columns: minmax(0, 1fr);
		}
		.voices figure {
			padding: var(--space-6);
		}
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
		.features {
			--lane-gap: var(--space-2);
		}
		.feature .name {
			font-size: var(--text-base);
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
