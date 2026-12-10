<script lang="ts">
	import { onMount } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { getLocale, t } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import { OG_TYPE_WEBSITE, ogLocale } from '#lib/seo.ts';
	import HomeDemo from '#lib/home/HomeDemo.svelte';
	import { startHeroField } from '#lib/home/field.ts';
	import { startAwardFireworks } from '#lib/home/fireworks.ts';

	const localeTag = $derived(ogLocale(getLocale()));

	/*
	 * The home page never starts the engine: the demo is a few lines of its own (HomeDemo), so the
	 * page loads no worker and no WASM. The engine version and its notice are on /tentang.
	 *
	 * IDEA    the page is a sheet of ASCII laid over the real Sandbox; a lens under the pointer shows
	 *         what is beneath, and the rest of the page walks through the real interface, step by step
	 * LOOK    grids, hairlines and monospaced glyphs in the colors of the interface; no gradients
	 * TYPE    Space Grotesk for display, Inter for reading, IBM Plex Mono for labels and notation
	 */

	// The three members of STUROTECH. The faces are decoration: the pill's text says who built Tebea.
	const TEAM = [
		{ id: 'aldebaran', photo: asset('team/aldebaran.webp') },
		{ id: 'zhillan', photo: asset('team/zhillan.webp') },
		{ id: 'rebecca', photo: asset('team/rebecca.webp') }
	];

	// The hero: the ASCII field and its lens.
	let field = $state<HTMLCanvasElement>();
	let copy = $state<HTMLElement>();
	let cue = $state<HTMLElement>();

	// How a student moves through Tebea, each step shown with the real interface: screenshots of the
	// app, and the live demo for the step that is about running a machine.
	const HOST = 'tebea';
	type Step = {
		id: string;
		name: MessageKey;
		title: MessageKey;
		body: MessageKey;
		route: '/sandbox' | '/soal' | '/panduan';
		open?: MessageKey;
		shot?: { src: string; width: number; height: number };
	};
	const shot = (name: 'start' | 'build' | 'soal' | 'convert' | 'guide', height = 1054) => ({
		src: asset(`home/flow-${name}.webp`),
		width: 1800,
		height
	});
	const STEPS: Step[] = [
		{
			id: 'mulai',
			name: 'home.flow_start_name',
			title: 'home.flow_start_title',
			body: 'home.flow_start_body',
			open: 'home.flow_start_open',
			route: '/sandbox',
			shot: shot('start')
		},
		{
			id: 'bangun',
			name: 'home.flow_build_name',
			title: 'home.flow_build_title',
			body: 'home.flow_build_body',
			open: 'home.flow_build_open',
			route: '/sandbox',
			shot: shot('build', 904)
		},
		{
			id: 'jalankan',
			name: 'home.flow_run_name',
			title: 'home.flow_run_title',
			body: 'home.flow_run_body',
			route: '/sandbox'
		},
		{
			id: 'periksa',
			name: 'home.flow_check_name',
			title: 'home.flow_check_title',
			body: 'home.flow_check_body',
			open: 'home.flow_check_open',
			route: '/soal',
			shot: shot('soal')
		},
		{
			id: 'konversi',
			name: 'home.flow_convert_name',
			title: 'home.flow_convert_title',
			body: 'home.flow_convert_body',
			open: 'home.flow_convert_open',
			route: '/sandbox',
			shot: shot('convert')
		},
		{
			id: 'pelajari',
			name: 'home.flow_learn_name',
			title: 'home.flow_learn_title',
			body: 'home.flow_learn_body',
			open: 'home.flow_learn_open',
			route: '/panduan',
			shot: shot('guide')
		}
	];
	let current = $state(0);

	// The rank in the award section rises in once, when the section comes into view. Before
	// that, and with reduced motion, it is simply shown.
	let award = $state<HTMLElement>();
	let awardArmed = $state(false);
	let awardRun = $state(false);
	let awardField = $state<HTMLCanvasElement>();
	let awardTitle = $state<HTMLElement>();
	let awardFigure = $state<HTMLElement>();
	const index = (k: number) => String(k + 1).padStart(2, '0');

	// The pill that follows the pointer over a screenshot. Decoration: the title beside the picture
	// is the real link, so the picture is out of the tab order and hidden from assistive tech.
	function follow(frame: HTMLElement) {
		const move = (event: PointerEvent) => {
			const box = frame.getBoundingClientRect();
			frame.style.setProperty('--px', `${event.clientX - box.left}px`);
			frame.style.setProperty('--py', `${event.clientY - box.top}px`);
		};
		frame.addEventListener('pointermove', move);
		return () => frame.removeEventListener('pointermove', move);
	}

	// The tape before the statement: a string on the cells of a machine's tape, with the head reading
	// it. Blanks (⊔) pad it to the width of a wide screen.
	const TAPE = Array.from('⊔⊔0110⊔1010⊔ε⊔0011⊔1⊔0⊔⊔110⊔01⊔⊔1001⊔0⊔⊔ε⊔1110⊔⊔0⊔101⊔⊔0110⊔⊔1⊔');

	const PROOF = [
		{ title: 'home.proof_login', body: 'home.proof_login_body' },
		{ title: 'home.proof_check', body: 'home.proof_check_body' },
		{ title: 'home.proof_device', body: 'home.proof_device_body' },
		{ title: 'home.proof_course', body: 'home.proof_course_body' }
	] as const;

	// The reel: what students said. It slides from right to left; the list is there twice so the loop
	// has no seam, and the copy is hidden from assistive tech. Hovering it, or focusing it with the
	// keyboard, pauses it; with reduced motion it stands still and scrolls by hand.
	type Voice = { quote: MessageKey; name: MessageKey; role: MessageKey };
	const ALYSSA: Voice = {
		quote: 'home.voice_alyssa',
		name: 'home.voice_alyssa_name',
		role: 'home.voice_alyssa_role'
	};
	const PARAMITA: Voice = {
		quote: 'home.voice_paramita',
		name: 'home.voice_paramita_name',
		role: 'home.voice_paramita_role'
	};
	const GORAN: Voice = {
		quote: 'home.voice_goran',
		name: 'home.voice_goran_name',
		role: 'home.voice_goran_role'
	};
	const VEGARD: Voice = {
		quote: 'home.voice_vegard',
		name: 'home.voice_vegard_name',
		role: 'home.voice_vegard_role'
	};
	const FAKHRI: Voice = {
		quote: 'home.voice_fakhri',
		name: 'home.voice_fakhri_name',
		role: 'home.voice_fakhri_role'
	};
	const RAFA: Voice = {
		quote: 'home.voice_rafa',
		name: 'home.voice_rafa_name',
		role: 'home.voice_rafa_role'
	};
	const ANYA: Voice = {
		quote: 'home.voice_anya',
		name: 'home.voice_anya_name',
		role: 'home.voice_anya_role'
	};
	const REEL: Voice[] = [ALYSSA, GORAN, ANYA, VEGARD, PARAMITA, RAFA, FAKHRI];
	const initials = (name: string) =>
		name
			.split(' ')
			.slice(0, 2)
			.map((part) => part.charAt(0))
			.join('');

	onMount(() => {
		// The index follows the step in the middle of the screen.
		const steps = [...document.querySelectorAll<HTMLElement>('.step')];
		const sight = new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					if (e.isIntersecting) current = steps.indexOf(e.target as HTMLElement);
			},
			{ rootMargin: '-45% 0px -50% 0px' }
		);
		for (const s of steps) sight.observe(s);

		let awardSight: IntersectionObserver | undefined;
		if (award && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			awardArmed = true;
			awardSight = new IntersectionObserver(
				(entries) => {
					if (!entries.some((e) => e.isIntersecting)) return;
					awardSight?.disconnect();
					awardRun = true;
				},
				{ threshold: 0.6 }
			);
			awardSight.observe(award);
		}

		// The field waits for the first paint: it is decoration, never in the way of the text.
		let stopFireworks = () => {};
		if (awardField && awardTitle && awardFigure)
			stopFireworks = startAwardFireworks(awardField, {
				clear: [awardTitle, awardFigure],
				first: awardFigure
			});

		let stopField = () => {};
		const later = setTimeout(() => {
			if (!field || !copy || !cue) return;
			stopField = startHeroField(field, {
				src: asset('home/sandbox-hero.webp'),
				clear: [copy, cue]
			});
		}, 120);
		return () => {
			sight.disconnect();
			awardSight?.disconnect();
			clearTimeout(later);
			stopField();
			stopFireworks();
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
	<div class="top">
		<canvas class="field" bind:this={field} aria-hidden="true"></canvas>

		<section class="hero bleed" aria-labelledby="home-title">
			<div class="copy" bind:this={copy}>
				<p class="team">
					<span class="faces" aria-hidden="true">
						{#each TEAM as member (member.id)}
							<img class="face" src={member.photo} alt="" width="96" height="96" />
						{/each}
					</span>
					<span>{t('home.built_by', { team: 'STUROTECH' })}</span>
				</p>
				<h1 id="home-title">{t('home.title')} <span>{t('home.title_2')}</span></h1>
				<p class="subtagline">{t('home.subtagline')}</p>
				<div class="ctas">
					<a class="btn solid" href={resolve('/mulai')}>{t('home.cta_start')}</a>
					<a class="btn line" href={resolve('/sandbox')}>{t('home.cta_sandbox')}</a>
				</div>
			</div>
		</section>

		<div class="split strip">
			<div class="rail">
				<a class="down" href="#alur" bind:this={cue}>
					<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
						><path d="M12 4v15M6 13l6 6 6-6" /></svg
					>
					<span>{t('home.scroll')}</span>
				</a>
			</div>
			<div class="ruler" aria-hidden="true"></div>
		</div>
	</div>

	<section class="split flow" id="alur" aria-labelledby="home-flow">
		<h2 class="sr-only" id="home-flow">{t('home.works_heading')}</h2>
		<nav class="rail" aria-labelledby="home-flow">
			<div class="index">
				<ol>
					{#each STEPS as step, k (step.id)}
						<li class:on={k === current}>
							<a href="#{step.id}" aria-current={k === current ? 'step' : undefined}>
								<span class="num">{index(k)}</span>
								<span class="name">{t(step.name)}</span>
							</a>
						</li>
					{/each}
				</ol>
			</div>
		</nav>

		<div class="steps">
			{#each STEPS as step (step.id)}
				<article class="step" id={step.id} aria-labelledby="step-{step.id}">
					{#if step.shot && step.open}
						<a
							class="window link"
							href={resolve(step.route)}
							tabindex="-1"
							aria-hidden="true"
							{@attach follow}
						>
							<span class="bar">
								<span class="dots"><i></i><i></i><i></i></span>
								<span class="url">{HOST}{step.route}</span>
							</span>
							<img
								src={step.shot.src}
								alt=""
								width={step.shot.width}
								height={step.shot.height}
								loading="lazy"
								decoding="async"
							/>
							<span class="follow">
								{t(step.open)}
								<svg width="14" height="14" viewBox="0 0 16 16"
									><path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" /></svg
								>
							</span>
						</a>
					{:else}
						<div class="window">
							<span class="bar" aria-hidden="true">
								<span class="dots"><i></i><i></i><i></i></span>
								<span class="url">{HOST}{step.route}</span>
							</span>
							<HomeDemo />
						</div>
					{/if}
					<div class="text">
						<h3 id="step-{step.id}">
							<a href={resolve(step.route)}>
								{t(step.title)}
								<svg class="out" viewBox="0 0 24 24" aria-hidden="true"
									><path d="M7 17 17 7M8 7h9v9" /></svg
								>
							</a>
						</h3>
						<p>{t(step.body)}</p>
					</div>
				</article>
			{/each}
		</div>
	</section>

	<div class="tape" aria-hidden="true">
		<ol>
			{#each TAPE as symbol, k (k)}<li>{symbol}</li>{/each}
		</ol>
		<span class="head"></span>
	</div>

	<section class="about bleed" aria-label={t('home.about_label')}>
		<h2 class="statement">
			{t('home.statement_1')}
			<span>{t('home.statement_2')}</span>
			{t('home.statement_3')}
			<span>{t('home.statement_4')}</span>
		</h2>
		<a class="more" href={resolve('/tentang')}>
			{t('home.about_more')}
			<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"
				><path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" /></svg
			>
		</a>

		<h2 class="sr-only" id="home-proof">{t('home.proof_heading')}</h2>
		<ol class="proof" aria-labelledby="home-proof">
			{#each PROOF as item, k (item.title)}
				<li>
					<span class="num" aria-hidden="true">{index(k)}</span>
					<h3>{t(item.title)}</h3>
					<p>{t(item.body)}</p>
				</li>
			{/each}
		</ol>
	</section>

	<section class="award bleed" aria-labelledby="home-award" bind:this={award}>
		<canvas class="award-field" bind:this={awardField} aria-hidden="true"></canvas>
		<div class="award-row" class:armed={awardArmed} class:run={awardRun}>
			<div>
				<h2 id="home-award" bind:this={awardTitle}>
					{t('home.award_rank')}
					<span>{t('home.award_title')}</span>
				</h2>
			</div>

			<p class="award-figure" bind:this={awardFigure}>
				<span class="award-one">{t('home.award_figure_rank')}</span><span class="award-of"
					>{t('home.award_figure_of')}</span
				>
			</p>
		</div>
	</section>

	<section class="reel-section" aria-labelledby="home-voices">
		<div class="reel-head bleed">
			<h2 id="home-voices">{t('home.voices_heading')}</h2>
		</div>
		<!-- Focusable, so a keyboard can pause it (WCAG 2.2.2), as hovering does. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="reel" role="region" tabindex="0" aria-label={t('home.features_label')}>
			<div class="track">
				{#each [false, true] as copy (copy)}
					<ul aria-hidden={copy || undefined} inert={copy}>
						{#each REEL as voice, k (k)}
							<li class="card">
								<figure>
									<blockquote><p>{t(voice.quote)}</p></blockquote>
									<figcaption>
										<span class="avatar" aria-hidden="true">{initials(t(voice.name))}</span>
										<span class="who">
											<span class="name">{t(voice.name)}</span>
											<span class="role">{t(voice.role)}</span>
										</span>
									</figcaption>
								</figure>
							</li>
						{/each}
					</ul>
				{/each}
			</div>
		</div>
	</section>

	<section class="outro bleed" aria-labelledby="home-outro">
		<div class="bar-cta">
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
	.home {
		/* The edge of the content: the gutter on a phone, centred at 76rem on a wide screen. The
		   index rail sits inside it, and its line runs from the hero down to the tape. */
		--edge: max(max(5vw, var(--space-4)), (100% - 76rem) / 2);
		--rail: calc(var(--edge) + 14rem);
		overflow-x: clip;
		font-family: var(--font-body);
		font-size: var(--text-md);
		line-height: var(--leading-normal);
		color: var(--color-ink);
	}
	.bleed {
		padding-inline: var(--edge);
	}
	.split {
		display: grid;
		grid-template-columns: var(--rail) minmax(0, 1fr);
	}
	.split > .rail {
		padding-left: var(--edge);
		border-right: 1px solid var(--color-border);
	}
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--target-min);
		padding: 0 var(--space-5);
		border-radius: var(--radius-pill);
		border: 1px solid transparent;
		font: var(--weight-strong) var(--text-base) / 1 var(--font-body);
		text-decoration: none;
		transition:
			background var(--duration-base) var(--ease-standard),
			border-color var(--duration-base) var(--ease-standard),
			color var(--duration-base) var(--ease-standard);
	}
	.btn.solid {
		background: var(--color-ink);
		color: var(--color-on-ink);
	}
	.btn.solid:hover {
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
	.num {
		font: var(--text-sm) / 1 var(--font-notation);
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	svg path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* ---- Hero: the sheet of ASCII, the lens, and the sentence ---- */
	.top {
		position: relative;
		isolation: isolate;
	}
	.field {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
	}
	.hero {
		position: relative;
		z-index: 1;
		display: grid;
		align-items: center;
		min-height: min(86vh, 48rem);
		padding-block: clamp(var(--space-10), 6vw, 5rem);
		border-bottom: 1px solid var(--color-border);
		pointer-events: none;
	}
	.copy {
		justify-self: start;
		max-width: 44rem;
		pointer-events: auto;
	}
	.team {
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		margin: 0 0 var(--space-8);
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
		margin: 0;
		font: 500 clamp(2.5rem, 1rem + 4.1vw, 4.75rem) / 1.02 var(--font-display);
		letter-spacing: -0.035em;
		text-wrap: balance;
	}
	h1 span {
		display: block;
	}
	.subtagline {
		max-width: 34rem;
		margin: var(--space-6) 0 0;
		font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem);
		line-height: 1.55;
		color: var(--color-muted);
		text-wrap: pretty;
	}
	.ctas {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-8);
	}

	.strip {
		position: relative;
		z-index: 1;
		background: var(--color-surface);
	}
	.down {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: calc(var(--target-min) + var(--space-4));
		color: var(--color-muted);
		font: var(--text-xs) / 1 var(--font-notation);
		letter-spacing: 0.06em;
		text-transform: uppercase;
		text-decoration: none;
	}
	.down:hover {
		color: var(--color-accent);
	}
	.down svg {
		color: var(--color-accent);
		animation: nudge 2.4s var(--ease-standard) infinite;
	}
	@keyframes nudge {
		50% {
			transform: translateY(var(--space-1));
		}
	}
	/* A ruler on the pitch of the field above it. */
	.ruler {
		background:
			repeating-linear-gradient(90deg, var(--color-border-strong) 0 1px, transparent 1px 26px) left
				bottom / 100% var(--space-2) no-repeat,
			repeating-linear-gradient(90deg, var(--color-border) 0 1px, transparent 1px 130px) left
				bottom / 100% 100% no-repeat;
		opacity: 0.6;
	}

	/* ---- The flow: an index in the middle of the screen, and the steps with the real interface ---- */
	.flow {
		border-top: 1px solid var(--color-border);
	}
	.index {
		position: sticky;
		top: var(--header-height);
		display: flex;
		align-items: center;
		height: calc(100vh - var(--header-height));
	}
	.index ol {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.index a {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-4);
		min-height: var(--target-min);
		color: var(--color-muted);
		font: 500 var(--text-xl) / 1 var(--font-display);
		text-decoration: none;
		/* The steps the reader is not on fall out of focus, like the rest of a page around a lens. */
		filter: blur(2.5px);
		transition:
			filter 400ms var(--ease-standard),
			color 400ms var(--ease-standard),
			transform 400ms var(--ease-standard);
	}
	.index a:hover,
	.index a:focus-visible,
	.index .on a {
		filter: none;
	}
	.index .on a {
		color: var(--color-ink);
		transform: translateX(var(--space-2));
	}
	.index .on .num {
		color: var(--color-accent);
	}
	.index .on a::before {
		content: '';
		position: absolute;
		left: calc(-1 * var(--space-4));
		width: var(--space-1-5);
		height: var(--space-1-5);
		border-radius: 50%;
		background: var(--color-accent);
	}
	.steps {
		display: grid;
		gap: clamp(var(--space-16), 9vw, 8rem);
		padding: clamp(var(--space-10), 6vw, 6rem) var(--edge) clamp(var(--space-16), 9vw, 8rem)
			clamp(var(--space-6), 4vw, 4rem);
	}
	.step {
		scroll-margin-top: calc(var(--header-height) + var(--space-6));
	}
	/* A window of the app: a hairline frame, a bar with its address, and the interface inside. */
	.window {
		position: relative;
		display: block;
		overflow: hidden;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		background: var(--color-surface);
		box-shadow: var(--shadow-window);
		color: inherit;
		text-decoration: none;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		height: 2.25rem;
		padding: 0 var(--space-4);
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.dots {
		display: flex;
		gap: var(--space-1-5);
	}
	.dots i {
		width: var(--space-2);
		height: var(--space-2);
		border: 1px solid var(--color-border-strong);
		border-radius: 50%;
	}
	.url {
		font: var(--text-xs) / 1 var(--font-notation);
		color: var(--color-muted);
	}
	.window img {
		display: block;
		width: 100%;
		height: auto;
		transition: transform 600ms var(--ease-standard);
	}
	.window.link {
		cursor: none;
	}
	.window.link:hover img {
		transform: scale(1.012);
	}
	.follow {
		position: absolute;
		left: var(--px, 50%);
		top: var(--py, 50%);
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-5);
		border-radius: var(--radius-pill);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font: var(--weight-strong) var(--text-base) / 1 var(--font-body);
		white-space: nowrap;
		pointer-events: none;
		box-shadow: var(--shadow-popover);
		opacity: 0;
		transform: translate(-50%, -50%) scale(0.6);
		transition:
			opacity var(--duration-base) var(--ease-standard),
			transform var(--duration-base) var(--ease-standard);
	}
	.window.link:hover .follow {
		opacity: 1;
		transform: translate(-50%, -50%) scale(1);
	}
	@media (hover: none) {
		.window.link {
			cursor: pointer;
		}
	}
	.text {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
		gap: var(--space-4) var(--space-10);
		margin-top: var(--space-6);
	}
	.text h3 {
		margin: 0;
		font: 500 clamp(1.5rem, 1rem + 1.4vw, 2.125rem) / 1.15 var(--font-display);
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.text h3 a {
		color: inherit;
		text-decoration: none;
	}
	.text h3 a:hover {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 0.18em;
	}
	.text p {
		margin: var(--space-1) 0 0;
		color: var(--color-muted);
		font-size: var(--text-md);
		line-height: var(--leading-relaxed);
	}
	.out {
		display: inline-block;
		width: 0.8em;
		height: 0.8em;
		margin-left: var(--space-1);
		vertical-align: -0.04em;
		color: var(--color-accent);
		transition: transform var(--duration-base) var(--ease-standard);
	}
	.out path {
		stroke-width: 2.4;
	}
	.text h3 a:hover .out {
		transform: translate(0.12em, -0.12em);
	}

	/* ---- The tape: a string on the cells of a machine, and the head reading it ---- */
	.tape {
		--cell: 2.5rem;
		position: relative;
		overflow: hidden;
		border-block: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.tape ol {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tape li {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--cell);
		height: var(--cell);
		border-right: 1px solid var(--color-border);
		font: var(--text-sm) / 1 var(--font-notation);
		color: var(--color-muted);
	}
	.head {
		position: absolute;
		top: 0;
		left: calc(var(--cell) * 2);
		width: var(--cell);
		height: var(--cell);
		border: 2px solid var(--color-accent);
		border-radius: var(--radius-sm);
		background: var(--color-accent-tint);
		mix-blend-mode: multiply;
		animation: read 14s steps(14) infinite alternate;
	}
	@keyframes read {
		to {
			transform: translateX(calc(var(--cell) * 14));
		}
	}

	/* ---- The statement ---- */
	.about {
		/* Below the fold: skip its layout and paint until it nears the screen. */
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 900px;
		padding-top: clamp(var(--space-16), 8vw, 7rem);
	}
	.statement {
		max-width: 26em;
		margin: 0;
		font: 500 clamp(1.75rem, 1rem + 2.6vw, 3.375rem) / 1.14 var(--font-display);
		letter-spacing: -0.02em;
		text-wrap: pretty;
	}
	.statement span {
		color: var(--color-quiet);
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target-min);
		margin-top: var(--space-6);
		color: var(--color-ink);
		font-weight: var(--weight-strong);
		text-decoration: none;
	}
	.more:hover {
		color: var(--color-accent);
	}
	.more svg {
		transition: transform var(--duration-base) var(--ease-standard);
	}
	.more:hover svg {
		transform: translateX(var(--space-1));
	}
	.proof {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		margin: clamp(var(--space-16), 7vw, 6rem) 0 0;
		padding: 0;
		border-top: 1px solid var(--color-border);
		list-style: none;
	}
	.proof li {
		padding: var(--space-6) var(--space-6) var(--space-6) 0;
	}
	.proof li + li {
		padding-left: var(--space-6);
		border-left: 1px solid var(--color-border);
	}
	.proof h3 {
		margin: var(--space-4) 0 var(--space-1-5);
		font: 500 var(--text-md) var(--font-display);
	}
	.proof p {
		margin: 0;
		color: var(--color-muted);
		font-size: var(--text-base);
	}

	/* ---- The award: one line of text and the rank, set large ---- */
	.award {
		position: relative;
		isolation: isolate;
		padding-block: clamp(var(--space-10), 5vw, var(--space-16));
		margin-top: clamp(var(--space-8), 5vw, var(--space-14));
	}
	.award-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: clamp(var(--space-8), 5vw, var(--space-16));
		padding-block: var(--space-8);
		border-block: 1px solid var(--color-border);
	}
	.award-field {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.award h2 {
		max-width: 32rem;
		margin: 0;
		font: 500 clamp(1.5rem, 1rem + 1.5vw, 2.25rem) / 1.15 var(--font-display);
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.award h2 span {
		color: var(--color-quiet);
	}
	.award-figure {
		flex: none;
		margin: 0;
		font: 500 clamp(3.5rem, 2rem + 5vw, 6.5rem) / 0.9 var(--font-display);
		letter-spacing: -0.05em;
		white-space: nowrap;
	}
	.award-one {
		color: var(--color-accent);
	}
	.award-of {
		color: var(--color-quiet);
		font-size: 0.5em;
		letter-spacing: -0.02em;
	}
	/* Held until the section is in view, then the rank rises in once. */
	.armed:not(.run) .award-figure > * {
		opacity: 0;
	}
	.run .award-one {
		animation: award-rise 700ms var(--ease-standard) 100ms both;
	}
	.run .award-of {
		animation: award-rise 700ms var(--ease-standard) 250ms both;
	}
	@keyframes award-rise {
		from {
			opacity: 0;
			translate: 0 0.25em;
		}
	}

	/* ---- The reel: plain cards ---- */
	.reel-section {
		/* Below the fold: skip its layout and paint until it nears the screen. */
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 420px;
		padding-top: clamp(var(--space-16), 9vw, 7rem);
	}
	.reel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		margin-bottom: var(--space-8);
	}
	.reel-head h2 {
		margin: 0;
		font: 500 var(--text-xl) / 1.2 var(--font-display);
	}
	.reel:focus-visible {
		outline: var(--focus-ring-width) solid var(--focus-ring-color);
		outline-offset: var(--focus-ring-offset);
	}
	.reel {
		--gap: var(--space-4);
		overflow: hidden;
		padding-block: var(--space-1);
	}
	.track {
		display: flex;
		width: max-content;
		animation: reel 80s linear infinite;
	}
	.reel:hover .track,
	.reel:focus-within .track {
		animation-play-state: paused;
	}
	@keyframes reel {
		to {
			transform: translateX(-50%);
		}
	}
	.track ul {
		display: flex;
		gap: var(--gap);
		margin: 0;
		padding: 0 var(--gap) 0 0;
		list-style: none;
	}
	.card {
		flex: none;
		width: clamp(17rem, 26vw, 23rem);
		height: 18rem;
		box-sizing: border-box;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-xl);
		background: var(--color-surface);
	}
	.card figure {
		display: flex;
		flex-direction: column;
		height: 100%;
		margin: 0;
		padding: var(--space-6);
		box-sizing: border-box;
	}
	.card blockquote {
		flex: 1;
		margin: 0;
		overflow: hidden;
	}
	.card blockquote p {
		margin: 0;
		font: 500 var(--text-md) / 1.45 var(--font-display);
	}
	.card blockquote p::before {
		content: '“';
		color: var(--color-accent);
	}
	.card blockquote p::after {
		content: '”';
		color: var(--color-accent);
	}
	.card figcaption {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid var(--color-border);
		font-size: var(--text-sm);
	}
	.avatar {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		background: var(--color-neutral-tint);
		color: var(--color-neutral-ink);
		font: var(--weight-strong) var(--text-xs) / 1 var(--font-notation);
	}
	.who {
		display: grid;
	}
	.who .name {
		font-weight: var(--weight-strong);
	}
	.who .role {
		color: var(--color-muted);
	}

	/* ---- Outro: flat black ---- */
	.outro {
		/* Below the fold: skip its layout and paint until it nears the screen. */
		content-visibility: auto;
		contain-intrinsic-size: auto none auto 160px;
		padding-block: clamp(var(--space-10), 6vw, var(--space-16));
	}
	.bar-cta {
		display: flex;
		align-items: center;
		gap: var(--space-5);
		max-width: 50rem;
		margin: 0 auto;
		padding: var(--space-3) var(--space-3) var(--space-3) var(--space-5);
		border-radius: var(--radius-pill);
		background: var(--color-bar);
		color: var(--color-bar-ink);
	}
	.bar-cta svg {
		flex: none;
		width: 6rem;
		height: 2.25rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
	}
	.bar-cta p {
		flex: 1;
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.35;
	}
	.bar-cta .btn {
		background: var(--color-surface);
		color: var(--color-ink);
	}
	.bar-cta .btn:hover {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	@media (prefers-reduced-motion: reduce) {
		.reel {
			overflow-x: auto;
		}
		.track,
		.head,
		.down svg {
			animation: none;
		}
		.track ul[aria-hidden] {
			display: none;
		}
	}

	@media (max-width: 56rem) {
		.award-row {
			flex-direction: column-reverse;
			align-items: flex-start;
			gap: var(--space-4);
		}
		.hero {
			align-items: start;
			min-height: 0;
			padding-bottom: 20rem;
		}
		.split {
			grid-template-columns: minmax(0, 1fr);
		}
		.split > .rail {
			border-right: 0;
		}
		.ruler {
			display: none;
		}
		.flow > .rail {
			display: none;
		}
		.steps {
			padding: var(--space-10) var(--edge) var(--space-16);
		}
		.text {
			grid-template-columns: minmax(0, 1fr);
		}
		.window.link {
			cursor: pointer;
		}
	}
	@media (max-width: 42.5rem) {
		.proof li,
		.proof li + li {
			padding-left: 0;
			border-left: 0;
		}
		.proof li + li {
			border-top: 1px solid var(--color-border);
		}
		.bar-cta {
			flex-wrap: wrap;
			padding: var(--space-5);
			border-radius: var(--radius-2xl);
		}
		.bar-cta p {
			flex-basis: calc(100% - 7.5rem);
		}
		.bar-cta .btn {
			width: 100%;
		}
	}
</style>
