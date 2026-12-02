// Adapter turning a `TmDocument` into `DiagramInput` for `diagramGeometry`.
// Mirrors `pda-diagram.ts`: formats each transition as `a/b/R`, or per tape for several (blank `❑`),
// shows up to 3 lines per edge or 2 lines + `+ n lagi` when more than 3.
import { TM_BLANK } from '../tm-document.ts';
import type { TmDocument, TmTransitionEntry } from '../tm-document.ts';
import type { DiagramEdgeInput, DiagramInput } from './geometry.ts';

const MAX_EDGE_LINES = 3;

const glyph = (symbol: string | null): string => symbol ?? TM_BLANK;

/**
 * Every tape of a transition: `read/write/move` for one tape, `reads / writes / moves` for more
 * (blank `❑`).
 */
export function tmFullLabel(transition: TmTransitionEntry): string {
	const [reads, writes, moves] = [
		transition.actions.map((a) => glyph(a.read)),
		transition.actions.map((a) => glyph(a.write)),
		transition.actions.map((a) => a.move)
	].map((part) => part.join(','));
	return transition.actions.length === 1
		? `${reads}/${writes}/${moves}`
		: `${reads} / ${writes} / ${moves}`;
}

/** The label on the diagram: from three tapes on only the reads fit (the table has the full row). */
export function tmTransitionLabel(transition: TmTransitionEntry): string {
	if (transition.actions.length < 3) return tmFullLabel(transition);
	return `${transition.actions.map((a) => glyph(a.read)).join(',')} / …`;
}

/** Text of all transitions between `from` and `to` in `doc.transitions` order, joined by `; `. */
export function tmEdgeText(doc: TmDocument, from: number, to: number): string {
	return doc.transitions
		.filter((t) => t.from === from && t.to === to)
		.map(tmFullLabel)
		.join('; ');
}

/** Turns a `TmDocument` into a neutral `DiagramInput`. */
export function tmDiagram(doc: TmDocument, more: (count: number) => string): DiagramInput {
	const groups = new Map<
		string,
		{ from: number; to: number; allLines: string[]; full: string[] }
	>();
	for (const t of doc.transitions) {
		const key = `${t.from}>${t.to}`;
		const label = tmTransitionLabel(t);
		const full = tmFullLabel(t);
		const group = groups.get(key);
		if (group) {
			group.allLines.push(label);
			group.full.push(full);
		} else groups.set(key, { from: t.from, to: t.to, allLines: [label], full: [full] });
	}

	const sortedGroups = [...groups.values()].sort((a, b) => a.from - b.from || a.to - b.to);
	const edges: DiagramEdgeInput[] = sortedGroups.map(({ from, to, allLines, full }) => {
		const overflow = allLines.length > MAX_EDGE_LINES;
		const lines = !overflow ? allLines : [allLines[0]!, allLines[1]!, more(allLines.length - 2)];
		return {
			from,
			to,
			lines,
			// An edge with one line is drawn from `text`; the other edges use it as their full name.
			text: allLines.length === 1 ? allLines[0]! : full.join('; '),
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
