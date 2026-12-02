// Turns typed calls of `TmEngineApi` into calls of the Turing WASM functions (text in, text out).
// Takes the WASM module as a parameter so tests can use the real module and `tm-worker.ts` is the
// only runtime file that imports it.
import type { TmEngineApi, TmEngineMethod } from './tm-protocol.ts';
import type {
	EngineResult,
	Issue,
	Tm,
	TmJff,
	TmJffExport,
	TmSimulationReport,
	TmStringOutcome
} from './types.ts';

/** The functions of the Turing WASM package (see `crates/engine-tm-wasm`). */
export interface TmWasm {
	version(): string;
	loadTm(json: string): string;
	validateTm(tm: string): string;
	simulateTm(tm: string, input: string, budget?: string): string;
	simulateTmMany(tm: string, inputs: string, budget?: string): string;
	importTmJff(xml: string): string;
	exportTmJff(tm: string, layout: string): string;
}

export type TmHandlers = {
	[K in TmEngineMethod]: (...args: Parameters<TmEngineApi[K]>) => string;
};

const text = (value: unknown): string => JSON.stringify(value);
const optional = (value: unknown): string | undefined =>
	value === undefined ? undefined : text(value);

/** Every handler returns the JSON envelope text, as the WASM functions do. */
export function createTmHandlers(wasm: TmWasm): TmHandlers {
	return {
		version: () => text({ ok: true, value: wasm.version() }),
		loadTm: (json) => wasm.loadTm(json),
		validateTm: (tm) => wasm.validateTm(text(tm)),
		simulateTm: (tm, input, budget) => wasm.simulateTm(text(tm), input, optional(budget)),
		simulateTmMany: (tm, inputs, budget) =>
			wasm.simulateTmMany(text(tm), text(inputs), optional(budget)),
		importTmJff: (xml) => wasm.importTmJff(xml),
		exportTmJff: (tm, layout) => wasm.exportTmJff(text(tm), text(layout))
	};
}

/** Narrowing helper for JSON.parse of a validated engine envelope from the WASM module. */
function parseEnvelope<T>(raw: string): EngineResult<T> {
	return JSON.parse(raw) as EngineResult<T>;
}

/**
 * Looks up a handler by dynamic method name after checking `Object.hasOwn`.
 * Safe because `TmHandlers` maps every `TmEngineMethod` to a function taking that method's
 * protocol-verified `args` tuple and returning a JSON string.
 */
function lookupHandler(
	handlers: TmHandlers,
	method: string
): ((...args: unknown[]) => string) | undefined {
	if (!Object.hasOwn(handlers, method)) return undefined;
	return handlers[method as TmEngineMethod] as (...args: unknown[]) => string;
}

/**
 * Runs one call. Any exception means that the Turing engine crashed (a trap, or an unknown method),
 * and the caller must stop using this worker instance.
 */
export function runTm(
	handlers: TmHandlers,
	method: string,
	args: unknown[]
): EngineResult<unknown> {
	const handler = lookupHandler(handlers, method);
	if (handler === undefined) throw new TypeError(`unknown Turing engine method: ${method}`);
	return parseEnvelope<unknown>(handler(...args));
}

/** Synchronous Turing engine with no worker: for tests only. */
export function createSyncTmEngine(wasm: TmWasm): TmEngineApi {
	const h = createTmHandlers(wasm);
	return {
		version: () => parseEnvelope<string>(h.version()),
		loadTm: (json) => parseEnvelope<Tm>(h.loadTm(json)),
		validateTm: (tm) => parseEnvelope<Issue[]>(h.validateTm(tm)),
		simulateTm: (tm, input, budget) =>
			parseEnvelope<TmSimulationReport>(h.simulateTm(tm, input, budget)),
		simulateTmMany: (tm, inputs, budget) =>
			parseEnvelope<TmStringOutcome[]>(h.simulateTmMany(tm, inputs, budget)),
		importTmJff: (xml) => parseEnvelope<TmJff>(h.importTmJff(xml)),
		exportTmJff: (tm, layout) => parseEnvelope<TmJffExport>(h.exportTmJff(tm, layout))
	};
}
