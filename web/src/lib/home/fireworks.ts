// The field behind the award on the home page: the same ASCII grid as the hero (field.ts), faint
// and still, with a firework show going off in it by itself. A rocket streaks up a column of
// glyphs and bursts: a flash, a ring with spokes, and sparks that fly out, fall and crackle as they
// die. Shells come in three colors (the accent, saffron and teal of the home page), sometimes in
// volleys. It needs no pointer.
//
// Decoration only: the canvas is hidden from assistive tech. Cheap by design:
// - the still grid is drawn once per resize into its own layer;
// - a frame visits each cell once, plus the cells near each shell and spark;
// - nothing runs while the section is off screen, and nothing moves under reduced motion.

const CELL = 26; // the pitch of the grid, in CSS pixels, as in the hero
const RAMP = ' ·.:-=+01δqε'; // from empty to dense, as in the hero
const FPS = 30;
const RISE = 420; // how long a rocket climbs, in ms
const LIFE = 1500; // how long a shell's ring lasts, in ms
const SPARK_LIFE = 1700;
const MAX_SHELLS = 12;
const MAX_SPARKS = 420;
const COLORS = ['--color-accent', '--color-stage-ember', '--color-stage-bright'];

interface Options {
	/** Boxes the field leaves empty, so the text never sits on glyphs. */
	clear: HTMLElement[];
	/** Where the first burst goes off, when the field starts. */
	first?: HTMLElement;
}

interface Shell {
	x: number;
	y: number; // where it bursts
	from: number; // where the rocket starts (the bottom edge)
	reach: number;
	born: number; // when the rocket leaves; it bursts RISE later
	spokes: number;
	turn: number;
	color: number;
	burst: boolean;
}

interface Spark {
	x: number;
	y: number;
	vx: number;
	vy: number;
	born: number;
	color: number;
	trail: number[]; // the last positions, x and y in turn
}

/** A hash of a cell, in [0, 1): the same cell always has the same grain. */
function hash(c: number, r: number, salt = 0): number {
	const h = Math.sin(c * 12.9898 + r * 78.233 + salt * 37.719) * 43758.5453;
	return h - Math.floor(h);
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (k: number) => 1 - (1 - k) ** 3;

export function startAwardFireworks(canvas: HTMLCanvasElement, opts: Options): () => void {
	const ctx = canvas.getContext('2d');
	const host = canvas.parentElement;
	if (!ctx || !host) return () => {};
	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

	let w = 0;
	let h = 0;
	let dpr = 1;
	let dot = '';
	let palette: string[] = [];
	let font = '';
	let cols = 0;
	let rows = 0;
	let blocked = new Uint8Array(0);
	let grain = new Float32Array(0);
	let heat = new Float32Array(0);
	let tint = new Uint8Array(0); // the color of the strongest light in a cell
	let peak = new Float32Array(0);

	// The still grid, drawn once per resize.
	const layer = document.createElement('canvas');
	const lctx = layer.getContext('2d')!;

	const shells: Shell[] = [];
	const sparks: Spark[] = [];
	let nextAt = 0;
	let visible = false;
	let started = false;
	let frame = 0;
	let last = 0;

	function rectIn(el: HTMLElement) {
		const a = el.getBoundingClientRect();
		const b = host!.getBoundingClientRect();
		return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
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
		dot = css.getPropertyValue('--color-field-dot').trim();
		palette = COLORS.map((name) => css.getPropertyValue(name).trim());
		font = css.getPropertyValue('--font-notation').trim();
		const clears = opts.clear.map(rectIn);
		cols = Math.ceil(w / CELL);
		rows = Math.ceil(h / CELL);
		blocked = new Uint8Array(cols * rows);
		grain = new Float32Array(cols * rows);
		heat = new Float32Array(cols * rows);
		tint = new Uint8Array(cols * rows);
		peak = new Float32Array(cols * rows);
		const pad = 12;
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
				grain[i] = hash(c, r);
			}
		paintStill();
		draw(performance.now());
	}

	/** The still grid: sparse and faint, so the show is what the eye finds. */
	function paintStill() {
		lctx.clearRect(0, 0, w, h);
		lctx.font = `500 11px ${font}`;
		lctx.textAlign = 'center';
		lctx.textBaseline = 'middle';
		lctx.fillStyle = dot;
		lctx.globalAlpha = 0.45;
		for (let r = 0; r < rows; r++)
			for (let c = 0; c < cols; c++) {
				const i = r * cols + c;
				if (blocked[i]) continue;
				const g = grain[i]!;
				if (g < 0.55) continue;
				lctx.fillText(g > 0.9 ? ':' : '·', c * CELL + CELL / 2, r * CELL + CELL / 2);
			}
		lctx.globalAlpha = 1;
	}

	/** Adds light to the cell under (x, y), and remembers the color of the strongest light. */
	function light(x: number, y: number, amount: number, color: number) {
		const c = Math.floor(x / CELL);
		const r = Math.floor(y / CELL);
		if (c < 0 || r < 0 || c >= cols || r >= rows) return;
		const i = r * cols + c;
		if (blocked[i]) return;
		heat[i] = heat[i]! + amount;
		if (amount > peak[i]!) {
			peak[i] = amount;
			tint[i] = color;
		}
	}

	function launch(now: number, at?: { x: number; y: number }, delay = 0) {
		const big = Math.min(w, h * 2.4);
		shells.push({
			x: at?.x ?? w * (0.04 + Math.random() * 0.92),
			y: at?.y ?? h * (0.18 + Math.random() * 0.5),
			from: h + CELL,
			reach: Math.max(90, Math.min(240, big * (0.24 + Math.random() * 0.18))),
			born: now + delay,
			spokes: 8 + Math.floor(Math.random() * 8),
			turn: Math.random() * Math.PI * 2,
			color: Math.floor(Math.random() * COLORS.length),
			burst: false
		});
		if (shells.length > MAX_SHELLS) shells.shift();
	}

	/** The shell breaks: sparks fly out in a ring, each a little faster or slower. */
	function explode(s: Shell, now: number) {
		s.burst = true;
		const count = 26 + Math.floor(Math.random() * 18);
		const speed = s.reach / 0.9; // px per second, so the sparks outrun the ring a little
		for (let k = 0; k < count; k++) {
			const a = (k / count) * Math.PI * 2 + Math.random() * 0.2;
			const v = speed * (0.55 + Math.random() * 0.6);
			sparks.push({
				x: s.x,
				y: s.y,
				vx: Math.cos(a) * v,
				vy: Math.sin(a) * v,
				born: now,
				// Some shells are two-toned.
				color: Math.random() < 0.25 ? (s.color + 1) % COLORS.length : s.color,
				trail: []
			});
		}
		if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS);
	}

	function update(now: number, dt: number) {
		for (const s of shells) if (!s.burst && now - s.born >= RISE) explode(s, now);
		while (shells.length && now - shells[0]!.born > RISE + LIFE) shells.shift();
		const drag = Math.exp(-2.2 * dt);
		for (const p of sparks) {
			p.trail.push(p.x, p.y);
			if (p.trail.length > 8) p.trail.splice(0, 2);
			p.vx *= drag;
			p.vy = p.vy * drag + 140 * dt; // gravity
			p.x += p.vx * dt;
			p.y += p.vy * dt;
		}
		while (sparks.length && now - sparks[0]!.born > SPARK_LIFE) sparks.shift();
	}

	function draw(now: number) {
		const g = ctx!;
		g.clearRect(0, 0, w, h);
		g.drawImage(layer, 0, 0, w, h);
		if (!shells.length && !sparks.length) return;
		heat.fill(0);
		peak.fill(0);

		for (const s of shells) {
			const t = now - s.born;
			if (t < 0) continue;
			if (t < RISE) {
				// The rocket: a short streak climbing to where it bursts.
				const k = easeOut(t / RISE);
				const y = s.from + (s.y - s.from) * k;
				const wobble = Math.sin(t * 0.05) * 2;
				light(s.x + wobble, y, 1, s.color);
				light(s.x, y + CELL, 0.55, s.color);
				light(s.x, y + CELL * 2, 0.25, s.color);
				continue;
			}
			const age = (t - RISE) / LIFE;
			if (age > 1) continue;
			const r = s.reach * easeOut(age);
			const cy = s.y + 30 * age * age; // the sag of a falling shell
			const band = 12 + 18 * age;
			const fade = (1 - age) ** 1.3;
			const span = r + band * 2;
			const c0 = Math.max(0, Math.floor((s.x - span) / CELL));
			const c1 = Math.min(cols - 1, Math.ceil((s.x + span) / CELL));
			const r0 = Math.max(0, Math.floor((cy - span) / CELL));
			const r1 = Math.min(rows - 1, Math.ceil((cy + span) / CELL));
			for (let row = r0; row <= r1; row++) {
				const y = row * CELL + CELL / 2;
				for (let c = c0; c <= c1; c++) {
					const x = c * CELL + CELL / 2;
					const d = Math.hypot(x - s.x, y - cy);
					const ring = Math.exp(-(((d - r) / band) ** 2));
					const angle = Math.atan2(y - cy, x - s.x) * s.spokes + s.turn;
					const spoke = 0.3 + 0.7 * Math.max(0, Math.cos(angle)) ** 3;
					// A big flash at the center as the shell breaks.
					const flash = age < 0.22 ? Math.exp(-((d / 40) ** 2)) * 1.4 * (1 - age / 0.22) : 0;
					const amount = (ring * spoke * 0.9 + flash) * fade;
					if (amount > 0.05) light(x, y, amount, s.color);
				}
			}
		}

		for (const p of sparks) {
			const age = (now - p.born) / SPARK_LIFE;
			const fade = (1 - age) ** 1.1;
			// Late in life a spark crackles: it blinks on and off.
			const crackle = age > 0.6 ? (Math.sin(now * 0.06 + p.vx) > 0 ? 1.2 : 0.15) : 1;
			light(p.x, p.y, fade * crackle, p.color);
			for (let k = p.trail.length - 2, n = 1; k >= 0; k -= 2, n++)
				light(p.trail[k]!, p.trail[k + 1]!, (fade * 0.55) / n, p.color);
		}

		g.font = `600 12px ${font}`;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		for (let i = 0; i < heat.length; i++) {
			const n = clamp01(heat[i]! + (grain[i]! - 0.5) * 0.1);
			if (n < 0.1) continue;
			const index = Math.min(RAMP.length - 1, 2 + Math.floor(n * (RAMP.length - 2)));
			const c = i % cols;
			const row = (i - c) / cols;
			// The lit glyph replaces the still one under it.
			g.clearRect(c * CELL, row * CELL, CELL, CELL);
			g.fillStyle = n > 0.28 ? palette[tint[i]!]! : dot;
			g.globalAlpha = 0.45 + 0.55 * n;
			g.fillText(RAMP.charAt(index), c * CELL + CELL / 2, row * CELL + CELL / 2);
		}
		g.globalAlpha = 1;
	}

	function schedule(now: number) {
		const roll = Math.random();
		if (roll < 0.18) {
			// A volley: four to six shells across the width, close together.
			const n = 4 + Math.floor(Math.random() * 3);
			for (let k = 0; k < n; k++)
				launch(
					now,
					{
						x: w * ((k + 0.5 + (Math.random() - 0.5) * 0.6) / n),
						y: h * (0.2 + Math.random() * 0.45)
					},
					k * 110
				);
			nextAt = now + 1500;
		} else if (roll < 0.5) {
			launch(now);
			launch(now, undefined, 140);
			nextAt = now + 450 + Math.random() * 300;
		} else {
			launch(now);
			nextAt = now + 260 + Math.random() * 380;
		}
	}

	function step(now: number) {
		frame = requestAnimationFrame(step);
		if (!visible || now - last < 1000 / FPS) return;
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		if (!started) {
			started = true;
			// The show opens on the rank: one shell at the figure, two beside it.
			const at = opts.first ? rectIn(opts.first) : null;
			const x = at ? at.x + at.w * 0.3 : w * 0.8;
			const y = at ? at.y + at.h / 2 : h / 2;
			launch(now, { x, y });
			launch(now, { x: x - w * 0.18, y: y - h * 0.15 }, 160);
			launch(now, { x: Math.min(w * 0.97, x + w * 0.12), y: y - h * 0.2 }, 300);
			nextAt = now + 900;
		}
		if (now >= nextAt) schedule(now);
		update(now, dt);
		draw(now);
	}

	const resizes = new ResizeObserver(measure);
	resizes.observe(host);
	const sight = new IntersectionObserver((e) => (visible = e[0]?.isIntersecting ?? false), {
		threshold: 0.3
	});
	sight.observe(host);
	document.fonts?.ready.then(measure);
	if (!reduce) frame = requestAnimationFrame(step);

	return () => {
		cancelAnimationFrame(frame);
		resizes.disconnect();
		sight.disconnect();
	};
}
