// Same-origin Cloudflare Worker entrypoint for TEBEA.
// Only `/api/tutor` and `/api/analytics` are routed here (`run_worker_first` in wrangler.jsonc);
// all other paths fall through to static assets via `env.ASSETS.fetch(request)`.
import { handleAnalyticsRequest } from './analytics.ts';
import type { AnalyticsEnv } from './analytics.ts';
import { RateLimiter, checkSameOrigin, parseAndValidateBody } from './guard.ts';
import { callLlm } from './llm-client.ts';
import type { FetchLike } from './llm-client.ts';
import { buildSocraticSystemPrompt } from './socratic-prompt.ts';

export interface AssetsBinding {
	fetch(request: Request): Promise<Response>;
}

export interface TutorEnv extends AnalyticsEnv {
	ASSETS?: AssetsBinding;
	AI_API_KEY?: string;
	DEEPSEEK_TEBEA_AI_API_KEY?: string;
	AI_BASE_URL?: string;
	AI_MODEL?: string;
}

const defaultLimiter = new RateLimiter();

function jsonResponse(body: unknown, status: number): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}

/**
 * Handles `POST /api/tutor`. Exported for unit testing with injected `fetchImpl` and `limiter`.
 */
export async function handleTutorRequest(
	request: Request,
	env: TutorEnv,
	options?: { fetchImpl?: FetchLike; limiter?: RateLimiter; now?: number }
): Promise<Response> {
	if (request.method !== 'POST') {
		return jsonResponse({ error: 'Method not allowed.' }, 405);
	}

	const originCheck = checkSameOrigin(request);
	if (!originCheck.ok) {
		return jsonResponse({ error: originCheck.error }, originCheck.status);
	}

	const limiter = options?.limiter ?? defaultLimiter;
	const clientIp =
		request.headers.get('cf-connecting-ip') ??
		request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
		'local';
	if (!limiter.allow(clientIp, options?.now)) {
		return jsonResponse({ error: 'Too many requests.' }, 429);
	}

	const parsed = await parseAndValidateBody(request);
	if (!parsed.ok) {
		return jsonResponse({ error: parsed.error }, parsed.status);
	}

	const apiKey = env.AI_API_KEY?.trim() || env.DEEPSEEK_TEBEA_AI_API_KEY?.trim();
	if (!apiKey) {
		return jsonResponse({ error: 'Tutor AI is not configured.' }, 503);
	}

	const systemPrompt = buildSocraticSystemPrompt(parsed.value.context);
	const result = await callLlm(
		{
			apiKey,
			...(env.AI_BASE_URL ? { baseUrl: env.AI_BASE_URL } : {}),
			...(env.AI_MODEL ? { model: env.AI_MODEL } : {})
		},
		systemPrompt,
		parsed.value.messages,
		options?.fetchImpl
	);

	if (!result.ok) {
		return jsonResponse({ error: result.reason }, result.status);
	}

	return jsonResponse(
		{
			mode: 'online',
			content: result.content,
			...(parsed.value.context.failure.kind === 'wrong'
				? { tryInput: parsed.value.context.failure.witness }
				: {})
		},
		200
	);
}

export default {
	async fetch(request: Request, env: TutorEnv): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === '/api/tutor') {
			return handleTutorRequest(request, env);
		}
		if (url.pathname === '/api/analytics') {
			return handleAnalyticsRequest(request, env);
		}
		if (env.ASSETS) {
			return env.ASSETS.fetch(request);
		}
		return new Response('Not found', { status: 404 });
	}
};
