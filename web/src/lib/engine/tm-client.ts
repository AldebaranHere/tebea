// The typed client for the Turing machine engine worker. Only Turing modules import this.
// Follows the same crash, cancel, and timeout rules as `client.ts` (ADR 0020, ADR 0073).
import { EngineCancelled, EngineCrashed, EngineTimeout, WEB_TIMEOUTS } from './client.ts';
import type { WorkerLike } from './client.ts';
import type { CallMessage, TmEngineApi, TmEngineMethod } from './tm-protocol.ts';
import type {
	EngineResult,
	Issue,
	Tm,
	TmJff,
	TmJffExport,
	TmSimulationReport,
	TmStringOutcome
} from './types.ts';

type AsyncTmEngine = {
	[K in TmEngineMethod]: (
		...args: Parameters<TmEngineApi[K]>
	) => Promise<ReturnType<TmEngineApi[K]>>;
};

export type TmEngine = AsyncTmEngine & {
	/** Stops the running call and any waiting ones. They fail with `EngineCancelled`. */
	cancel(): void;
};

export const TM_WEB_BUDGETS = {
	simulateTm: { maxSteps: 5_000, maxCells: 10_000 },
	simulateTmMany: { maxSteps: 5_000, maxCells: 10_000 }
} as const;

const TM_BUDGET_ARGUMENT: Partial<Record<TmEngineMethod, number>> = {
	simulateTm: 2,
	simulateTmMany: 2
};

interface Waiting {
	message: CallMessage;
	resolve(result: EngineResult<unknown>): void;
	reject(error: unknown): void;
	timer?: ReturnType<typeof setTimeout>;
}

const limit = (value: number | undefined, fallback: number) =>
	typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

/** Narrows a worker reply payload to the expected method's `EngineResult<T>` (verified by protocol). */
function typedResult<T>(result: EngineResult<unknown>): EngineResult<T> {
	return result as EngineResult<T>;
}

export function createTmEngine(
	spawn: () => WorkerLike,
	budgets: Partial<Record<TmEngineMethod, object>> = TM_WEB_BUDGETS,
	timeouts: Partial<typeof WEB_TIMEOUTS> = WEB_TIMEOUTS
): TmEngine {
	const callMs = limit(timeouts.callMs, WEB_TIMEOUTS.callMs);
	const startMs = limit(timeouts.startMs, WEB_TIMEOUTS.startMs);
	let worker: WorkerLike | undefined;
	let answered = false;
	let nextId = 1;
	const waiting = new Map<number, Waiting>();

	function stop(error: Error): void {
		const old = worker;
		worker = undefined;
		old?.terminate();
		const calls = [...waiting.values()];
		waiting.clear();
		for (const call of calls) {
			clearTimeout(call.timer);
			call.reject(error);
		}
	}

	function timeOut(id: number, ms: number): void {
		const culprit = waiting.get(id);
		if (culprit === undefined) return;
		waiting.delete(id);
		const old = worker;
		worker = undefined;
		old?.terminate();
		culprit.reject(new EngineTimeout(ms));

		const others = [...waiting.entries()];
		if (others.length === 0) return;
		const fresh = start();
		for (const [otherId, other] of others) {
			clearTimeout(other.timer);
			send(fresh, otherId, other);
		}
	}

	function send(target: WorkerLike, id: number, call: Waiting): void {
		const ms = answered ? callMs : startMs;
		call.timer = setTimeout(() => timeOut(id, ms), ms);
		try {
			target.postMessage(call.message);
		} catch (error) {
			clearTimeout(call.timer);
			waiting.delete(id);
			call.reject(error);
		}
	}

	function start(): WorkerLike {
		const created = spawn();
		const current = () => worker === created;
		created.onmessage = (event) => {
			if (!current()) return;
			const reply = event.data;
			if ('crashed' in reply) return stop(new EngineCrashed());
			const call = waiting.get(reply.id);
			if (call === undefined) return;
			answered = true;
			waiting.delete(reply.id);
			clearTimeout(call.timer);
			call.resolve(reply.result);
		};
		created.onerror = () => current() && stop(new EngineCrashed());
		created.onmessageerror = () => current() && stop(new EngineCrashed());
		worker = created;
		answered = false;
		return created;
	}

	function call<T>(method: TmEngineMethod, args: unknown[]): Promise<EngineResult<T>> {
		const budgetAt = TM_BUDGET_ARGUMENT[method];
		const sent = [...args];
		if (budgetAt !== undefined) {
			const defaults = budgets[method] ?? {};
			const override = args[budgetAt];
			sent[budgetAt] =
				typeof override === 'object' && override !== null
					? { ...defaults, ...override }
					: { ...defaults };
		}
		return new Promise((resolve, reject) => {
			const id = nextId++;
			const entry: Waiting = {
				message: { id, method, args: sent },
				resolve: (result) => resolve(typedResult<T>(result)),
				reject
			};
			waiting.set(id, entry);
			send(worker ?? start(), id, entry);
		});
	}

	return {
		version: () => call<string>('version', []),
		loadTm: (json) => call<Tm>('loadTm', [json]),
		validateTm: (tm) => call<Issue[]>('validateTm', [tm]),
		simulateTm: (tm, input, budget) => call<TmSimulationReport>('simulateTm', [tm, input, budget]),
		simulateTmMany: (tm, inputs, budget) =>
			call<TmStringOutcome[]>('simulateTmMany', [tm, inputs, budget]),
		importTmJff: (xml) => call<TmJff>('importTmJff', [xml]),
		exportTmJff: (tm, layout) => call<TmJffExport>('exportTmJff', [tm, layout]),
		cancel: () => stop(new EngineCancelled())
	};
}

/** The Turing machine engine of the app. Starts its own worker only on the first Turing call. */
export const tmEngine = createTmEngine(
	() => new Worker(new URL('./tm-worker.ts', import.meta.url), { type: 'module' })
);
