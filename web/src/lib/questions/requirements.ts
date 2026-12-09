// What a question asks of the form of a machine, checked live while the student builds: a start state, an
// accepting state, only the symbols of Σ, and the constraints of the question (deterministic, complete,
// no ε, at most n states). It says nothing about the language: that is the work of "Periksa jawaban"
// (grade.ts, in the engine). These checks are plain and fast, so they run on every change in the page.
import type { MessageKey } from '#lib/i18n/id.ts';
import type { Params } from '#lib/i18n/translate.ts';
import type { MachineDocument } from '#lib/editor/document.ts';
import type { Question } from './types.ts';

export interface Requirement {
	key: MessageKey;
	params: Params;
	met: boolean;
	/** Why it is not met yet, when that helps (the symbols outside Σ, the number of missing transitions). */
	detail?: { key: MessageKey; params: Params };
}

export type RequirementQuestion = Pick<Question, 'type' | 'alphabet' | 'constraints'>;

/** Σ written as a set: `{0, 1}`. */
export const alphabetText = (alphabet: readonly string[]) => `{${alphabet.join(', ')}}`;

/** The symbols of the machine's transitions that are not in Σ, in the order of Σ's text, then the rest. */
export function outsideSymbols(alphabet: readonly string[], doc: MachineDocument): string[] {
	const allowed = new Set(alphabet);
	const outside = new Set<string>();
	for (const transition of doc.transitions) {
		if (transition.on !== null && !allowed.has(transition.on)) outside.add(transition.on);
	}
	return [...outside].sort();
}

export function requirementsOf(question: RequirementQuestion, doc: MachineDocument): Requirement[] {
	if (question.type === 'write-regex') return [];
	const has = doc.states.length > 0;
	const c = question.constraints;
	const list: Requirement[] = [
		{ key: 'req.start', params: {}, met: doc.start !== null },
		{ key: 'req.accepting', params: {}, met: doc.accepting.length > 0 }
	];

	const outside = outsideSymbols(question.alphabet, doc);
	list.push({
		key: 'req.alphabet',
		params: { alphabet: alphabetText(question.alphabet) },
		met: outside.length === 0,
		...(outside.length > 0
			? { detail: { key: 'req.outside', params: { symbols: outside.join(', ') } } }
			: {})
	});

	if (question.type === 'build-dfsm') {
		const seen = new Set<string>();
		let deterministic = true;
		for (const transition of doc.transitions) {
			const key = `${transition.from}\u0000${transition.on}`;
			if (transition.on === null || seen.has(key)) deterministic = false;
			seen.add(key);
		}
		list.push({ key: 'req.deterministic', params: {}, met: has && deterministic });

		if (c?.complete !== false) {
			let missing = 0;
			for (const state of doc.states) {
				for (const symbol of question.alphabet) {
					if (!seen.has(`${state.id}\u0000${symbol}`)) missing += 1;
				}
			}
			list.push({
				key: 'req.complete',
				params: {},
				met: has && missing === 0,
				...(has && missing > 0
					? { detail: { key: 'req.missing', params: { count: missing } } }
					: {})
			});
		}
	} else if (c?.allowEpsilon === false) {
		list.push({
			key: 'req.no_epsilon',
			params: {},
			met: doc.transitions.every((transition) => transition.on !== null)
		});
	}

	if (c?.maxStates !== undefined) {
		list.push({
			key: 'req.max_states',
			params: { count: c.maxStates },
			met: has && doc.states.length <= c.maxStates
		});
	}
	return list;
}
