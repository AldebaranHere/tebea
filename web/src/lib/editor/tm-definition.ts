// The formal definition of a Turing machine in Rich's notation, M = (K, Σ, Γ, δ, s, H)
// (ADR 0073). The blank belongs to Γ, although the document leaves it out. No DOM.
import { TM_BLANK } from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';

export interface TmDefinition {
	readonly heading: string;
	/** The letter of each set and what it holds, in the order of the tuple. */
	readonly sets: readonly (readonly [string, string])[];
	/** The rejecting halting states, or null when there is none. */
	readonly rejecting: string | null;
	readonly transitions: readonly string[];
}

const setOf = (items: readonly string[]) => `{${items.join(', ')}}`;

export function tmDefinitionOf(doc: TmDocument): TmDefinition {
	const nameOf = (id: number) => doc.states.find((s) => s.id === id)?.name ?? `q${id}`;
	return {
		heading: 'M = (K, Σ, Γ, δ, s, H)',
		sets: [
			['K', setOf(doc.states.map((s) => s.name))],
			['Σ', setOf(doc.inputAlphabet)],
			['Γ', setOf([TM_BLANK, ...doc.tapeAlphabet])],
			['s', doc.start === null ? '—' : nameOf(doc.start)],
			['H', setOf(doc.accepting.map(nameOf))]
		],
		rejecting: doc.rejecting.length === 0 ? null : setOf(doc.rejecting.map(nameOf)),
		transitions: doc.transitions.map((t) => {
			const a = t.actions[0]!;
			return `((${nameOf(t.from)}, ${a.read ?? TM_BLANK}), (${nameOf(t.to)}, ${a.write ?? TM_BLANK}, ${a.move}))`;
		})
	};
}
