<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';

	// The landscape above the site footer, as pixels on a grid: the hills are sampled into
	// square cells with a hairline between them. The sky dissolves into the page through an ordered
	// (Bayer) dither, and the foot settles into the deep green of the footer the same way. The
	// pointer fills in the dither around it. Loaded only when the footer nears the view, and never on
	// the app routes, which have no footer.
	let land = $state<HTMLElement>();
	let field = $state<HTMLCanvasElement>();

	/** Where the picture is anchored when it is cropped, from the top (0) to the bottom (1). */
	const ANCHOR_Y = 0.08;
	// The 4 × 4 Bayer matrix: the order in which cells appear as a fade grows.
	const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

	onMount(() => {
		if (!land || !field) return;
		const box = land;
		const canvas = field;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const photo = new Image();
		photo.decoding = 'async';

		let cell = 16;
		let cols = 0;
		let rows = 0;
		let colors: string[] = [];
		let shade = '';
		let grid = '';
		let progress = reduce ? 1 : 0; // the entry: the dither rises from the foot
		let pointer: { x: number; y: number } | null = null;
		let frame = 0;
		let shown = false;

		function sample() {
			const w = box.clientWidth;
			const h = box.clientHeight;
			const dpr = Math.min(devicePixelRatio || 1, 2);
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
			const css = getComputedStyle(box);
			shade = css.getPropertyValue('--color-hills-shade').trim();
			grid = css.getPropertyValue('--color-hills-grid').trim();
			cell = w < 640 ? 12 : 16;
			cols = Math.ceil(w / cell);
			rows = Math.ceil(h / cell);
			if (!photo.naturalWidth) return;
			// Draw the picture at one pixel per cell, covering the box: each pixel is the mean of its cell.
			const small = document.createElement('canvas');
			small.width = cols;
			small.height = rows;
			const s = small.getContext('2d', { willReadFrequently: true })!;
			const scale = Math.max(cols / photo.naturalWidth, rows / photo.naturalHeight);
			const dw = photo.naturalWidth * scale;
			const dh = photo.naturalHeight * scale;
			s.imageSmoothingQuality = 'high';
			s.drawImage(photo, (cols - dw) / 2, (rows - dh) * ANCHOR_Y, dw, dh);
			const data = s.getImageData(0, 0, cols, rows).data;
			colors = Array.from(
				{ length: cols * rows },
				(_, i) => `rgb(${data[i * 4]} ${data[i * 4 + 1]} ${data[i * 4 + 2]})`
			);
		}

		function draw() {
			if (!colors.length) return;
			const g = ctx!;
			g.clearRect(0, 0, canvas.width, canvas.height);
			for (let r = 0; r < rows; r++) {
				const v = r / (rows - 1); // 0 at the top, 1 at the foot
				// The sky fades in over the top 28%; the entry raises the whole picture from the foot.
				const sky = Math.min(1, v / 0.28);
				const entry = Math.min(1, Math.max(0, (progress * 1.4 - (1 - v)) * 2.5));
				// The foot fades into the shade over the last 22%, and is all shade at the very bottom.
				const foot = Math.min(1, Math.max(0, (v - 0.8) / 0.18));
				for (let c = 0; c < cols; c++) {
					const threshold = (BAYER[(r % 4) * 4 + (c % 4)]! + 0.5) / 16;
					let fill = sky * entry;
					if (pointer) {
						const d = Math.hypot(c * cell + cell / 2 - pointer.x, r * cell + cell / 2 - pointer.y);
						fill = Math.min(1, fill + Math.max(0, 1 - d / 140) * 0.9);
					}
					if (fill <= threshold) continue;
					g.fillStyle = foot > threshold ? shade : colors[r * cols + c]!;
					g.fillRect(c * cell, r * cell, cell, cell);
					// The hairline between the pixels.
					g.fillStyle = grid;
					g.fillRect(c * cell, r * cell, cell, 1);
					g.fillRect(c * cell, r * cell, 1, cell);
				}
			}
		}

		function enter() {
			if (reduce) return draw();
			const start = performance.now();
			const run = (now: number) => {
				progress = Math.min(1, (now - start) / 1600);
				draw();
				if (progress < 1) frame = requestAnimationFrame(run);
			};
			frame = requestAnimationFrame(run);
		}

		let pending = false;
		function redraw() {
			if (pending) return;
			pending = true;
			requestAnimationFrame(() => {
				pending = false;
				draw();
			});
		}
		const move = (event: PointerEvent) => {
			if (event.pointerType === 'touch' || progress < 1) return;
			const b = box.getBoundingClientRect();
			pointer = { x: event.clientX - b.left, y: event.clientY - b.top };
			redraw();
		};
		const leave = () => {
			pointer = null;
			redraw();
		};

		const seen = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				seen.disconnect();
				shown = true;
				photo.onload = () => {
					sample();
					enter();
				};
				photo.src = asset('footer-hills.webp');
			},
			{ rootMargin: '0px 0px 10% 0px' }
		);
		seen.observe(box);

		const resizes = new ResizeObserver(() => {
			if (!shown) return;
			sample();
			draw();
		});
		resizes.observe(box);
		box.addEventListener('pointermove', move);
		box.addEventListener('pointerleave', leave);
		return () => {
			seen.disconnect();
			resizes.disconnect();
			cancelAnimationFrame(frame);
			box.removeEventListener('pointermove', move);
			box.removeEventListener('pointerleave', leave);
		};
	});
</script>

<div class="land" bind:this={land} aria-hidden="true">
	<canvas bind:this={field}></canvas>
</div>

<style>
	.land {
		position: relative;
		height: clamp(18rem, 40vw, 34rem);
		overflow: hidden;
		background: var(--color-ground);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		image-rendering: pixelated;
	}
</style>
