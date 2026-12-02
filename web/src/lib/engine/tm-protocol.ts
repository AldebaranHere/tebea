// What the main thread and the Turing engine worker agree on. No code from the WASM package here.
import type {
	EngineResult,
	Issue,
	JffState,
	Tm,
	TmBudget,
	TmJff,
	TmJffExport,
	TmSimulationReport,
	TmStringOutcome
} from './types.ts';

export type { CallMessage, ReplyMessage } from './protocol.ts';

/**
 * The Turing machine engine API (second WASM module: `crates/engine-tm-wasm`).
 * Each method is one call to the Turing WASM worker and answers with
 * `{ ok: true, value }` or `{ ok: false, error }`.
 */
export interface TmEngineApi {
	version(): EngineResult<string>;
	loadTm(json: string): EngineResult<Tm>;
	validateTm(tm: Tm): EngineResult<Issue[]>;
	simulateTm(tm: Tm, input: string, budget?: Partial<TmBudget>): EngineResult<TmSimulationReport>;
	simulateTmMany(
		tm: Tm,
		inputs: string[],
		budget?: Partial<TmBudget>
	): EngineResult<TmStringOutcome[]>;
	importTmJff(xml: string): EngineResult<TmJff>;
	exportTmJff(tm: Tm, layout: JffState[]): EngineResult<TmJffExport>;
}

export type TmEngineMethod = keyof TmEngineApi;

export const TM_METHODS = [
	'version',
	'loadTm',
	'validateTm',
	'simulateTm',
	'simulateTmMany',
	'importTmJff',
	'exportTmJff'
] as const satisfies readonly TmEngineMethod[];

const _allTmMethodsListed: Exclude<TmEngineMethod, (typeof TM_METHODS)[number]> extends never
	? true
	: never = true;
void _allTmMethodsListed;
