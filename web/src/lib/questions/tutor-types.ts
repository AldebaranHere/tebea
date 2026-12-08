// Shared contract between the browser tutor UI, the offline Socratic engine, and the
// same-origin Cloudflare Worker (`/api/tutor`). Pure types and safety limits only.
import type { Locale } from '#lib/i18n/core.ts';
import type { Constraints } from './types.ts';

/** Maximum user + assistant exchange pairs kept in one coaching session. */
export const MAX_TURNS = 6;
/** Maximum characters a student may send in one message. */
export const MAX_USER_CHARS = 500;
/** Hard byte ceiling for the JSON request body accepted by `/api/tutor`. */
export const MAX_PAYLOAD_BYTES = 8192;

export type TutorMode = 'online' | 'offline';

export type TutorQuickActionId = 'why_failed' | 'trace_step' | 'next_hint' | 'try_in_sim';

export interface TutorQuickAction {
	id: TutorQuickActionId;
	/** Label rendered on the chip button (already localized). */
	label: string;
	/** Optional witness string to run in Simulasi when `id === 'try_in_sim'`. */
	input?: string;
}

export interface TutorTransition {
	from: string;
	symbol: string;
	to: string;
}

export interface TutorMachineSummary {
	kind: 'dfsm' | 'ndfsm';
	states: string[];
	start: string | null;
	accepting: string[];
	transitions: TutorTransition[];
}

export interface TutorTraceRow {
	position: number;
	from: string[];
	symbol: string;
	to: string[];
}

export type TutorFailure =
	| {
			kind: 'structure';
			/** Engine issue keys + params rendered into concise strings for the tutor. */
			issues: { key: string; text: string }[];
	  }
	| {
			kind: 'wrong';
			closeness: 'close' | 'far';
			/** Shortest string where the student's machine disagrees with the solution. */
			witness: string;
			/** True if the student's machine accepted a string that should be rejected. */
			studentAccepted: boolean;
			/** Up to 4 sample strings the student accepted but should reject. */
			falseAccepts: string[];
			/** Up to 4 sample strings the student rejected but should accept. */
			falseRejects: string[];
			/** Step-by-step simulation trace of `witness` on the student's machine. */
			trace: TutorTraceRow[];
			/** States where the student's machine halted on `witness`. */
			endStates: string[];
	  };

/** Compact, engine-verified snapshot sent to the tutor (never contains the reference solution). */
export interface TutorContext {
	locale: Locale;
	questionId: string;
	title: string;
	statement: string;
	expectedType: 'build-dfsm' | 'build-ndfsm';
	alphabet: string[];
	constraints?: Constraints;
	hints: string[];
	machine: TutorMachineSummary;
	failure: TutorFailure;
}

export interface TutorMessage {
	role: 'user' | 'assistant';
	content: string;
}

export interface TutorRequestBody {
	context: TutorContext;
	messages: TutorMessage[];
}

export interface TutorReply {
	mode: TutorMode;
	content: string;
	/** Quick-reply chips the student can tap (especially useful on phones and in offline 3T mode). */
	actions: TutorQuickAction[];
	/** Witness string mentioned by the reply, if any, for a direct "Coba di Simulasi" shortcut. */
	tryInput?: string;
}
