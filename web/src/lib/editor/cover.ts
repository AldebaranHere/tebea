// Test strings made from the machine itself: for every transition, the shortest string that walks
// it, so that a run of the list passes through every edge and every reachable state once. Students
// asked for strings that "trace each node" to find edge cases (survey feedback, 2026-12). No DOM and
// no engine: a breadth-first search over the document, where ε costs nothing.
import type { MachineDocument } from './document.ts';

/** The strings, written the way the engine reads them, shortest first, at most `limit` of them. */
export function coverStrings(doc: MachineDocument, limit: number): string[] {
	if (doc.start === null || limit <= 0) return [];
	const order = new Map(doc.alphabet.map((symbol, i) => [symbol, i]));
	// The shortest list of symbols that reaches each state. ε-transitions cost nothing, so a 0-1
	// breadth-first search: an ε step goes to the front of the queue, a symbol to the back.
	const path = new Map<number, string[]>([[doc.start, []]]);
	const queue: number[] = [doc.start];
	while (queue.length > 0) {
		const state = queue.shift()!;
		const here = path.get(state)!;
		for (const t of doc.transitions) {
			if (t.from !== state) continue;
			const there = t.on === null ? here : [...here, t.on];
			const known = path.get(t.to);
			if (known !== undefined && known.length <= there.length) continue;
			path.set(t.to, there);
			if (t.on === null) queue.unshift(t.to);
			else queue.push(t.to);
		}
	}

	const found = new Map<string, string[]>();
	const keep = (symbols: string[]) => found.set(symbols.join('\u0000'), symbols);
	keep([]);
	for (const symbols of path.values()) keep(symbols);
	for (const t of doc.transitions) {
		const before = path.get(t.from);
		if (before !== undefined && t.on !== null) keep([...before, t.on]);
	}

	const rank = (s: string[]) => s.map((symbol) => order.get(symbol) ?? Number.MAX_SAFE_INTEGER);
	const sorted = [...found.values()].sort((a, b) => {
		if (a.length !== b.length) return a.length - b.length;
		const ra = rank(a);
		const rb = rank(b);
		for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i]! - rb[i]!;
		return 0;
	});
	// One character per symbol is read character by character; otherwise symbols are separated by a
	// space (the engine's rule, `Alphabet::tokenize`).
	const single = doc.alphabet.every((symbol) => [...symbol].length === 1);
	return sorted.slice(0, limit).map((s) => s.join(single ? '' : ' '));
}
