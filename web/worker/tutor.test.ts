import { describe, expect, it } from 'vitest';
import { MAX_PAYLOAD_BYTES, MAX_TURNS, MAX_USER_CHARS } from '../src/lib/questions/tutor-types.ts';
import type { TutorContext, TutorRequestBody } from '../src/lib/questions/tutor-types.ts';
import { RateLimiter } from './guard.ts';
import { handleTutorRequest } from './index.ts';
import { buildSocraticSystemPrompt } from './socratic-prompt.ts';

const baseContext: TutorContext = {
	locale: 'id',
	questionId: 'dfsm-ends-ab',
	title: 'Berakhiran ab',
	statement: 'Bangun DFSM atas {a, b} yang menerima string berakhiran ab.',
	expectedType: 'build-dfsm',
	alphabet: ['a', 'b'],
	hints: ['Catat huruf terakhir.'],
	machine: {
		kind: 'dfsm',
		states: ['q0', 'q1'],
		start: 'q0',
		accepting: ['q1'],
		transitions: [
			{ from: 'q0', symbol: 'a', to: 'q1' },
			{ from: 'q0', symbol: 'b', to: 'q0' }
		]
	},
	failure: {
		kind: 'wrong',
		closeness: 'close',
		witness: 'ab',
		studentAccepted: false,
		falseAccepts: ['a'],
		falseRejects: ['ab'],
		trace: [
			{ position: 0, from: ['q0'], symbol: 'a', to: ['q1'] },
			{ position: 1, from: ['q1'], symbol: 'b', to: ['q0'] }
		],
		endStates: ['q0']
	}
};

function makeRequest(
	body: unknown,
	init?: { method?: string; origin?: string; ip?: string; rawBody?: string }
): Request {
	const headers = new Headers({ 'content-type': 'application/json' });
	if (init?.origin) headers.set('origin', init.origin);
	if (init?.ip) headers.set('cf-connecting-ip', init.ip);
	return new Request('https://tebea.example/api/tutor', {
		method: init?.method ?? 'POST',
		headers,
		body: init?.method === 'GET' ? undefined : (init?.rawBody ?? JSON.stringify(body))
	});
}

describe('Cloudflare Worker /api/tutor', () => {
	it('builds a grounded Socratic system prompt with witness and strict rules', () => {
		const prompt = buildSocraticSystemPrompt(baseContext);
		expect(prompt).toContain('AT MOST ONE focused guiding question');
		expect(prompt).toContain('NEVER give the complete transition table');
		expect(prompt).toContain('"ab"');
		expect(prompt).toContain('q0 --a--> q1');
	});

	it('rejects non-POST methods with 405', async () => {
		const res = await handleTutorRequest(
			makeRequest(null, { method: 'GET' }),
			{ AI_API_KEY: 'test-key' },
			{ limiter: new RateLimiter() }
		);
		expect(res.status).toBe(405);
	});

	it('rejects cross-origin requests with 403', async () => {
		const body: TutorRequestBody = {
			context: baseContext,
			messages: [{ role: 'user', content: 'Kenapa ab ditolak?' }]
		};
		const res = await handleTutorRequest(
			makeRequest(body, { origin: 'https://evil.example' }),
			{ AI_API_KEY: 'test-key' },
			{ limiter: new RateLimiter() }
		);
		expect(res.status).toBe(403);
	});

	it('rejects payloads exceeding MAX_PAYLOAD_BYTES with 413', async () => {
		const huge = 'x'.repeat(MAX_PAYLOAD_BYTES + 1);
		const res = await handleTutorRequest(
			makeRequest(null, { rawBody: huge }),
			{ AI_API_KEY: 'test-key' },
			{ limiter: new RateLimiter() }
		);
		expect(res.status).toBe(413);
	});

	it('enforces MAX_USER_CHARS and MAX_TURNS boundaries with 400', async () => {
		const tooLong: TutorRequestBody = {
			context: baseContext,
			messages: [{ role: 'user', content: 'a'.repeat(MAX_USER_CHARS + 1) }]
		};
		const r1 = await handleTutorRequest(
			makeRequest(tooLong),
			{ AI_API_KEY: 'test-key' },
			{ limiter: new RateLimiter() }
		);
		expect(r1.status).toBe(400);

		const tooManyTurns: TutorRequestBody = {
			context: baseContext,
			messages: Array.from({ length: MAX_TURNS * 2 + 1 }, (_, i) => ({
				role: i % 2 === 0 ? 'user' : 'assistant',
				content: `turn ${i}`
			}))
		};
		const r2 = await handleTutorRequest(
			makeRequest(tooManyTurns),
			{ AI_API_KEY: 'test-key' },
			{ limiter: new RateLimiter() }
		);
		expect(r2.status).toBe(400);
	});

	it('enforces per-IP rate limiting with 429', async () => {
		const limiter = new RateLimiter(2, 60_000);
		const body: TutorRequestBody = {
			context: baseContext,
			messages: [{ role: 'user', content: 'Halo' }]
		};
		const mockFetch = async () =>
			new Response(JSON.stringify({ choices: [{ message: { content: 'Apa peran q1?' } }] }), {
				status: 200
			});
		const r1 = await handleTutorRequest(
			makeRequest(body, { ip: '1.2.3.4' }),
			{ AI_API_KEY: 'test-key' },
			{ limiter, fetchImpl: mockFetch, now: 1000 }
		);
		const r2 = await handleTutorRequest(
			makeRequest(body, { ip: '1.2.3.4' }),
			{ AI_API_KEY: 'test-key' },
			{ limiter, fetchImpl: mockFetch, now: 2000 }
		);
		const r3 = await handleTutorRequest(
			makeRequest(body, { ip: '1.2.3.4' }),
			{ AI_API_KEY: 'test-key' },
			{ limiter, fetchImpl: mockFetch, now: 3000 }
		);
		expect(r1.status).toBe(200);
		expect(r2.status).toBe(200);
		expect(r3.status).toBe(429);
	});

	it('returns 503 when AI_API_KEY is missing so client degrades to offline mode', async () => {
		const body: TutorRequestBody = {
			context: baseContext,
			messages: [{ role: 'user', content: 'Kenapa salah?' }]
		};
		const res = await handleTutorRequest(makeRequest(body), {}, { limiter: new RateLimiter() });
		expect(res.status).toBe(503);
	});

	it('proxies valid same-origin request to OpenAI-compatible upstream and returns online reply', async () => {
		const body: TutorRequestBody = {
			context: baseContext,
			messages: [{ role: 'user', content: 'Kenapa ab ditolak?' }]
		};
		let capturedUrl = '';
		let capturedAuth = '';
		const mockFetch = async (url: string, init: RequestInit) => {
			capturedUrl = url;
			capturedAuth = new Headers(init.headers).get('authorization') ?? '';
			return new Response(
				JSON.stringify({
					choices: [
						{
							message: {
								content: 'Setelah membaca "a", mesinmu di q1. Apa yang terjadi saat membaca "b"?'
							}
						}
					]
				}),
				{ status: 200 }
			);
		};
		const res = await handleTutorRequest(
			makeRequest(body, { origin: 'https://tebea.example' }),
			{
				DEEPSEEK_TEBEA_AI_API_KEY: 'sk-secret',
				AI_BASE_URL: 'https://api.deepseek.com/v1',
				AI_MODEL: 'deepseek-chat'
			},
			{ limiter: new RateLimiter(), fetchImpl: mockFetch }
		);
		expect(res.status).toBe(200);
		expect(capturedUrl).toBe('https://api.deepseek.com/v1/chat/completions');
		expect(capturedAuth).toBe('Bearer sk-secret');
		const data = (await res.json()) as { mode: string; content: string; tryInput?: string };
		expect(data.mode).toBe('online');
		expect(data.content).toContain('q1');
		expect(data.tryInput).toBe('ab');
	});
});
