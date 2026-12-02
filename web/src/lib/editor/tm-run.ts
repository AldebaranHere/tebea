// Simulation runner for one-tape Turing machines. Calls the Turing engine ONCE per user action
// (`start`), then replays and steps through the trace locally without further engine calls.
// Mirrors `pda-run.ts`.
import { engineProblem } from '../engine/problem.ts';
import type { EngineProblem } from '../engine/problem.ts';
import type {
	EngineResult,
	Message,
	TmOutcome,
	TmSimulationReport,
	TmStopReason,
	TmStringOutcome
} from '../engine/types.ts';
import type { MessageKey } from '#lib/i18n/id.ts';
import type { Params } from '#lib/i18n/translate.ts';
import { windowRows } from './list-window.ts';
import { unknownSymbolText } from './run-text.ts';
import { tmFullLabel } from './diagram/tm-diagram.ts';
import { TM_BLANK } from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';

export type TmRunStatus = 'idle' | 'working' | 'ready' | 'refused' | 'failed';
export type TmReadingMode = 'recognizer' | 'function';

export interface TmText {
	key: MessageKey;
	params: Params;
}

export interface TapeCell {
	index: number;
	symbol: string | null;
	isHead: boolean;
}

export interface TapeWindow {
	cells: TapeCell[];
	head: number;
}

export interface TmCompPart {
	/** Symbols to the left of the head cell in the minimal non-blank+head span. */
	left: string[];
	/** Symbol under the head (`❑` when blank). */
	headGlyph: string;
	/** Symbols to the right of the head cell in the minimal non-blank+head span. */
	right: string[];
	head: number;
}

export interface TmCompRow {
	index: number;
	stateName: string;
	/** Label of the transition that led to this step (`undefined` for step 0). */
	label: string | undefined;
	/** One for each tape. */
	parts: TmCompPart[];
}

export interface TmVerdictView {
	outcome: TmOutcome;
	reason: TmStopReason | undefined;
	output: string[];
	clean: boolean;
	headUnconventional: boolean;
	message: Message;
}

export interface TmRunView {
	input: string[];
	/** Current step index: 0 is the start configuration, `total - 1` is the final configuration. */
	index: number;
	/** Number of configurations (`trace.length + 1`). */
	total: number;
	/** Number of transitions taken so far (`index`). */
	stepsTaken: number;
	/** Total transitions in the trace (`trace.length`). */
	totalSteps: number;
	state: number;
	stateName: string;
	/** The head of tape 1. */
	head: number;
	/** One window for each tape, around its head. */
	tapes: TapeWindow[];
	used: { from: number; to: number } | undefined;
	usedIndex: number | undefined;
	rows: TmCompRow[];
	verdict: TmVerdictView | undefined;
	atStart: boolean;
	atEnd: boolean;
	playing: boolean;
}

export interface TmRunner {
	status(): TmRunStatus;
	view(): TmRunView | undefined;
	refusal(): Message | undefined;
	problem(): EngineProblem | undefined;
	announcement(): TmText | undefined;
	subscribe(listener: () => void): () => void;
	start(doc: TmDocument, input: string): Promise<void>;
	step(): void;
	back(): void;
	toStart(): void;
	goTo(index: number): void;
	play(): void;
	pause(): void;
	clear(): void;
	dispose(): void;
}

const SHOWN_ROWS = 50;
const TAPE_WINDOW_RADIUS = 4; // 9 cells total (4 left + head + 4 right) -> fits cleanly at 360px.

export function shownTmRows<T>(
	rows: readonly T[],
	shown = SHOWN_ROWS
): { shown: T[]; hidden: number } {
	return windowRows(rows, shown);
}

/** Formats a symbol sequence for display (`ab` if all single-char, space-separated otherwise). */
export function formatTmSymbols(
	symbols: readonly string[],
	tapeAlphabet: readonly string[]
): string {
	if (symbols.length === 0) return '';
	const allSingle = tapeAlphabet.every((s) => [...s].length === 1);
	return symbols.join(allSingle ? '' : ' ');
}

/** Translates a refusal message from `simulateTm` into a `TmText` with state names. */
export function tmRefusalText(refusal: Message | undefined, doc?: TmDocument): TmText {
	if (!refusal) return { key: 'sim.refused_other', params: {} };
	if (refusal.key === 'input.unknown_symbol') return unknownSymbolText(refusal);
	const nameOf = (id: unknown) =>
		typeof id === 'number'
			? (doc?.states.find((s) => s.id === id)?.name ?? String(id))
			: String(id);
	switch (refusal.key) {
		case 'tm.no_start_state':
			return { key: 'tm.no_start_state', params: {} };
		case 'tm.transition_from_halting_state':
			return {
				key: 'tm.transition_from_halting_state',
				params: { state: nameOf(refusal.params.state) }
			};
		case 'tm.competing_transitions':
			return {
				key: 'tm.competing_transitions',
				params: {
					from: nameOf(refusal.params.from),
					first: Number(refusal.params.first) + 1,
					second: Number(refusal.params.second) + 1
				}
			};
		case 'tm.sim.max_cells':
			return { key: 'tm.sim.max_cells', params: { limit: Number(refusal.params.limit) } };
		case 'machine.limit_exceeded':
			return {
				key: 'document.limit_exceeded',
				params: {
					what: String(refusal.params.what ?? ''),
					limit: Number(refusal.params.limit ?? 0)
				}
			};
		default:
			return { key: 'sim.refused_other', params: {} };
	}
}

/**
 * One call of the test list shares 100,000 steps among its strings, and one string takes at most
 * 5,000: only from the 21st string of a call on can the shared total be what stopped it.
 */
const ROWS_WITH_A_FULL_BUDGET = 100_000 / 5_000;

/** An outcome of the test list; `shared` says that the total of the call may have stopped it. */
export type TmTestOutcome = TmStringOutcome & { shared?: true };

/** Marks the step stops of one call that must not be blamed on the limit of one string. */
export function markSharedStops(outcomes: readonly TmStringOutcome[]): TmTestOutcome[] {
	return outcomes.map((outcome, index) =>
		index >= ROWS_WITH_A_FULL_BUDGET &&
		outcome.result === 'stopped' &&
		outcome.reason === 'max_steps'
			? { ...outcome, shared: true }
			: outcome
	);
}

/** Formats the engine's final message with state names where applicable. */
export function tmOutcomeDetail(message: Message, doc: TmDocument): TmText {
	const nameOf = (id: unknown) =>
		typeof id === 'number' ? (doc.states.find((s) => s.id === id)?.name ?? String(id)) : String(id);
	switch (message.key) {
		case 'tm.sim.accepted':
			return { key: 'tm.sim.accepted', params: {} };
		case 'tm.sim.rejected':
			return { key: 'tm.sim.rejected', params: {} };
		case 'tm.sim.crashed':
			return { key: 'tm.sim.crashed', params: { state: nameOf(message.params.state) } };
		case 'tm.sim.max_steps':
			return { key: 'tm.sim.max_steps', params: { limit: Number(message.params.limit) } };
		case 'tm.sim.max_cells':
			return { key: 'tm.sim.max_cells', params: { limit: Number(message.params.limit) } };
		default:
			return { key: 'tm.sim.step', params: { state: nameOf(message.params.state) } };
	}
}

/**
 * Checks whether the final head position is unusual for the machine's `headStart` convention:
 * - `blankBefore`: unusual when the cell under the head is not blank.
 * - `firstSymbol`: unusual when the cell under the head is blank while output is non-empty.
 */
export function isHeadUnconventional(doc: TmDocument, report: TmSimulationReport): boolean {
	const tape0 = report.tapes[0];
	if (!tape0) return false;
	const headOffset = tape0.head - tape0.start;
	const cellAtHead =
		headOffset >= 0 && headOffset < tape0.cells.length ? tape0.cells[headOffset]! : null;
	if (doc.headStart === 'blankBefore') {
		return cellAtHead !== null;
	}
	return cellAtHead === null && report.output.length > 0;
}

export function tmAnnouncement(view: TmRunView | undefined): TmText | undefined {
	if (!view) return undefined;
	return {
		key: 'tm_sim.step_announce',
		params: {
			position: view.stepsTaken,
			total: view.totalSteps,
			state: view.stateName,
			head: view.tapes.map((tape) => tape.head).join(', ')
		}
	};
}

interface TapeSnapshot {
	head: number;
	cells: Map<number, string>;
}

interface Snapshot {
	state: number;
	tapes: TapeSnapshot[];
}

function buildTapeWindow(cells: ReadonlyMap<number, string>, head: number): TapeWindow {
	const list: TapeCell[] = [];
	for (let pos = head - TAPE_WINDOW_RADIUS; pos <= head + TAPE_WINDOW_RADIUS; pos++) {
		list.push({
			index: pos,
			symbol: cells.get(pos) ?? null,
			isHead: pos === head
		});
	}
	return { cells: list, head };
}

function buildCompPart({ cells, head }: TapeSnapshot): TmCompPart {
	let min = head;
	let max = head;
	for (const pos of cells.keys()) {
		if (pos < min) min = pos;
		if (pos > max) max = pos;
	}
	const left: string[] = [];
	for (let pos = min; pos < head; pos++) {
		left.push(cells.get(pos) ?? TM_BLANK);
	}
	const headGlyph = cells.get(head) ?? TM_BLANK;
	const right: string[] = [];
	for (let pos = head + 1; pos <= max; pos++) {
		right.push(cells.get(pos) ?? TM_BLANK);
	}
	return { left, headGlyph, right, head };
}

interface ActiveRun {
	doc: TmDocument;
	report: TmSimulationReport;
	verdict: TmVerdictView;
	/** Lazily replayed snapshots from step 0 up to the furthest viewed step. */
	snapshots: Snapshot[];
	rows: TmCompRow[];
}

export function createTmRunner(options: {
	simulate: (doc: TmDocument, input: string) => Promise<EngineResult<TmSimulationReport>>;
	stepMs?: number;
}): TmRunner {
	const { simulate, stepMs = 400 } = options;
	let status: TmRunStatus = 'idle';
	let run: ActiveRun | undefined;
	let index = 0;
	let playing = false;
	let refusal: Message | undefined;
	let problem: EngineProblem | undefined;
	let sequence = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let disposed = false;
	let shown: TmRunView | undefined;
	const listeners = new Set<() => void>();

	const emit = () => {
		shown = undefined;
		for (const listener of [...listeners]) listener();
	};
	const view = () => {
		shown ??= build();
		return shown;
	};
	const last = () => (run ? run.report.trace.length : 0);
	const stopTimer = () => {
		clearTimeout(timer);
		timer = undefined;
	};
	function stopPlaying(): boolean {
		stopTimer();
		const was = playing;
		playing = false;
		return was;
	}
	function forget() {
		stopTimer();
		playing = false;
		run = undefined;
		index = 0;
		refusal = undefined;
		problem = undefined;
	}

	const nameOf = (doc: TmDocument, id: number) =>
		doc.states.find((s) => s.id === id)?.name ?? `q${id}`;

	function ensureUpTo(target: number) {
		if (!run) return;
		while (run.snapshots.length <= target) {
			const stepIdx = run.snapshots.length - 1;
			const prev = run.snapshots[stepIdx]!;
			const traceStep = run.report.trace[stepIdx]!;
			const tapes = prev.tapes.map((tape, i) => {
				const step = traceStep.tapes[i]!;
				const cells = new Map(tape.cells);
				if (step.written === null) cells.delete(tape.head);
				else cells.set(tape.head, step.written);
				return { head: step.head, cells };
			});
			run.snapshots.push({ state: traceStep.state, tapes });
			const transition = run.doc.transitions[traceStep.transition];
			run.rows.push({
				index: stepIdx + 1,
				stateName: nameOf(run.doc, traceStep.state),
				label: transition ? tmFullLabel(transition) : undefined,
				parts: tapes.map(buildCompPart)
			});
		}
	}

	function build(): TmRunView | undefined {
		if (status !== 'ready' || !run) return undefined;
		ensureUpTo(index);
		const snap = run.snapshots[index]!;
		const usedIndex = index > 0 ? run.report.trace[index - 1]!.transition : undefined;
		const usedTransition = usedIndex !== undefined ? run.doc.transitions[usedIndex] : undefined;
		const showVerdict = run.verdict.outcome === 'stopped' || index === last();
		return {
			input: run.report.input,
			index,
			total: run.report.trace.length + 1,
			stepsTaken: index,
			totalSteps: run.report.trace.length,
			state: snap.state,
			stateName: nameOf(run.doc, snap.state),
			head: snap.tapes[0]!.head,
			tapes: snap.tapes.map(({ cells, head }) => buildTapeWindow(cells, head)),
			used: usedTransition ? { from: usedTransition.from, to: usedTransition.to } : undefined,
			usedIndex: usedTransition ? usedIndex : undefined,
			rows: run.rows.slice(0, index + 1),
			verdict: showVerdict ? run.verdict : undefined,
			atStart: index === 0,
			atEnd: index === last(),
			playing
		};
	}

	function tick() {
		timer = undefined;
		if (disposed || !playing || !run) return;
		index = Math.min(index + 1, last());
		if (index >= last()) playing = false;
		else timer = setTimeout(tick, stepMs);
		emit();
	}

	return {
		status: () => status,
		view,
		refusal: () => refusal,
		problem: () => problem,
		announcement: () => tmAnnouncement(view()),
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		async start(doc, input) {
			if (disposed) return;
			const mine = ++sequence;
			forget();
			status = 'working';
			emit();
			try {
				const answer = await simulate(doc, input);
				if (mine !== sequence || disposed) return;
				if (!answer.ok) {
					status = 'refused';
					refusal = answer.error;
				} else {
					const report = answer.value;
					const initialCells = new Map<number, string>();
					for (let i = 0; i < report.input.length; i++) {
						initialCells.set(i, report.input[i]!);
					}
					const startHead = doc.headStart === 'blankBefore' ? -1 : 0;
					// The input and the head start are those of tape 1; the others are blank, head at 0.
					const startTapes: TapeSnapshot[] = Array.from({ length: doc.tapes }, (_, i) =>
						i === 0 ? { head: startHead, cells: initialCells } : { head: 0, cells: new Map() }
					);
					const startState = doc.start ?? report.state;
					const startSnap: Snapshot = { state: startState, tapes: startTapes };
					run = {
						doc,
						report,
						verdict: {
							outcome: report.outcome,
							reason: report.reason,
							output: report.output,
							clean: report.clean,
							headUnconventional: isHeadUnconventional(doc, report),
							message: report.message
						},
						snapshots: [startSnap],
						rows: [
							{
								index: 0,
								stateName: nameOf(doc, startState),
								label: undefined,
								parts: startTapes.map(buildCompPart)
							}
						]
					};
					index = 0;
					status = 'ready';
				}
			} catch (error) {
				if (mine !== sequence || disposed) return;
				problem = engineProblem(error);
				status = problem ? 'failed' : 'idle';
			}
			emit();
		},
		step() {
			if (status !== 'ready') return;
			const was = stopPlaying();
			if (index < last()) index++;
			else if (!was) return;
			emit();
		},
		back() {
			if (status !== 'ready') return;
			const was = stopPlaying();
			if (index > 0) index--;
			else if (!was) return;
			emit();
		},
		toStart() {
			if (status !== 'ready') return;
			const was = stopPlaying();
			if (index === 0 && !was) return;
			index = 0;
			emit();
		},
		goTo(to) {
			if (status !== 'ready') return;
			stopPlaying();
			index = Math.max(0, Math.min(last(), Math.trunc(to)));
			emit();
		},
		play() {
			if (status !== 'ready' || !run) return;
			if (playing) return;
			if (index >= last()) index = 0;
			playing = true;
			if (last() > 0) timer = setTimeout(tick, stepMs);
			else playing = false;
			emit();
		},
		pause() {
			if (stopPlaying()) emit();
		},
		clear() {
			sequence++;
			if (status === 'idle') return;
			forget();
			status = 'idle';
			emit();
		},
		dispose() {
			disposed = true;
			sequence++;
			stopTimer();
			listeners.clear();
		}
	};
}
