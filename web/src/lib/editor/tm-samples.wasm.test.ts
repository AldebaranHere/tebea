// Every verdict that the first-run card promises, asked of the real Turing engine (TM-M2b AC4).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import init, * as wasm from '../engine/tm-wasm/engine_tm_wasm.js';
import { createSyncTmEngine } from '../engine/tm-handlers.ts';
import type { TmEngineApi } from '../engine/tm-protocol.ts';
import { toEngineTm } from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';
import { aToBSample, sameEndsSample, successorSample } from './tm-samples.ts';
import { markSharedStops } from './tm-run.ts';

let engine: TmEngineApi;

beforeAll(async () => {
	const bytes = readFileSync(new URL('../engine/tm-wasm/engine_tm_wasm_bg.wasm', import.meta.url));
	await init({ module_or_path: bytes });
	engine = createSyncTmEngine(wasm);
});

function run(doc: TmDocument, input: string) {
	const answer = engine.simulateTm(toEngineTm(doc), input);
	if (!answer.ok) throw new Error(answer.error.key);
	const { outcome, output, trace } = answer.value;
	return { outcome, output: output.join(''), steps: trace.length };
}

describe('the Turing examples', () => {
	it('are valid machines', () => {
		for (const sample of [aToBSample, sameEndsSample, successorSample]) {
			expect(engine.validateTm(toEngineTm(sample()))).toEqual({ ok: true, value: [] });
		}
	});

	it('turns a into b', () => {
		expect(run(aToBSample(), 'ab')).toEqual({ outcome: 'accepted', output: 'bb', steps: 7 });
		expect(run(aToBSample(), '')).toEqual({ outcome: 'accepted', output: '', steps: 3 });
	});

	it('accepts exactly the strings whose first and last symbols are the same', () => {
		for (const input of ['', 'a', 'aba', 'bab']) {
			expect([input, run(sameEndsSample(), input).outcome]).toEqual([input, 'accepted']);
		}
		for (const input of ['ab', 'abb', 'baa']) {
			expect([input, run(sameEndsSample(), input).outcome]).toEqual([input, 'rejected']);
		}
	});

	it('adds one to a unary number', () => {
		expect(run(successorSample(), '11')).toEqual({ outcome: 'accepted', output: '111', steps: 7 });
		expect(run(successorSample(), '').output).toBe('1');
	});

	it('marks a step stop that the shared total of a test list may have caused', () => {
		// A machine that never halts: every string uses the whole budget of one string.
		const loop = {
			...toEngineTm(successorSample()),
			transitions: [{ from: 0, to: 0, actions: [{ read: null, write: null, move: 'S' as const }] }]
		};
		const inputs = Array.from({ length: 22 }, (_, i) => '1'.repeat(i));
		const loopOnBlank = engine.simulateTmMany(loop, inputs);
		if (!loopOnBlank.ok) throw new Error(loopOnBlank.error.key);
		const marked = markSharedStops(loopOnBlank.value);
		expect(marked.slice(0, 20).every((o) => o.result === 'stopped' && !o.shared)).toBe(true);
		expect(marked.slice(20).every((o) => o.result === 'stopped' && o.shared)).toBe(true);
	});
});
