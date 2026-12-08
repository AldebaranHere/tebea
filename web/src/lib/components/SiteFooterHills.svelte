<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';

	// The landscape above the home page footer: green hills whose sky fades into the page, with a
	// blueprint grid and an ASCII texture over them. Loaded only on the home page so app routes do
	// not pay for its canvas script and CSS.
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
		if (!land || !picture || !field) return;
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

<style>
	.land {
		position: relative;
		height: clamp(16rem, 36vw, 30rem);
		overflow: hidden;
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
	.shade {
		position: absolute;
		inset: 0;
		background: var(--hills-to-shade);
	}
	@media (prefers-reduced-motion: reduce) {
		.land img {
			opacity: 1;
			transform: none;
			transition: none;
		}
	}
</style>
