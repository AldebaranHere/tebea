// Full path inside the Turing worker, using the real Turing WASM module: typed call -> text -> WASM -> JSON.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import init, * as wasm from './tm-wasm/engine_tm_wasm.js';
import { createSyncTmEngine, createTmHandlers, runTm } from './tm-handlers.ts';
import type { TmHandlers } from './tm-handlers.ts';
import type { Tm, TmJff, TmJffExport, TmSimulationReport } from './types.ts';

const machineA: Tm = {
	schemaVersion: 1,
	kind: 'tm',
	tapes: 1,
	headStart: 'blankBefore',
	inputAlphabet: ['a', 'b'],
	tapeAlphabet: ['a', 'b'],
	states: [0, 1, 2, 3],
	start: 0,
	halting: [3],
	rejecting: [],
	transitions: [
		{ from: 0, to: 1, actions: [{ read: null, write: null, move: 'R' }] },
		{ from: 1, to: 2, actions: [{ read: null, write: null, move: 'L' }] },
		{ from: 1, to: 1, actions: [{ read: 'a', write: 'b', move: 'R' }] },
		{ from: 1, to: 1, actions: [{ read: 'b', write: 'b', move: 'R' }] },
		{ from: 2, to: 3, actions: [{ read: null, write: null, move: 'S' }] },
		{ from: 2, to: 2, actions: [{ read: 'b', write: 'b', move: 'L' }] }
	]
};

let handlers: TmHandlers;

beforeAll(async () => {
	const bytes = readFileSync(new URL('./tm-wasm/engine_tm_wasm_bg.wasm', import.meta.url));
	await init({ module_or_path: bytes });
	handlers = createTmHandlers(wasm);
});

const call = (method: string, ...args: unknown[]) => runTm(handlers, method, args);

describe('every Turing method reaches the Turing WASM module', () => {
	it('answers the version', () => {
		expect(call('version')).toEqual({ ok: true, value: expect.stringMatching(/^\d+\.\d+\.\d+/) });
	});

	it('loads and validates a Turing machine', () => {
		expect(call('loadTm', JSON.stringify(machineA))).toEqual({ ok: true, value: machineA });
		expect(call('validateTm', machineA)).toEqual({ ok: true, value: [] });
	});

	it('simulates Machine A on ab and empty string', () => {
		const ab = call('simulateTm', machineA, 'ab');
		expect(ab).toMatchObject({
			ok: true,
			value: {
				input: ['a', 'b'],
				outcome: 'accepted',
				state: 3,
				output: ['b', 'b'],
				clean: true,
				tapes: [{ head: -1 }]
			}
		});
		expect((ab as { value: TmSimulationReport }).value.trace).toHaveLength(7);

		const empty = call('simulateTm', machineA, '');
		expect(empty).toMatchObject({
			ok: true,
			value: { outcome: 'accepted', output: [], clean: true }
		});
		expect((empty as { value: TmSimulationReport }).value.trace).toHaveLength(3);
	});

	it('simulates many strings in one call', () => {
		expect(call('simulateTmMany', machineA, ['ab', '', 'c'])).toEqual({
			ok: true,
			value: [
				{ result: 'accepted', input: 'ab', output: ['b', 'b'] },
				{ result: 'accepted', input: '', output: [] },
				{
					result: 'refused',
					input: 'c',
					error: { key: 'input.unknown_symbol', params: { symbol: 'c', position: 0 } },
					output: []
				}
			]
		});
	});

	it('exports and imports a Turing machine .jff', () => {
		const sync = createSyncTmEngine(wasm);
		const exp = sync.exportTmJff(machineA, [{ id: 0, name: 's0', x: 100, y: 100 }]);
		expect(exp).toMatchObject({
			ok: true,
			value: {
				xml: expect.stringContaining('<type>turing</type>'),
				notes: [{ key: 'tm.jff_added_start', params: {} }]
			}
		});

		const imp = sync.importTmJff((exp as { value: TmJffExport }).value.xml);
		expect(imp).toMatchObject({
			ok: true,
			value: {
				machine: { headStart: 'firstSymbol' },
				notes: [{ key: 'tm.jff_alphabets_merged', params: {} }]
			}
		});
		expect((imp as { value: TmJff }).value.states.length).toBe(5);
	});

	it('throws on unknown methods so the worker reports a crash', () => {
		expect(() => call('doesNotExist')).toThrow('unknown Turing engine method');
		expect(() => call('toString')).toThrow('unknown Turing engine method');
	});
});
