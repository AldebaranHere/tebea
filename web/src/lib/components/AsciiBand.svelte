<script lang="ts">
	import { onMount } from 'svelte';

	// A band of ASCII over a hairline grid, at the foot of every page with a footer, just above the pixel hills
	// of the footer. It grows denser toward the bottom so that it hands over to the landscape. The
	// pointer sends rings through it, and the glyphs a ring passes light up in the accent and read as
	// the symbols of a machine (0, 1, δ, q). Decoration only.
	let band = $state<HTMLElement>();
	let field = $state<HTMLCanvasElement>();

	const CW = 12;
	const CH = 18;
	const RAMP = ' ·.:-=+*';
	const LIT = '01δqε';

	onMount(() => {
		if (!band || !field) return;
		const box = band;
		const canvas = field;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let w = 0;
		let h = 0;
		let cols = 0;
		let rows = 0;
		let ink = '';
		let accent = '';
		let font = '';
		const rings: { x: number; y: number; t: number }[] = [];
		let visible = false;
		let frame = 0;
		let last = 0;
		let lastRing = 0;
		const t0 = performance.now();

		function measure() {
			const dpr = Math.min(devicePixelRatio || 1, 2);
			w = box.clientWidth;
			h = box.clientHeight;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
			const css = getComputedStyle(box);
			ink = css.getPropertyValue('--color-field-dot').trim();
			accent = css.getPropertyValue('--color-accent').trim();
			font = css.getPropertyValue('--font-notation').trim();
			cols = Math.ceil(w / CW);
			rows = Math.ceil(h / CH);
			draw(performance.now());
		}

		function draw(now: number) {
			const g = ctx!;
			const time = reduce ? 3 : (now - t0) / 1000;
			g.clearRect(0, 0, w, h);
			g.font = `500 12px ${font}`;
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			for (let r = 0; r < rows; r++) {
				const y = r * CH + CH / 2;
				const depth = r / Math.max(1, rows - 1); // denser toward the foot
				for (let c = 0; c < cols; c++) {
					const x = c * CW + CW / 2;
					const hsh = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
					const grain = hsh - Math.floor(hsh) - 0.5;
					const wave = Math.sin(c * 0.07 - time * 0.6 + Math.sin(r * 0.5 + time * 0.2) * 1.4);
					let n = 0.15 + depth * 0.7 + wave * 0.18 + grain * 0.35;
					let lit = 0;
					for (const ring of rings) {
						const age = (now - ring.t) / 1000;
						const d = Math.hypot(x - ring.x, y - ring.y) - age * 340;
						lit = Math.max(lit, Math.exp(-((d / 22) ** 2)) * Math.max(0, 1 - age / 1.6));
					}
					n = Math.min(1, n + lit * 0.6);
					if (lit > 0.35) {
						g.globalAlpha = Math.min(1, 0.4 + lit);
						g.fillStyle = accent;
						g.fillText(LIT.charAt(Math.floor((grain + 0.5) * LIT.length)), x, y);
						continue;
					}
					const index = Math.floor(n * RAMP.length);
					if (index <= 0) continue;
					g.globalAlpha = 0.3 + 0.6 * n;
					g.fillStyle = ink;
					g.fillText(RAMP.charAt(Math.min(RAMP.length - 1, index)), x, y);
				}
			}
			g.globalAlpha = 1;
		}

		function step(now: number) {
			frame = requestAnimationFrame(step);
			if (!visible || now - last < 50) return;
			last = now;
			while (rings.length && now - rings[0]!.t > 1600) rings.shift();
			draw(now);
		}

		const move = (event: PointerEvent) => {
			const now = performance.now();
			if (reduce || now - lastRing < 140) return;
			lastRing = now;
			const b = box.getBoundingClientRect();
			rings.push({ x: event.clientX - b.left, y: event.clientY - b.top, t: now });
		};

		const sight = new IntersectionObserver((e) => (visible = e[0]?.isIntersecting ?? false));
		sight.observe(box);
		const resizes = new ResizeObserver(measure);
		resizes.observe(box);
		box.addEventListener('pointermove', move);
		if (!reduce) frame = requestAnimationFrame(step);
		return () => {
			cancelAnimationFrame(frame);
			sight.disconnect();
			resizes.disconnect();
			box.removeEventListener('pointermove', move);
		};
	});
</script>

<div class="band" bind:this={band} aria-hidden="true">
	<canvas bind:this={field}></canvas>
</div>

<style>
	.band {
		position: relative;
		height: calc(8 * 18px);
		border-top: 1px solid var(--color-border);
		background-image:
			linear-gradient(var(--color-border) 1px, transparent 1px),
			linear-gradient(90deg, var(--color-border) 1px, transparent 1px);
		background-size: calc(12px * 8) calc(18px * 2);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
</style>
