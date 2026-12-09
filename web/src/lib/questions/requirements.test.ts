import { describe, expect, it } from 'vitest';
import type { MachineDocument, TransitionEntry } from '#lib/editor/document.ts';
import { alphabetText, outsideSymbols, requirementsOf } from './requirements.ts';

const machine = (
	states: number,
	transitions: [number, string | null, number][],
	more: Partial<MachineDocument> = {}
): MachineDocument => ({
	schemaVersion: 1,
	title: '',
	kind: 'dfsm',
	alphabet: ['0', '1'],
	states: Array.from({ length: states }, (_, id) => ({ id, name: `q${id}`, x: 0, y: 0 })),
	start: null,
	accepting: [],
	transitions: transitions.map(([from, on, to]): TransitionEntry => ({ from, on, to })),
	nextStateId: states,
	...more
});

const dfsm = { type: 'build-dfsm' as const, alphabet: ['0', '1'] };
const met = (list: ReturnType<typeof requirementsOf>) =>
	Object.fromEntries(list.map((r) => [r.key, r.met]));

describe('requirementsOf', () => {
	it('asks nothing of a regular expression question', () => {
		expect(requirementsOf({ type: 'write-regex', alphabet: ['a'] }, machine(1, []))).toEqual([]);
	});

	it('meets nothing for an empty machine (nothing is met by having no states)', () => {
		expect(met(requirementsOf(dfsm, machine(0, [])))).toEqual({
			'req.start': false,
			'req.accepting': false,
			'req.alphabet': true,
			'req.deterministic': false,
			'req.complete': false
		});
	});

	it('meets everything for a complete DFSM over Σ', () => {
		const doc = machine(
			2,
			[
				[0, '0', 0],
				[0, '1', 1],
				[1, '0', 0],
				[1, '1', 1]
			],
			{ start: 0, accepting: [1] }
		);
		expect(Object.values(met(requirementsOf(dfsm, doc))).every(Boolean)).toBe(true);
	});

	it('names the symbols outside Σ and counts the missing transitions', () => {
		const doc = machine(2, [
			[0, '1', 1],
			[0, '2', 1]
		]);
		const list = requirementsOf(dfsm, doc);
		const alphabet = list.find((r) => r.key === 'req.alphabet')!;
		expect(alphabet.met).toBe(false);
		expect(alphabet.detail).toEqual({ key: 'req.outside', params: { symbols: '2' } });
		expect(list.find((r) => r.key === 'req.complete')!.detail).toEqual({
			key: 'req.missing',
			params: { count: 3 }
		});
	});

	it('finds ε and two targets for one symbol in a DFSM', () => {
		expect(met(requirementsOf(dfsm, machine(1, [[0, null, 0]])))['req.deterministic']).toBe(false);
		const twice = machine(2, [
			[0, '0', 0],
			[0, '0', 1]
		]);
		expect(met(requirementsOf(dfsm, twice))['req.deterministic']).toBe(false);
	});

	it('follows the constraints of the question', () => {
		const ndfsm = {
			type: 'build-ndfsm' as const,
			alphabet: ['a'],
			constraints: { allowEpsilon: false, maxStates: 1 }
		};
		const list = met(requirementsOf(ndfsm, machine(2, [[0, null, 1]])));
		expect(list['req.no_epsilon']).toBe(false);
		expect(list['req.max_states']).toBe(false);
		expect(list['req.complete']).toBeUndefined();
		const incomplete = { ...dfsm, constraints: { complete: false } };
		expect(met(requirementsOf(incomplete, machine(1, [])))['req.complete']).toBeUndefined();
	});
});

describe('helpers', () => {
	it('writes Σ as a set and sorts the outside symbols', () => {
		expect(alphabetText(['0', '1'])).toBe('{0, 1}');
		expect(
			outsideSymbols(
				['a'],
				machine(1, [
					[0, 'z', 0],
					[0, 'b', 0],
					[0, 'a', 0]
				])
			)
		).toEqual(['b', 'z']);
	});
});
