import { describe, expect, it } from 'vitest';
import { MAX_ANALYTICS_BYTES, handleAnalyticsRequest } from './analytics.ts';

function makeAnalyticsRequest(
	body: unknown,
	init?: { method?: string; origin?: string; rawBody?: string }
): Request {
	const headers = new Headers({ 'content-type': 'application/json' });
	if (init?.origin) headers.set('origin', init.origin);
	return new Request('https://tebea.example/api/analytics', {
		method: init?.method ?? 'POST',
		headers,
		body: init?.method === 'GET' ? undefined : (init?.rawBody ?? JSON.stringify(body))
	});
}

describe('Cloudflare Worker /api/analytics (PostHog proxy)', () => {
	it('rejects non-POST, cross-origin, oversized, and unknown events', async () => {
		expect(
			(await handleAnalyticsRequest(makeAnalyticsRequest(null, { method: 'GET' }), {})).status
		).toBe(405);
		expect(
			(
				await handleAnalyticsRequest(
					makeAnalyticsRequest(
						{ event: '$pageview', distinct_id: 'anon-1234' },
						{ origin: 'https://evil.example' }
					),
					{}
				)
			).status
		).toBe(403);
		expect(
			(
				await handleAnalyticsRequest(
					makeAnalyticsRequest(null, { rawBody: 'x'.repeat(MAX_ANALYTICS_BYTES + 1) }),
					{}
				)
			).status
		).toBe(413);
		expect(
			(
				await handleAnalyticsRequest(
					makeAnalyticsRequest({ event: 'arbitrary_event', distinct_id: 'anon-1234' }),
					{}
				)
			).status
		).toBe(400);
	});

	it('returns 204 silently when POSTHOG_API_KEY is not configured', async () => {
		let called = false;
		const res = await handleAnalyticsRequest(
			makeAnalyticsRequest({
				event: '$pageview',
				distinct_id: 'anon-1234',
				properties: { $pathname: '/soal' }
			}),
			{},
			async () => {
				called = true;
				return new Response('ok');
			}
		);
		expect(res.status).toBe(204);
		expect(called).toBe(false);
	});

	it('forwards valid events to PostHog /capture/ with sanitized primitive properties', async () => {
		let capturedUrl = '';
		let capturedBody = '';
		const res = await handleAnalyticsRequest(
			makeAnalyticsRequest(
				{
					event: 'question_checked',
					distinct_id: 'anon-1234',
					properties: {
						question_id: 'berakhiran-10',
						verdict: 'right',
						nested: { shouldDrop: true }
					}
				},
				{ origin: 'https://tebea.example' }
			),
			{ POSTHOG_API_KEY: 'phc_test_key', POSTHOG_HOST: 'https://eu.i.posthog.com/' },
			async (url, init) => {
				capturedUrl = url;
				capturedBody = String(init.body ?? '');
				return new Response(JSON.stringify({ status: 1 }), { status: 200 });
			}
		);
		expect(res.status).toBe(204);
		expect(capturedUrl).toBe('https://eu.i.posthog.com/capture/');
		const sent = JSON.parse(capturedBody) as {
			api_key: string;
			event: string;
			distinct_id: string;
			properties: Record<string, unknown>;
		};
		expect(sent.api_key).toBe('phc_test_key');
		expect(sent.event).toBe('question_checked');
		expect(sent.properties.question_id).toBe('berakhiran-10');
		expect(sent.properties.nested).toBeUndefined();
		expect(sent.properties.$lib).toBe('tebea-worker');
	});
});
