import { describe, expect, it, vi } from 'vitest';
import '#lib/i18n/translate.ts';
import { sendTutorMessage } from './tutor-client.ts';
import type { TutorContext } from './tutor-types.ts';

const context: TutorContext = {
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

describe('sendTutorMessage', () => {
	it('returns online reply when /api/tutor responds 200', async () => {
		const mockFetch = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						mode: 'online',
						content: 'Setelah membaca "a", mesinmu ada di q1. Apa yang terjadi pada "b"?',
						tryInput: 'ab'
					}),
					{ status: 200 }
				)
		);
		const reply = await sendTutorMessage({
			context,
			history: [],
			userMessage: 'Kenapa ab ditolak?',
			isOnline: () => true,
			fetchImpl: mockFetch
		});
		expect(mockFetch).toHaveBeenCalledTimes(1);
		expect(reply.mode).toBe('online');
		expect(reply.content).toContain('q1');
		expect(reply.tryInput).toBe('ab');
		expect(reply.actions.length).toBeGreaterThan(0);
	});

	it('skips fetch completely and returns offline reply when navigator is offline', async () => {
		const mockFetch = vi.fn();
		const reply = await sendTutorMessage({
			context,
			history: [],
			userMessage: 'Minta petunjuk',
			actionId: 'next_hint',
			isOnline: () => false,
			fetchImpl: mockFetch
		});
		expect(mockFetch).not.toHaveBeenCalled();
		expect(reply.mode).toBe('offline');
		expect(reply.content).toContain('Catat huruf terakhir.');
	});

	it('transparently degrades to offline reply on 503, 429, or network failure', async () => {
		for (const impl of [
			async () => new Response('unconfigured', { status: 503 }),
			async () => new Response('rate limited', { status: 429 }),
			async () => {
				throw new TypeError('Failed to fetch');
			}
		]) {
			const reply = await sendTutorMessage({
				context,
				history: [],
				userMessage: 'Kenapa salah?',
				actionId: 'why_failed',
				isOnline: () => true,
				fetchImpl: impl
			});
			expect(reply.mode).toBe('offline');
			expect(reply.content).toContain('"ab"');
		}
	});
});
