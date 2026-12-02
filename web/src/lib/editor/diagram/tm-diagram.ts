// Adapter turning a `TmDocument` into `DiagramInput` for `diagramGeometry`.
// Mirrors `pda-diagram.ts`: formats each 1-tape transition as `a/b/R` (blank `❑`),
// shows up to 3 lines per edge or 2 lines + `+ n lagi` when more than 3.
import { TM_BLANK } from '../tm-document.ts';
import type { TmDocument, TmTransitionEntry } from '../tm-document.ts';
import type { DiagramEdgeInput, DiagramInput } from './geometry.ts';

const MAX_EDGE_LINES = 3;

const glyph = (symbol: string | null): string => symbol ?? TM_BLANK;

/** Formats one Turing transition as `read/write/move` (blank `❑`). */
export function tmTransitionLabel(transition: TmTransitionEntry): string {
	const a = transition.actions[0];
	if (!a) return '';
	return `${glyph(a.read)}/${glyph(a.write)}/${a.move}`;
}

/** Text of all transitions between `from` and `to` in `doc.transitions` order, joined by `; `. */
export function tmEdgeText(doc: TmDocument, from: number, to: number): string {
	return doc.transitions
		.filter((t) => t.from === from && t.to === to)
		.map(tmTransitionLabel)
		.join('; ');
}

/** Turns a `TmDocument` into a neutral `DiagramInput`. */
export function tmDiagram(doc: TmDocument, more: (count: number) => string): DiagramInput {
	const groups = new Map<string, { from: number; to: number; allLines: string[] }>();
	for (const t of doc.transitions) {
		const key = `${t.from}>${t.to}`;
		const label = tmTransitionLabel(t);
		const group = groups.get(key);
		if (group) group.allLines.push(label);
		else groups.set(key, { from: t.from, to: t.to, allLines: [label] });
	}

	const sortedGroups = [...groups.values()].sort((a, b) => a.from - b.from || a.to - b.to);
	const edges: DiagramEdgeInput[] = sortedGroups.map(({ from, to, allLines }) => {
		const overflow = allLines.length > MAX_EDGE_LINES;
		const lines = !overflow ? allLines : [allLines[0]!, allLines[1]!, more(allLines.length - 2)];
		return {
			from,
			to,
			lines,
			text: allLines.join('; '),
			...(overflow ? { overflow: true } : {})
		};
	});

	return {
		states: doc.states,
		start: doc.start,
		accepting: doc.accepting,
		edges
	};
}

/** Maps used transition indices in `doc.transitions` to display line indices per `from>to` edge. */
export function tmTakenLines(doc: TmDocument, used: readonly number[]): Map<string, Set<number>> {
	const result = new Map<string, Set<number>>();
	if (used.length === 0) return result;

	const wanted = new Set<number>();
	for (const idx of used) {
		if (Number.isInteger(idx) && idx >= 0 && idx < doc.transitions.length) {
			wanted.add(idx);
		}
	}
	if (wanted.size === 0) return result;

	const groupPos = new Map<string, number>();
	for (let i = 0; i < doc.transitions.length; i++) {
		const t = doc.transitions[i]!;
		const key = `${t.from}>${t.to}`;
		const pos = groupPos.get(key) ?? 0;
		groupPos.set(key, pos + 1);
		if (!wanted.has(i)) continue;
		const line = Math.min(pos, MAX_EDGE_LINES - 1);
		let lines = result.get(key);
		if (!lines) {
			lines = new Set<number>();
			result.set(key, lines);
		}
		lines.add(line);
	}
	return result;
}
