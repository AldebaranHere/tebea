// The field behind the hero of the home page: an ASCII grid across the whole width, drifting
// slowly, and a lens that follows the pointer. Under the lens the glyphs open into tiles, and the
// tiles show the real Sandbox, as if the page were a sheet laid over it. Without a pointer (a phone,
// or the pointer elsewhere) the lens wanders on the right by itself.
//
// Decoration only: the canvas is hidden from assistive tech. Cheap by design:
// - the glyphs are drawn into a cached layer a few times a second, not every frame;
// - a frame copies that layer, then visits only the cells inside the lens's bounding box;
// - the picture is revealed with one clip path and one image copy, not one per tile;
// - nothing runs while the hero is off screen, or while the lens is at rest under reduced motion.

const CELL = 26; // the pitch of the grid, in CSS pixels
const RAMP = ' ·.:-=+01δqε'; // from empty to dense
const FPS = 30;
const GLYPH_MS = 140; // how often the drifting glyph layer is redrawn

interface Options {
	/** The picture under the page: a screenshot of the Sandbox. */
	src: string;
	/** Boxes the field leaves empty, so the text never sits on glyphs or tiles. */
	clear: HTMLElement[];
}

/** A hash of a cell, in [0, 1): the same cell always has the same grain. */
function hash(c: number, r: number, salt = 0): number {
	const h = Math.sin(c * 12.9898 + r * 78.233 + salt * 37.719) * 43758.5453;
	return h - Math.floor(h);
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function startHeroField(canvas: HTMLCanvasElement, opts: Options): () => void {
	const ctx = canvas.getContext('2d');
	const host = canvas.parentElement;
	if (!ctx || !host) return () => {};
	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

	let w = 0;
	let h = 0;
	let dpr = 1;
	let glyph = '';
	let edge = '';
	let font = '';
	let cols = 0;
	let rows = 0;
	// Per cell, computed once per resize: under the text, the grain of the glyphs, the grain of the rim.
	let blocked = new Uint8Array(0);
	let grain = new Float32Array(0);
	let rim = new Float32Array(0);

	// The glyphs, drawn into their own canvas a few times a second.
	const layer = document.createElement('canvas');
	const lctx = layer.getContext('2d')!;
	let layerAt = -Infinity;

	// The picture, scaled once to cover the hero, so revealing it is one cheap copy.
	const photo = new Image();
	photo.decoding = 'async';
	let sheet: HTMLCanvasElement | null = null;

	// The lens: where it is, how large, and how open.
	const lens = { x: 0, y: 0, r: 180, open: 0.7 };
	let aim: { x: number; y: number } | null = null; // the pointer, when it is over the hero
	let lastPointer = 0;
	let visible = true;
	let frame = 0;
	let last = 0;
	const t0 = performance.now();

	function rectIn(el: HTMLElement) {
		const a = el.getBoundingClientRect();
		const b = host!.getBoundingClientRect();
		return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
	}

	/** The resting place of the lens: right of the text, or under it on a narrow screen. */
	function home(time: number) {
		const wide = w > 900;
		const cx = wide ? w * 0.76 : w * 0.5;
		const cy = wide ? h * 0.5 : h * 0.82;
		if (reduce) return { x: cx, y: cy };
		return {
			x: cx + Math.sin(time * 0.23) * w * (wide ? 0.07 : 0.22),
			y: cy + Math.sin(time * 0.31 + 1) * h * (wide ? 0.1 : 0.05)
		};
	}

	function makeSheet() {
		if (!photo.naturalWidth || !w) return;
		sheet = document.createElement('canvas');
		sheet.width = Math.round(w * dpr);
		sheet.height = Math.round(h * dpr);
		const g = sheet.getContext('2d')!;
		// Cover the hero, anchored at the top left: the side panel and the canvas stay in view.
		const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight) * dpr;
		g.imageSmoothingQuality = 'high';
		g.drawImage(photo, 0, 0, photo.naturalWidth * scale, photo.naturalHeight * scale);
	}

	function measure() {
		dpr = Math.min(devicePixelRatio || 1, 2);
		w = host!.clientWidth;
		h = host!.clientHeight;
		for (const c of [canvas, layer]) {
			c.width = Math.round(w * dpr);
			c.height = Math.round(h * dpr);
		}
		ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
		lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const css = getComputedStyle(host!);
		glyph = css.getPropertyValue('--color-field-dot').trim();
		edge = css.getPropertyValue('--color-border').trim();
		font = css.getPropertyValue('--font-notation').trim();
		const clears = opts.clear.map(rectIn);
		cols = Math.ceil(w / CELL);
		rows = Math.ceil(h / CELL);
		blocked = new Uint8Array(cols * rows);
		grain = new Float32Array(cols * rows);
		rim = new Float32Array(cols * rows);
		const pad = 10;
		for (let r = 0; r < rows; r++)
			for (let c = 0; c < cols; c++) {
				const i = r * cols + c;
				const x = c * CELL + CELL / 2;
				const y = r * CELL + CELL / 2;
				blocked[i] = clears.some(
					(b) => x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad
				)
					? 1
					: 0;
				grain[i] = hash(c, r) - 0.5;
				rim[i] = hash(c, r, 3) - 0.5;
			}
		lens.r = Math.max(120, Math.min(230, w * 0.15));
		if (!lens.x) Object.assign(lens, home(0));
		makeSheet();
		layerAt = -Infinity;
		draw(performance.now());
	}

	/** The glyph layer: a slow wave over the grid, with grain, denser to the right. */
	function paintGlyphs(time: number) {
		lctx.clearRect(0, 0, w, h);
		lctx.font = `500 11px ${font}`;
		lctx.textAlign = 'center';
		lctx.textBaseline = 'middle';
		lctx.fillStyle = glyph;
		const drift = reduce ? 4 : time;
		for (let r = 0; r < rows; r++) {
			const y = r * CELL + CELL / 2;
			const rowWave = r * 0.17 - drift * 0.27;
			for (let c = 0; c < cols; c++) {
				const i = r * cols + c;
				if (blocked[i]) continue;
				const wave =
					Math.sin(c * 0.11 + drift * 0.35) * Math.cos(rowWave) +
					Math.sin((c + r) * 0.05 + drift * 0.18);
				const n = clamp01(
					(wave + 2) / 4 + 0.35 * (c / cols) + 0.15 * (r / rows) - 0.3 + grain[i]! * 0.45
				);
				const index = Math.floor(n * RAMP.length);
				if (index <= 1) continue;
				// Four steps of opacity are plenty, and spare the canvas a state change per glyph.
				lctx.globalAlpha = 0.35 + Math.round(n * 4) * 0.13;
				lctx.fillText(RAMP.charAt(Math.min(RAMP.length - 1, index)), c * CELL + CELL / 2, y);
			}
		}
		lctx.globalAlpha = 1;
	}

	function draw(now: number) {
		const g = ctx!;
		if (now - layerAt > GLYPH_MS) {
			paintGlyphs((now - t0) / 1000);
			layerAt = now;
		}
		g.clearRect(0, 0, w, h);
		g.drawImage(layer, 0, 0, w, h);
		if (!sheet) return;

		// The lens: only the cells in its bounding box. A cell is 1 in the middle, 0 past the rim;
		// the rim is ragged by the grain.
		const reach = lens.r * (0.35 + 0.65 * lens.open);
		const span = reach * 1.3;
		const c0 = Math.max(0, Math.floor((lens.x - span) / CELL));
		const c1 = Math.min(cols - 1, Math.ceil((lens.x + span) / CELL));
		const r0 = Math.max(0, Math.floor((lens.y - span) / CELL));
		const r1 = Math.min(rows - 1, Math.ceil((lens.y + span) / CELL));
		const tiles = new Path2D();
		let any = false;
		for (let r = r0; r <= r1; r++) {
			const y = r * CELL + CELL / 2;
			for (let c = c0; c <= c1; c++) {
				const i = r * cols + c;
				if (blocked[i]) continue;
				const x = c * CELL + CELL / 2;
				const k = clamp01(
					(reach - Math.hypot(x - lens.x, y - lens.y)) / (reach * 0.45) + rim[i]! * 0.5
				);
				if (k <= 0.04) continue;
				const s = k * k * (3 - 2 * k);
				const size = 3 + (CELL - 5) * s;
				const radius = size / 2 - (size / 2 - 3) * s;
				// The tile replaces the glyph of its cell.
				g.clearRect(c * CELL, r * CELL, CELL, CELL);
				tiles.roundRect(x - size / 2, y - size / 2, size, size, radius);
				any = true;
			}
		}
		if (!any) return;
		const bx = c0 * CELL;
		const by = r0 * CELL;
		const bw = (c1 - c0 + 1) * CELL;
		const bh = (r1 - r0 + 1) * CELL;
		g.save();
		g.clip(tiles);
		g.drawImage(sheet, bx * dpr, by * dpr, bw * dpr, bh * dpr, bx, by, bw, bh);
		g.restore();
		// A hairline round each tile, so the white of the Sandbox reads as tiles on the light page.
		g.strokeStyle = edge;
		g.lineWidth = 1;
		g.stroke(tiles);
	}

	function step(now: number) {
		frame = requestAnimationFrame(step);
		if (!visible || now - last < 1000 / FPS) return;
		last = now;
		const here = aim !== null && now - lastPointer < 4000;
		const target = here && aim ? aim : home((now - t0) / 1000);
		// A soft spring: quick to follow, never a jump.
		lens.x += (target.x - lens.x) * 0.2;
		lens.y += (target.y - lens.y) * 0.2;
		lens.open += ((here ? 1 : 0.7) - lens.open) * 0.12;
		draw(now);
	}

	const move = (event: PointerEvent) => {
		if (event.pointerType === 'touch') return;
		const b = host.getBoundingClientRect();
		aim = { x: event.clientX - b.left, y: event.clientY - b.top };
		lastPointer = performance.now();
		if (reduce) {
			Object.assign(lens, aim, { open: 1 });
			draw(lastPointer);
		}
	};
	const leave = () => {
		aim = null;
		if (reduce) {
			Object.assign(lens, home(0), { open: 0.7 });
			draw(performance.now());
		}
	};

	photo.onload = () => {
		makeSheet();
		draw(performance.now());
	};
	photo.src = opts.src;

	host.addEventListener('pointermove', move, { passive: true });
	host.addEventListener('pointerleave', leave);
	const resizes = new ResizeObserver(measure);
	resizes.observe(host);
	const sight = new IntersectionObserver((e) => (visible = e[0]?.isIntersecting ?? true));
	sight.observe(host);
	document.fonts?.ready.then(measure);
	if (!reduce) frame = requestAnimationFrame(step);

	return () => {
		cancelAnimationFrame(frame);
		resizes.disconnect();
		sight.disconnect();
		host.removeEventListener('pointermove', move);
		host.removeEventListener('pointerleave', leave);
	};
}
