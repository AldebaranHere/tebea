import { describe, expect, it } from 'vitest';
import { captureEvent, capturePageview } from './posthog.ts';

describe('posthog browser analytics client', () => {
	it('skips sending silently when offline', () => {
		const sent: string[] = [];
		captureEvent(
			'question_checked',
			{ question_id: 'berakhiran-10', verdict: 'right' },
			{ isOnline: () => false, send: (p) => sent.push(p) }
		);
		expect(sent).toEqual([]);
	});

	it('sends $pageview with pathname and locale when online', () => {
		const sent: string[] = [];
		capturePageview('/soal/berakhiran-10', 'id', {
			isOnline: () => true,
			send: (p) => sent.push(p)
		});
		expect(sent).toHaveLength(1);
		const parsed = JSON.parse(sent[0]!) as {
			event: string;
			distinct_id: string;
			properties: Record<string, unknown>;
		};
		expect(parsed.event).toBe('$pageview');
		expect(parsed.distinct_id.length).toBeGreaterThanOrEqual(4);
		expect(parsed.properties.$pathname).toBe('/soal/berakhiran-10');
		expect(parsed.properties.locale).toBe('id');
	});
});
