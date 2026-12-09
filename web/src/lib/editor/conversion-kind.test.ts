// A machine marked NDFSM whose transitions are deterministic runs as a DFSM in the operations that
// need one (survey feedback, 2026-12: minimizing, the dead state and the complement stayed disabled
// until the type was changed by hand). No engine needed: the refusals and the kind sent are checked.
import { describe, expect, it } from 'vitest';
import { documentFrom } from './diagram/samples.ts';
import type { Spec } from './diagram/samples.ts';
import type { MachineDocument } from './document.ts';
import { looksDeterministic, refusalOf, runConversion, runKind, runsAsDfsm } from './conversion.ts';
import type { ConvertEngine } from './conversion.ts';

const marked = (spec: Spec, kind: 'dfsm' | 'ndfsm'): MachineDocument => ({
	...documentFrom(spec),
	kind
});

// Ends in "ab", complete: one transition per state and symbol.
const complete: Spec = {
	alphabet: ['a', 'b'],
	states: [
		[0, 0, 'q0'],
		[100, 0, 'q1'],
		[200, 0, 'q2']
	],
	start: 0,
	accepting: [2],
	transitions: [
		[0, 'a', 1],
		[0, 'b', 0],
		[1, 'a', 1],
		[1, 'b', 2],
		[2, 'a', 1],
		[2, 'b', 0]
	]
};
// The same without the transitions back to q0: deterministic, but missing two.
const partial: Spec = {
	...complete,
	transitions: [
		[0, 'a', 1],
		[1, 'a', 1],
		[1, 'b', 2],
		[2, 'a', 1]
	]
};
const twoOnA: Spec = { ...complete, transitions: [...complete.transitions!, [0, 'a', 2]] };
const withEpsilon: Spec = { ...complete, transitions: [...complete.transitions!, [0, null, 2]] };

describe('the type an operation runs as', () => {
	it('sees a DFSM in the transitions, complete or not', () => {
		expect(looksDeterministic(documentFrom(complete))).toBe(true);
		expect(looksDeterministic(documentFrom(partial))).toBe(true);
		expect(looksDeterministic(documentFrom(twoOnA))).toBe(false);
		expect(looksDeterministic(documentFrom(withEpsilon))).toBe(false);
	});

	it('runs a deterministic NDFSM as a DFSM, and never turns a DFSM into an NDFSM', () => {
		expect(runKind(marked(complete, 'ndfsm'))).toBe('dfsm');
		expect(runKind(marked(partial, 'ndfsm'))).toBe('dfsm');
		expect(runKind(marked(twoOnA, 'ndfsm'))).toBe('ndfsm');
		expect(runKind(marked(withEpsilon, 'ndfsm'))).toBe('ndfsm');
		expect(runKind(marked(twoOnA, 'dfsm'))).toBe('dfsm');
	});

	it('no longer refuses minimize, the dead state and the complement of such a machine', () => {
		const doc = marked(complete, 'ndfsm');
		for (const op of ['minimize', 'trap', 'complement'] as const) {
			expect(refusalOf(doc, op)).toBeNull();
			expect(runsAsDfsm(doc, op)).toBe(true);
		}
		// The dead state takes a partial machine; the complement still needs a complete one.
		expect(refusalOf(marked(partial, 'ndfsm'), 'trap')).toBeNull();
		expect(refusalOf(marked(partial, 'ndfsm'), 'complement')?.key).toBe(
			'convert.reason_incomplete'
		);
		// NDFSM → DFSM is still offered for a machine marked NDFSM.
		expect(refusalOf(doc, 'determinize')).toBeNull();
		expect(runsAsDfsm(doc, 'determinize')).toBe(false);
	});

	it('still refuses a machine that really is nondeterministic', () => {
		for (const spec of [twoOnA, withEpsilon]) {
			expect(refusalOf(marked(spec, 'ndfsm'), 'minimize')?.key).toBe('convert.reason_needs_dfsm');
		}
	});

	it('sends the machine to the engine as a DFSM, and keeps the document as it is', async () => {
		const sent: string[] = [];
		const engine = new Proxy({} as ConvertEngine, {
			get: () => async (machine: { kind: string }) => {
				sent.push(machine.kind);
				return { ok: false, error: { key: 'engine.test', params: {} } };
			}
		});
		const doc = marked(complete, 'ndfsm');
		await runConversion(engine, doc, 'minimize');
		await runConversion(engine, doc, 'determinize');
		expect(sent).toEqual(['dfsm', 'ndfsm']);
		expect(doc.kind).toBe('ndfsm');
	});
});
