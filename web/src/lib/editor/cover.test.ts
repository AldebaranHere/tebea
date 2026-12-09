import { describe, expect, it } from 'vitest';
import { coverStrings } from './cover.ts';
import { documentFrom } from './diagram/samples.ts';

// Ends in "10": q0 -1-> q1 -0-> q2, with the loops that make it complete.
const endsIn10 = documentFrom({
	alphabet: ['0', '1'],
	states: [
		[0, 0, 'q0'],
		[100, 0, 'q1'],
		[200, 0, 'q2']
	],
	start: 0,
	accepting: [2],
	transitions: [
		[0, '0', 0],
		[0, '1', 1],
		[1, '0', 2],
		[1, '1', 1],
		[2, '0', 0],
		[2, '1', 1]
	]
});

describe('coverStrings', () => {
	it('walks every transition once, shortest first, with ε first', () => {
		expect(coverStrings(endsIn10, 50)).toEqual(['', '0', '1', '10', '11', '100', '101']);
	});

	it('every transition is the last step of one of the strings', () => {
		const strings = coverStrings(endsIn10, 50);
		const walked = new Set<string>();
		for (const s of strings) {
			let state = 0;
			for (const c of s) {
				const t = endsIn10.transitions.find((x) => x.from === state && x.on === c)!;
				walked.add(`${t.from}${t.on}${t.to}`);
				state = t.to;
			}
		}
		expect(walked.size).toBe(endsIn10.transitions.length);
	});

	it('crosses ε for free and skips what cannot be reached', () => {
		const doc = documentFrom({
			alphabet: ['a'],
			states: [
				[0, 0],
				[100, 0],
				[200, 0],
				[300, 0]
			],
			start: 0,
			transitions: [
				[0, null, 1],
				[1, 'a', 2],
				[3, 'a', 3]
			]
		});
		expect(coverStrings(doc, 50)).toEqual(['', 'a']);
	});

	it('separates symbols of several characters with a space, as the engine reads them', () => {
		const doc = documentFrom({
			alphabet: ['num', '+'],
			states: [
				[0, 0],
				[100, 0]
			],
			start: 0,
			transitions: [
				[0, 'num', 1],
				[1, '+', 0]
			]
		});
		expect(coverStrings(doc, 50)).toEqual(['', 'num', 'num +']);
	});

	it('gives nothing without a start state, and stops at the limit', () => {
		expect(coverStrings({ ...endsIn10, start: null }, 50)).toEqual([]);
		expect(coverStrings(endsIn10, 3)).toEqual(['', '0', '1']);
	});
});
