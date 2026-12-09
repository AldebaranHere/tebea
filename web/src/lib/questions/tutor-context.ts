// Builds a compact, engine-verified `TutorContext` snapshot from the active question, student
// machine document, and grading result. Never includes any reference solution.
import type { Locale } from '#lib/i18n/core.ts';
import { translate } from '#lib/i18n/core.ts';
import type { MachineDocument } from '../editor/document.ts';
import { issueText } from './feedback-text.ts';
import type { Grade } from './grade.ts';
import type { QuestionPage } from './summaries.ts';
import { MAX_PAYLOAD_BYTES } from './tutor-types.ts';
import type {
	TutorContext,
	TutorFailure,
	TutorMachineSummary,
	TutorTraceRow
} from './tutor-types.ts';

const MAX_SAMPLES = 4;
/** Reserve room inside `MAX_PAYLOAD_BYTES` for up to `MAX_TURNS` chat messages. */
const MAX_CONTEXT_BYTES = MAX_PAYLOAD_BYTES - 2400;
const encoder = new TextEncoder();

function utf8Bytes(value: unknown): number {
	return encoder.encode(JSON.stringify(value)).length;
}

function summarizeMachine(doc: MachineDocument): TutorMachineSummary {
	const nameById = new Map<number, string>();
	for (const state of doc.states) {
		nameById.set(state.id, state.name);
	}
	const transitions = [];
	for (const tr of doc.transitions) {
		const from = nameById.get(tr.from);
		const to = nameById.get(tr.to);
		if (from !== undefined && to !== undefined) {
			transitions.push({ from, symbol: tr.on ?? 'ε', to });
		}
	}
	return {
		kind: doc.kind,
		states: doc.states.map((s) => s.name),
		start: doc.start === null ? null : (nameById.get(doc.start) ?? null),
		accepting: doc.accepting
			.map((id) => nameById.get(id))
			.filter((name): name is string => name !== undefined),
		transitions
	};
}

function trimTrace(rows: TutorTraceRow[], keepEachEnd: number): TutorTraceRow[] {
	if (rows.length <= keepEachEnd * 2) return rows;
	return [...rows.slice(0, keepEachEnd), ...rows.slice(-keepEachEnd)];
}

function fitBudget(context: TutorContext): TutorContext {
	if (utf8Bytes(context) <= MAX_CONTEXT_BYTES) return context;

	const next: TutorContext = {
		...context,
		machine: {
			...context.machine,
			states: [...context.machine.states],
			accepting: [...context.machine.accepting],
			transitions: [...context.machine.transitions]
		},
		failure:
			context.failure.kind === 'wrong'
				? { ...context.failure, trace: [...context.failure.trace] }
				: { ...context.failure, issues: [...context.failure.issues] }
	};

	if (next.failure.kind === 'wrong' && next.failure.trace.length > 12) {
		next.failure.trace = trimTrace(next.failure.trace, 6);
	}
	if (utf8Bytes(next) <= MAX_CONTEXT_BYTES) return next;

	if (next.machine.transitions.length > 32) {
		next.machine.transitions = next.machine.transitions.slice(0, 32);
	}
	if (utf8Bytes(next) <= MAX_CONTEXT_BYTES) return next;

	if (next.machine.states.length > 32) {
		next.machine.states = next.machine.states.slice(0, 32);
		next.machine.accepting = next.machine.accepting.slice(0, 32);
	}
	if (utf8Bytes(next) <= MAX_CONTEXT_BYTES) return next;

	if (next.statement.length > 400) {
		next.statement = `${next.statement.slice(0, 399)}…`;
	}
	if (utf8Bytes(next) <= MAX_CONTEXT_BYTES) return next;

	if (next.failure.kind === 'wrong') {
		next.failure.trace = trimTrace(next.failure.trace, 2);
	} else {
		next.failure.issues = next.failure.issues.slice(0, 4);
	}
	next.machine.transitions = next.machine.transitions.slice(0, 12);
	return next;
}

/**
 * Builds a `TutorContext` for a failed grading attempt (`'structure'` or `'wrong'`).
 * Returns `null` when the answer is already right, stopped, or failed to run.
 */
export function buildTutorContext(input: {
	question: QuestionPage;
	doc: MachineDocument;
	grade: Grade;
	locale: Locale;
}): TutorContext | null {
	const { question, doc, grade, locale } = input;
	if (grade.kind !== 'structure' && grade.kind !== 'wrong') return null;

	let failure: TutorFailure;
	if (grade.kind === 'structure') {
		failure = {
			kind: 'structure',
			issues: grade.issues.map((issue) => {
				const say = issueText(issue, doc);
				return {
					key: issue.message.key,
					text: translate(locale, say.key, say.params)
				};
			})
		};
	} else {
		const studentAccepted = grade.computation
			? grade.computation.accepted
			: grade.accepted.some((s) => s.input === grade.witness.input);
		failure = {
			kind: 'wrong',
			closeness: grade.closeness,
			witness: grade.witness.input,
			studentAccepted,
			falseAccepts: grade.accepted.slice(0, MAX_SAMPLES).map((s) => s.input),
			falseRejects: grade.rejected.slice(0, MAX_SAMPLES).map((s) => s.input),
			trace: (grade.computation?.rows ?? []).map((row) => ({
				position: row.position,
				from: [...row.from],
				symbol: row.symbol,
				to: [...row.to]
			})),
			endStates: [...(grade.computation?.end ?? [])]
		};
	}

	const context: TutorContext = {
		locale,
		questionId: question.id,
		title: question.title[locale] ?? question.title.id,
		statement: question.statement[locale] ?? question.statement.id,
		expectedType: question.type === 'build-ndfsm' ? 'build-ndfsm' : 'build-dfsm',
		alphabet: [...question.alphabet],
		...(question.constraints ? { constraints: question.constraints } : {}),
		hints: (question.hints ?? []).map((h) => h[locale] ?? h.id),
		machine: summarizeMachine(doc),
		failure
	};

	return fitBudget(context);
}
