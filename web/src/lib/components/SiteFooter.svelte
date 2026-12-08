<script lang="ts">
	import { onMount } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.svelte.ts';

	// The footer of the site. On the home page (`scenic`) it stands under a landscape: green hills whose sky
	// fades into the page, so the page runs into the hills, with a blueprint grid and an ASCII texture
	// over them (the same notation glyphs as the demo of the home page). The glyphs are read from the
	// picture itself: each cell of the texture takes the brightness of the hills under it. They are drawn
	// once, row by row from the bottom, when the landscape comes into view, and again (at once) when the
	// window changes size. Nothing moves after that, and with reduced motion they are drawn at once.
	let { scenic = false }: { scenic?: boolean } = $props();

	let land = $state<HTMLElement>();
	let picture = $state<HTMLImageElement>();
	let field = $state<HTMLCanvasElement>();
	let shown = $state(false);

	const RAMP = ' .·:-=+*01δq';
	const CW = 10;
	const CH = 16;
	/** Where the picture is anchored when it is cropped (the CSS `object-position`). */
	const ANCHOR_Y = 0.7;

	onMount(() => {
		if (!scenic || !land || !picture || !field) return;
		const box = land;
		const img = picture;
		const canvas = field;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		let frame = 0;
		let lums: Float32Array | null = null;
		let cols = 0;
		let rows = 0;

		// The brightness of the picture at each cell, with the crop of `object-fit: cover`.
		function sample() {
			const w = box.clientWidth;
			const h = box.clientHeight;
			const dpr = Math.min(devicePixelRatio || 1, 2);
			canvas.width = w * dpr;
			canvas.height = h * dpr;
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
			const style = getComputedStyle(box);
			ctx!.font = `500 12px ${style.getPropertyValue('--font-notation').trim() || 'monospace'}`;
			ctx!.textAlign = 'center';
			ctx!.textBaseline = 'middle';
			ctx!.fillStyle = style.getPropertyValue('--color-hills-glyph').trim();
			cols = Math.ceil(w / CW);
			rows = Math.ceil(h / CH);
			const small = document.createElement('canvas');
			small.width = cols;
			small.height = rows;
			const sctx = small.getContext('2d', { willReadFrequently: true });
			if (!sctx || !img.naturalWidth) return (lums = null);
			const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
			const dw = img.naturalWidth * scale;
			const dh = img.naturalHeight * scale;
			sctx.drawImage(img, (w - dw) / 2 / CW, ((h - dh) * ANCHOR_Y) / CH, dw / CW, dh / CH);
			const data = sctx.getImageData(0, 0, cols, rows).data;
			lums = new Float32Array(cols * rows);
			for (let i = 0; i < cols * rows; i++) {
				lums[i] =
					(0.2126 * data[i * 4]! + 0.7152 * data[i * 4 + 1]! + 0.0722 * data[i * 4 + 2]!) / 255;
			}
		}

		// Rows from `from` to the bottom. Bright grass gets light marks, the shade between the hills dense ones.
		function draw(from: number) {
			if (!lums) return;
			ctx!.clearRect(0, 0, canvas.width, canvas.height);
			for (let r = Math.max(0, from); r < rows; r++) {
				const y = r * CH + CH / 2;
				for (let c = 0; c < cols; c++) {
					const l = lums[r * cols + c]!;
					const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
					const n = Math.min(1, Math.max(0, 1 - l + (hash - Math.floor(hash) - 0.5) * 0.25));
					const index = Math.floor(n * RAMP.length);
					if (index <= 0) continue;
					ctx!.globalAlpha = 0.22 + l * 0.5;
					ctx!.fillText(RAMP.charAt(Math.min(RAMP.length - 1, index)), c * CW + CW / 2, y);
				}
			}
		}

		function reveal() {
			sample();
			if (reduce) return draw(0);
			const start = performance.now();
			const run = (now: number) => {
				const p = Math.min(1, (now - start) / 1400);
				const eased = 1 - (1 - p) ** 3;
				draw(Math.floor(rows * (1 - eased)));
				if (p < 1) frame = requestAnimationFrame(run);
			};
			frame = requestAnimationFrame(run);
		}

		const ready = () => (img.complete ? Promise.resolve() : img.decode().catch(() => {}));
		const seen = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				seen.disconnect();
				shown = true;
				void ready().then(reveal);
			},
			{ rootMargin: '0px 0px -15% 0px' }
		);
		seen.observe(box);

		let timer = 0;
		const resized = () => {
			clearTimeout(timer);
			timer = window.setTimeout(() => {
				if (!shown) return;
				cancelAnimationFrame(frame);
				sample();
				draw(0);
			}, 150);
		};
		window.addEventListener('resize', resized);
		return () => {
			seen.disconnect();
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			window.removeEventListener('resize', resized);
		};
	});
</script>

<footer class="site-footer" class:scenic>
	{#if scenic}
		<div class="land" class:shown bind:this={land} aria-hidden="true">
			<img
				bind:this={picture}
				src={asset('footer-hills.webp')}
				alt=""
				width="1199"
				height="672"
				loading="lazy"
				decoding="async"
			/>
			<span class="grid"></span>
			<canvas bind:this={field}></canvas>
			<span class="shade"></span>
		</div>
	{/if}
	<div class="inner">
		<div class="brand-row">
			<span class="brand-name">{t('app.name')}</span>
			<span class="brand-sep" aria-hidden="true">·</span>
			<span class="brand-tagline">{t('footer.tagline')}</span>
		</div>

		<nav class="footer-links" aria-label={t('footer.about')}>
			<a href={resolve('/tentang')}>{t('footer.about')}</a>
			<span aria-hidden="true">·</span>
			<a href="https://github.com/AldebaranHere/tebea" target="_blank" rel="noopener noreferrer">
				{t('footer.github')}
			</a>
		</nav>

		<div class="meta-row">
			<span>{t('footer.code_license')}</span>
			<span aria-hidden="true">·</span>
			<span>{t('footer.content_license')}</span>
			<span aria-hidden="true">·</span>
			<span>{t('app.privacy')}</span>
		</div>
	</div>
</footer>

<style>
	.site-footer {
		border-top: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-muted);
		font-size: var(--text-sm);
		padding: var(--space-6) var(--space-4);
	}

	.inner {
		max-width: 72rem;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.brand-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		color: var(--color-ink);
	}

	.brand-name {
		font-weight: 600;
	}

	.brand-sep {
		color: var(--color-muted);
	}

	.brand-tagline {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.footer-links a {
		color: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.footer-links a:hover {
		color: var(--color-accent-hover, var(--color-accent));
	}

	.meta-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-xs);
		color: var(--color-muted);
	}

	/* ---- The home page: the landscape, and the footer on the deep green under it ---- */
	.scenic {
		position: relative;
		padding: 0 0 var(--space-8);
		border-top: 0;
		background: var(--color-hills-shade);
		color: var(--color-hills-muted);
	}
	.land {
		position: relative;
		height: clamp(16rem, 36vw, 30rem);
		overflow: hidden;
		/* The page runs into the hills: the sky fades out at the top, over the ground of the page. */
		background: var(--color-ground);
	}
	.land img,
	.land canvas,
	.land .grid {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		-webkit-mask-image: var(--hills-fade);
		mask-image: var(--hills-fade);
	}
	.land img {
		object-fit: cover;
		object-position: 50% 70%;
		opacity: 0;
		transform: scale(1.06);
		transition:
			opacity 1.2s var(--ease-standard),
			transform 2.4s var(--ease-standard);
	}
	.land.shown img {
		opacity: 1;
		transform: none;
	}
	/* The blueprint grid: only over the hills, fading in toward the ground. */
	.grid {
		background-image:
			linear-gradient(var(--color-hills-grid) 1px, transparent 1px),
			linear-gradient(90deg, var(--color-hills-grid) 1px, transparent 1px);
		background-size: 36px 36px;
		background-position: center bottom;
	}
	.land .grid {
		-webkit-mask-image: var(--hills-grid-fade);
		mask-image: var(--hills-grid-fade);
	}
	.land canvas {
		mix-blend-mode: overlay;
	}
	/* The hills go down into the green of the footer. */
	.shade {
		position: absolute;
		inset: 0;
		background: var(--hills-to-shade);
	}
	.scenic .inner {
		position: relative;
		margin-top: calc(-1 * var(--space-10));
		padding: 0 var(--space-4);
	}
	.scenic .brand-row,
	.scenic .brand-name {
		color: var(--color-hills-ink);
	}
	.scenic .brand-name {
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}
	.scenic .brand-sep,
	.scenic .brand-tagline,
	.scenic .meta-row {
		color: var(--color-hills-muted);
	}
	.scenic .footer-links a {
		color: var(--color-hills-link);
	}
	.scenic .footer-links a:hover {
		color: var(--color-hills-ink);
	}
	.scenic a:focus-visible {
		outline: var(--focus-ring-width) solid var(--color-hills-ink);
		outline-offset: var(--focus-ring-offset);
	}
	@media (prefers-reduced-motion: reduce) {
		.land img {
			opacity: 1;
			transform: none;
			transition: none;
		}
	}
</style>
