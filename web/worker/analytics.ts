// Same-origin PostHog HTTP Capture proxy (`POST /api/analytics`).
// Keeps CSP `connect-src 'self'` strict, works through ad-blockers, and never forwards PII or
// student machine contents — only allowlisted research events and primitive properties.
import { checkSameOrigin } from './guard.ts';
import type { FetchLike } from './llm-client.ts';

export const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com';
export const MAX_ANALYTICS_BYTES = 4096;

export const ALLOWED_ANALYTICS_EVENTS = new Set([
	'$pageview',
	'question_checked',
	'tutor_opened',
	'tutor_message',
	'workstation_mode'
]);

export interface AnalyticsEnv {
	POSTHOG_API_KEY?: string;
	POSTHOG_HOST?: string;
}

const encoder = new TextEncoder();

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeProperties(raw: unknown): Record<string, string | number | boolean> {
	if (!isRecord(raw)) return {};
	const out: Record<string, string | number | boolean> = {};
	let count = 0;
	for (const [key, val] of Object.entries(raw)) {
		if (count >= 20) break;
		if (key.length === 0 || key.length > 64) continue;
		if (typeof val === 'string') {
			out[key] = val.slice(0, 256);
			count += 1;
		} else if (typeof val === 'number' && Number.isFinite(val)) {
			out[key] = val;
			count += 1;
		} else if (typeof val === 'boolean') {
			out[key] = val;
			count += 1;
		}
	}
	return out;
}

/**
 * Handles `POST /api/analytics`.
 * Returns `204 No Content` on success or when `POSTHOG_API_KEY` is unconfigured (silent no-op
 * in local dev / CI / Daerah 3T offline fallback).
 */
export async function handleAnalyticsRequest(
	request: Request,
	env: AnalyticsEnv,
	fetchImpl: FetchLike = fetch
): Promise<Response> {
	if (request.method !== 'POST') {
		return new Response(null, { status: 405 });
	}

	const originCheck = checkSameOrigin(request);
	if (!originCheck.ok) {
		return new Response(null, { status: 403 });
	}

	const raw = await request.text();
	if (encoder.encode(raw).length > MAX_ANALYTICS_BYTES) {
		return new Response(null, { status: 413 });
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return new Response(null, { status: 400 });
	}

	if (!isRecord(parsed)) {
		return new Response(null, { status: 400 });
	}

	const event = typeof parsed.event === 'string' ? parsed.event : '';
	const distinctId = typeof parsed.distinct_id === 'string' ? parsed.distinct_id.trim() : '';
	if (!ALLOWED_ANALYTICS_EVENTS.has(event) || distinctId.length < 4 || distinctId.length > 128) {
		return new Response(null, { status: 400 });
	}

	const apiKey = env.POSTHOG_API_KEY?.trim();
	if (!apiKey) {
		return new Response(null, { status: 204 });
	}

	const host = (env.POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST).replace(/\/+$/, '');
	const properties = {
		...sanitizeProperties(parsed.properties),
		$lib: 'tebea-worker'
	};

	try {
		await fetchImpl(`${host}/capture/`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				api_key: apiKey,
				event,
				distinct_id: distinctId,
				properties
			}),
			signal: AbortSignal.timeout(5000)
		});
	} catch {
		// Analytics must never break or surface errors to students.
	}

	return new Response(null, { status: 204 });
}
