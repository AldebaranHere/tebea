import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	EngineCancelled,
	EngineCrashed,
	EngineTimeout,
	WEB_TIMEOUTS,
	createEngine
} from './client.ts';
import type { WorkerLike } from './client.ts';
import { TM_WEB_BUDGETS, createTmEngine } from './tm-client.ts';
import { TM_METHODS } from './tm-protocol.ts';
import type { CallMessage, ReplyMessage } from './tm-protocol.ts';
import type { Tm } from './types.ts';

class FakeWorker implements WorkerLike {
	posted: CallMessage[] = [];
	terminated = false;
	failToSend: Error | undefined;
	onmessage: WorkerLike['onmessage'] = null;
	onerror: WorkerLike['onerror'] = null;
	onmessageerror: WorkerLike['onmessageerror'] = null;

	postMessage(message: CallMessage): void {
		if (this.failToSend) throw this.failToSend;
		this.posted.push(message);
	}
	terminate(): void {
		this.terminated = true;
	}
	reply(message: ReplyMessage): void {
		this.onmessage?.({ data: message } as MessageEvent<ReplyMessage>);
	}
	fail(): void {
		this.onerror?.({ message: 'trap' } as ErrorEvent);
	}
}

const dummyTm: Tm = {
	schemaVersion: 1,
	kind: 'tm',
	tapes: 1,
	headStart: 'blankBefore',
	inputAlphabet: ['a'],
	tapeAlphabet: ['a'],
	states: [0],
	start: 0,
	halting: [0],
	rejecting: [],
	transitions: []
};

const worked = (value: unknown) => ({ ok: true as const, value });

function setup(timeouts?: Partial<typeof WEB_TIMEOUTS>) {
	const workers: FakeWorker[] = [];
	const engine = createTmEngine(
		() => {
			const w = new FakeWorker();
			workers.push(w);
			return w;
		},
		TM_WEB_BUDGETS,
		timeouts
	);
	return { engine, workers };
}

describe('the Turing engine client', () => {
	it('starts lazily on the first call and exposes every method', async () => {
		const { engine, workers } = setup();
		expect(workers).toHaveLength(0);
		for (const method of TM_METHODS) expect(typeof engine[method]).toBe('function');
		expect(typeof engine.cancel).toBe('function');

		const answer = engine.version();
		expect(workers).toHaveLength(1);
		workers[0]!.reply({ id: 1, result: worked('0.0.0') });
		expect(await answer).toEqual(worked('0.0.0'));
	});

	it('applies default TM budgets and merges overrides', async () => {
		const { engine, workers } = setup();
		const a = engine.simulateTm(dummyTm, 'a');
		const b = engine.simulateTm(dummyTm, 'a', { maxSteps: 99 });
		const c = engine.simulateTmMany(dummyTm, ['a']);
		expect(workers[0]!.posted[0]!.args[2]).toEqual(TM_WEB_BUDGETS.simulateTm);
		expect(workers[0]!.posted[1]!.args[2]).toEqual({ maxSteps: 99, maxCells: 10_000 });
		expect(workers[0]!.posted[2]!.args[2]).toEqual(TM_WEB_BUDGETS.simulateTmMany);
		workers[0]!.reply({ id: 1, result: worked(null) });
		workers[0]!.reply({ id: 2, result: worked(null) });
		workers[0]!.reply({ id: 3, result: worked(null) });
		await Promise.all([a, b, c]);
	});

	it('restarts ONLY the Turing worker on a trap and leaves the main engine worker untouched', async () => {
		const mainWorkers: FakeWorker[] = [];
		const mainEngine = createEngine(() => {
			const w = new FakeWorker();
			mainWorkers.push(w);
			return w;
		});
		const { engine: tm, workers: tmWorkers } = setup();

		// Start both workers
		const mainInit = mainEngine.version();
		mainWorkers[0]!.reply({ id: 1, result: worked('0.0.0') });
		await mainInit;

		const tmInit = tm.version();
		tmWorkers[0]!.reply({ id: 1, result: worked('0.0.0') });
		await tmInit;

		// Trap in the Turing worker while a main engine call is also in flight
		const mainInFlight = mainEngine.version();
		const tmTrapped = tm.validateTm(dummyTm);
		tmWorkers[0]!.reply({ id: 2, crashed: true });

		await expect(tmTrapped).rejects.toBeInstanceOf(EngineCrashed);
		expect(tmWorkers[0]!.terminated).toBe(true);
		expect(mainWorkers[0]!.terminated).toBe(false);
		expect(mainWorkers).toHaveLength(1);

		// Main worker still answers normally
		mainWorkers[0]!.reply({ id: 2, result: worked('0.0.0') });
		expect(await mainInFlight).toEqual(worked('0.0.0'));

		// Next Turing call spawns a fresh Turing worker
		const tmNext = tm.version();
		expect(tmWorkers).toHaveLength(2);
		tmWorkers[1]!.reply({ id: 3, result: worked('0.0.0') });
		expect(await tmNext).toEqual(worked('0.0.0'));
	});

	it('supports cancel and restarts on the next call', async () => {
		const { engine, workers } = setup();
		const pending = engine.validateTm(dummyTm);
		engine.cancel();
		await expect(pending).rejects.toBeInstanceOf(EngineCancelled);
		expect(workers[0]!.terminated).toBe(true);

		const next = engine.version();
		expect(workers).toHaveLength(2);
		workers[1]!.reply({ id: 2, result: worked('0.0.0') });
		expect(await next).toEqual(worked('0.0.0'));
	});

	describe('timeouts', () => {
		beforeEach(() => vi.useFakeTimers());
		afterEach(() => vi.useRealTimers());

		it('times out after callMs, restarts, and retries other waiting calls', async () => {
			const { engine, workers } = setup({ callMs: 100, startMs: 300 });
			const initCall = engine.version();
			workers[0]!.reply({ id: 1, result: worked('0.0.0') });
			await initCall;

			const stuck = engine.simulateTm(dummyTm, 'a').then(
				(value) => ({ value }),
				(error: unknown) => ({ error })
			);
			vi.advanceTimersByTime(50);
			const other = engine.validateTm(dummyTm);
			vi.advanceTimersByTime(50);

			expect(await stuck).toMatchObject({ error: expect.any(EngineTimeout) });
			expect(workers[0]!.terminated).toBe(true);
			expect(workers).toHaveLength(2);
			workers[1]!.reply({ id: 3, result: worked([]) });
			expect(await other).toEqual(worked([]));
		});
	});
});
