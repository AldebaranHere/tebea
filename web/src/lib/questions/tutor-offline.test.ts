import { describe, expect, it } from 'vitest';
import '#lib/i18n/translate.ts';
import { openingOfflineReply, respondOffline } from './tutor-offline.ts';
import type { TutorContext, TutorMessage } from './tutor-types.ts';

const wrongContext: TutorContext = {
	locale: 'id',
	questionId: 'dfsm-ends-ab',
	title: 'Berakhiran ab',
	statement: 'Bangun DFSM atas {a, b} yang menerima string berakhiran ab.',
	expectedType: 'build-dfsm',
	alphabet: ['a', 'b'],
	hints: ['Catat apakah huruf terakhir adalah a.', 'Bedakan state akhir ab dari state lainnya.'],
	machine: {
		kind: 'dfsm',
		states: ['q0', 'q1'],
		start: 'q0',
		accepting: ['q1'],
		transitions: [
			{ from: 'q0', symbol: 'a', to: 'q1' },
			{ from: 'q0', symbol: 'b', to: 'q0' },
			{ from: 'q1', symbol: 'a', to: 'q1' },
			{ from: 'q1', symbol: 'b', to: 'q0' }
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

const structureContext: TutorContext = {
	...wrongContext,
	locale: 'en',
	failure: {
		kind: 'structure',
		issues: [{ key: 'feedback.not_minimal', text: 'Your machine has 4 states; minimum is 3.' }]
	}
};

describe('tutor-offline (Daerah 3T deterministic engine)', () => {
	it('opens with a grounded Socratic question for wrong answers and provides quick chips', () => {
		const reply = openingOfflineReply(wrongContext);
		expect(reply.mode).toBe('offline');
		expect(reply.content).toContain('"ab"');
		expect(reply.content).toContain('q0');
		expect(reply.content).toContain('?');
		expect(reply.tryInput).toBe('ab');
		expect(reply.actions.map((a) => a.id)).toEqual([
			'why_failed',
			'trace_step',
			'next_hint',
			'try_in_sim'
		]);
	});

	it('opens with structure guidance for structure errors without try_in_sim', () => {
		const reply = openingOfflineReply(structureContext);
		expect(reply.mode).toBe('offline');
		expect(reply.content).toContain('4 states');
		expect(reply.content).toContain('merged');
		expect(reply.tryInput).toBeUndefined();
		expect(reply.actions.map((a) => a.id)).toEqual(['why_failed', 'next_hint']);
	});

	it('walks through progressive hints and handles exhaustion cleanly', () => {
		const history: TutorMessage[] = [];
		const r1 = respondOffline(wrongContext, history, 'Minta petunjuk', 'next_hint');
		expect(r1.content).toContain(wrongContext.hints[0]!);
		history.push({ role: 'assistant', content: r1.content });

		const r2 = respondOffline(wrongContext, history, 'Minta petunjuk', 'next_hint');
		expect(r2.content).toContain(wrongContext.hints[1]!);
		expect(r2.actions.some((a) => a.id === 'next_hint')).toBe(false);
		history.push({ role: 'assistant', content: r2.content });

		const r3 = respondOffline(wrongContext, history, 'petunjuk lagi', 'next_hint');
		expect(r3.content).toContain('Semua petunjuk');
	});

	it('walks through trace steps one at a time', () => {
		const history: TutorMessage[] = [];
		const s1 = respondOffline(wrongContext, history, 'Lihat langkah', 'trace_step');
		expect(s1.content).toContain('Langkah 1/2');
		expect(s1.content).toContain('q0');
		expect(s1.content).toContain('q1');
		history.push({ role: 'assistant', content: s1.content });

		const s2 = respondOffline(wrongContext, history, 'Lihat langkah', 'trace_step');
		expect(s2.content).toContain('Langkah 2/2');
		expect(s2.actions.some((a) => a.id === 'trace_step')).toBe(false);
	});

	it('answers questions about a specific state using only the student machine transitions', () => {
		const reply = respondOffline(wrongContext, [], 'Fungsi q1 di mesinku apa?');
		expect(reply.content).toContain('q1');
		expect(reply.content).toContain('state penerima');
		expect(reply.content).toContain('a → q1');
		expect(reply.content).toContain('b → q0');
	});

	it('reports both false accepts and false rejects on why_failed', () => {
		const reply = respondOffline(wrongContext, [], 'Kenapa salah?', 'why_failed');
		expect(reply.content).toContain('"a"');
		expect(reply.content).toContain('"ab"');
	});
});
