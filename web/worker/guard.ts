// Request validation, same-origin check, and per-IP sliding-window rate limiter for `/api/tutor`.
import { MAX_PAYLOAD_BYTES, MAX_TURNS, MAX_USER_CHARS } from '../src/lib/questions/tutor-types.ts';
import type {
	TutorContext,
	TutorFailure,
	TutorMessage,
	TutorRequestBody,
	TutorTraceRow,
	TutorTransition
} from '../src/lib/questions/tutor-types.ts';

export type GuardResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

const encoder = new TextEncoder();

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown, maxLen: number): value is string[] {
	return (
		Array.isArray(value) &&
		value.length <= maxLen &&
		value.every((item) => typeof item === 'string')
	);
}

/**
 * Verifies the `Origin` header (when present) matches the request's own origin.
 * Rejects cross-origin browser requests with 403.
 */
export function checkSameOrigin(request: Request): GuardResult<void> {
	const origin = request.headers.get('origin');
	if (!origin) return { ok: true, value: undefined };
	try {
		const reqOrigin = new URL(request.url).origin;
		if (origin === reqOrigin) return { ok: true, value: undefined };
	} catch {
		// Malformed URL falls through to 403.
	}
	return { ok: false, status: 403, error: 'Cross-origin requests are not allowed.' };
}

/**
 * Parses and validates the JSON body of `POST /api/tutor` against size and turn ceilings.
 */
export async function parseAndValidateBody(
	request: Request
): Promise<GuardResult<TutorRequestBody>> {
	const raw = await request.text();
	if (encoder.encode(raw).length > MAX_PAYLOAD_BYTES) {
		return { ok: false, status: 413, error: 'Payload exceeds maximum size.' };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ok: false, status: 400, error: 'Invalid JSON body.' };
	}

	if (!isRecord(parsed)) {
		return { ok: false, status: 400, error: 'Body must be a JSON object.' };
	}

	const ctx = parsed.context;
	const msgs = parsed.messages;
	if (!isRecord(ctx) || !Array.isArray(msgs)) {
		return { ok: false, status: 400, error: 'Missing context or messages.' };
	}

	if (ctx.locale !== 'id' && ctx.locale !== 'en') {
		return { ok: false, status: 400, error: 'Invalid locale.' };
	}
	if (
		typeof ctx.questionId !== 'string' ||
		typeof ctx.title !== 'string' ||
		typeof ctx.statement !== 'string'
	) {
		return { ok: false, status: 400, error: 'Invalid question fields.' };
	}
	if (ctx.expectedType !== 'build-dfsm' && ctx.expectedType !== 'build-ndfsm') {
		return { ok: false, status: 400, error: 'Invalid expectedType.' };
	}
	if (!isStringArray(ctx.alphabet, 64) || !isStringArray(ctx.hints, 16)) {
		return { ok: false, status: 400, error: 'Invalid alphabet or hints.' };
	}

	const machine = ctx.machine;
	if (
		!isRecord(machine) ||
		(machine.kind !== 'dfsm' && machine.kind !== 'ndfsm') ||
		!isStringArray(machine.states, 128) ||
		!(machine.start === null || typeof machine.start === 'string') ||
		!isStringArray(machine.accepting, 128) ||
		!Array.isArray(machine.transitions)
	) {
		return { ok: false, status: 400, error: 'Invalid machine summary.' };
	}

	const transitions: TutorTransition[] = [];
	for (const tr of machine.transitions) {
		if (
			!isRecord(tr) ||
			typeof tr.from !== 'string' ||
			typeof tr.symbol !== 'string' ||
			typeof tr.to !== 'string'
		) {
			return { ok: false, status: 400, error: 'Invalid transition entry.' };
		}
		transitions.push({ from: tr.from, symbol: tr.symbol, to: tr.to });
	}

	const failure = ctx.failure;
	if (!isRecord(failure) || (failure.kind !== 'structure' && failure.kind !== 'wrong')) {
		return { ok: false, status: 400, error: 'Invalid failure payload.' };
	}

	let validatedFailure: TutorFailure;
	if (failure.kind === 'structure') {
		if (!Array.isArray(failure.issues)) {
			return { ok: false, status: 400, error: 'Invalid structure issues.' };
		}
		const issues: { key: string; text: string }[] = [];
		for (const item of failure.issues) {
			if (!isRecord(item) || typeof item.key !== 'string' || typeof item.text !== 'string') {
				return { ok: false, status: 400, error: 'Invalid structure issue entry.' };
			}
			issues.push({ key: item.key, text: item.text });
		}
		validatedFailure = { kind: 'structure', issues };
	} else {
		if (
			(failure.closeness !== 'close' && failure.closeness !== 'far') ||
			typeof failure.witness !== 'string' ||
			typeof failure.studentAccepted !== 'boolean' ||
			!isStringArray(failure.falseAccepts, 16) ||
			!isStringArray(failure.falseRejects, 16) ||
			!isStringArray(failure.endStates, 64) ||
			!Array.isArray(failure.trace)
		) {
			return { ok: false, status: 400, error: 'Invalid wrong-answer failure.' };
		}
		const trace: TutorTraceRow[] = [];
		for (const row of failure.trace) {
			if (
				!isRecord(row) ||
				typeof row.position !== 'number' ||
				typeof row.symbol !== 'string' ||
				!isStringArray(row.from, 64) ||
				!isStringArray(row.to, 64)
			) {
				return { ok: false, status: 400, error: 'Invalid trace row.' };
			}
			trace.push({ position: row.position, from: row.from, symbol: row.symbol, to: row.to });
		}
		validatedFailure = {
			kind: 'wrong',
			closeness: failure.closeness,
			witness: failure.witness,
			studentAccepted: failure.studentAccepted,
			falseAccepts: failure.falseAccepts,
			falseRejects: failure.falseRejects,
			trace,
			endStates: failure.endStates
		};
	}

	// Enforce turn cap: at most `MAX_TURNS * 2` total messages (user + assistant pairs).
	if (msgs.length === 0 || msgs.length > MAX_TURNS * 2) {
		return { ok: false, status: 400, error: 'Message count out of bounds.' };
	}

	const validatedMessages: TutorMessage[] = [];
	let userTurns = 0;
	for (const item of msgs) {
		if (
			!isRecord(item) ||
			(item.role !== 'user' && item.role !== 'assistant') ||
			typeof item.content !== 'string'
		) {
			return { ok: false, status: 400, error: 'Invalid message entry.' };
		}
		const trimmed = item.content.trim();
		if (trimmed.length === 0) {
			return { ok: false, status: 400, error: 'Empty message content.' };
		}
		if (item.role === 'user') {
			userTurns += 1;
			if (trimmed.length > MAX_USER_CHARS) {
				return { ok: false, status: 400, error: 'User message exceeds character limit.' };
			}
		}
		validatedMessages.push({ role: item.role, content: trimmed });
	}

	if (userTurns > MAX_TURNS) {
		return { ok: false, status: 400, error: 'Turn limit exceeded.' };
	}
	if (validatedMessages[validatedMessages.length - 1]?.role !== 'user') {
		return { ok: false, status: 400, error: 'Last message must be from user.' };
	}

	const validatedContext: TutorContext = {
		locale: ctx.locale,
		questionId: ctx.questionId,
		title: ctx.title,
		statement: ctx.statement,
		expectedType: ctx.expectedType,
		alphabet: ctx.alphabet,
		hints: ctx.hints,
		machine: {
			kind: machine.kind,
			states: machine.states,
			start: machine.start,
			accepting: machine.accepting,
			transitions
		},
		failure: validatedFailure
	};

	return {
		ok: true,
		value: {
			context: validatedContext,
			messages: validatedMessages
		}
	};
}

/**
 * Simple in-isolate sliding-window rate limiter (per IP) to prevent accidental abuse.
 * Default: 20 requests per 60 seconds per client key.
 */
export class RateLimiter {
	private readonly hits = new Map<string, number[]>();
	private readonly maxRequests: number;
	private readonly windowMs: number;

	constructor(maxRequests = 20, windowMs = 60_000) {
		this.maxRequests = maxRequests;
		this.windowMs = windowMs;
	}

	allow(key: string, now = Date.now()): boolean {
		const cutoff = now - this.windowMs;
		const existing = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
		if (existing.length >= this.maxRequests) {
			this.hits.set(key, existing);
			return false;
		}
		existing.push(now);
		this.hits.set(key, existing);
		// Keep memory bounded if many distinct IPs visit one isolate.
		if (this.hits.size > 1000) {
			for (const [k, list] of this.hits) {
				if (list.every((ts) => ts <= cutoff)) this.hits.delete(k);
			}
		}
		return true;
	}
}
