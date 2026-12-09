import { describe, expect, it } from 'vitest';
import '#lib/i18n/translate.ts';
import type { MachineDocument } from '../editor/document.ts';
import type { Grade } from './grade.ts';
import type { QuestionPage } from './summaries.ts';
import { buildTutorContext } from './tutor-context.ts';
import { MAX_PAYLOAD_BYTES } from './tutor-types.ts';

const sampleQuestion: QuestionPage = {
	id: 'dfsm-ends-ab',
	type: 'build-dfsm',
	difficulty: 1,
	week: 2,
	pattern: 'ends-with',
	references: {},
	position: { n: 1, total: 10 },
	alphabet: ['a', 'b'],
	constraints: { minimal: true },
	title: { id: 'Berakhiran ab', en: 'Ends with ab' },
	statement: {
		id: 'Bangun DFSM atas {a, b} yang menerima string berakhiran ab.',
		en: 'Build a DFSM over {a, b} that accepts strings ending with ab.'
	},
	hints: [
		{ id: 'Catat apakah huruf terakhir adalah a.', en: 'Track whether the last letter is a.' },
		{ id: 'Tambahkan state penerima untuk akhiran ab.', en: 'Add an accepting state for ab.' }
	]
};

const sampleDoc: MachineDocument = {
	schemaVersion: 1,
	title: 'Jawaban',
	kind: 'dfsm',
	alphabet: ['a', 'b'],
	states: [
		{ id: 0, name: 'q0', x: 100, y: 200 },
		{ id: 1, name: 'q1', x: 300, y: 200 }
	],
	start: 0,
	accepting: [1],
	transitions: [
		{ from: 0, on: 'a', to: 1 },
		{ from: 0, on: 'b', to: 0 },
		{ from: 1, on: 'a', to: 1 },
		{ from: 1, on: 'b', to: 0 }
	],
	nextStateId: 2
};

describe('buildTutorContext', () => {
	it('returns null for right, stopped, and failed grades', () => {
		const grades: Grade[] = [
			{ kind: 'right' },
			{ kind: 'stopped', reason: 'max_steps' },
			{ kind: 'failed', error: { key: 'feedback.failed', params: {} } }
		];
		for (const grade of grades) {
			expect(
				buildTutorContext({ question: sampleQuestion, doc: sampleDoc, grade, locale: 'id' })
			).toBeNull();
		}
	});

	it('extracts structure issues with localized text and stripped coordinates', () => {
		const grade: Grade = {
			kind: 'structure',
			issues: [
				{
					severity: 'error',
					message: { key: 'error.missing_start', params: {} }
				},
				{
					severity: 'error',
					message: { key: 'feedback.not_minimal', params: { states: 4, min: 3 } }
				}
			]
		};
		const ctx = buildTutorContext({
			question: sampleQuestion,
			doc: sampleDoc,
			grade,
			locale: 'id'
		});
		expect(ctx).not.toBeNull();
		expect(ctx!.failure.kind).toBe('structure');
		const failure = ctx!.failure;
		if (failure.kind !== 'structure') throw new Error('expected structure failure');
		expect(failure.issues).toHaveLength(2);
		expect(failure.issues[0]?.key).toBe('error.missing_start');
		expect(failure.issues[1]?.text).toContain('minimal');
		// Coordinates x/y are stripped from machine summary.
		expect(JSON.stringify(ctx!.machine)).not.toContain('100');
		expect(ctx!.machine.states).toEqual(['q0', 'q1']);
		expect(ctx!.machine.start).toBe('q0');
		expect(ctx!.machine.accepting).toEqual(['q1']);
	});

	it('extracts wrong grade witness, trace, and caps sample lists to 4', () => {
		const many = ['a', 'aa', 'aaa', 'aaaa', 'aaaaa', 'aaaaaa'].map((input) => ({
			input,
			text: input
		}));
		const grade: Grade = {
			kind: 'wrong',
			closeness: 'close',
			accepted: many,
			rejected: [{ input: 'ab', text: 'ab' }],
			truncated: true,
			witness: { input: 'ab', text: 'ab' },
			computation: {
				accepted: false,
				rows: [
					{ position: 0, from: ['q0'], symbol: 'a', to: ['q1'] },
					{ position: 1, from: ['q1'], symbol: 'b', to: ['q0'] }
				],
				end: ['q0']
			}
		};
		const ctx = buildTutorContext({
			question: sampleQuestion,
			doc: sampleDoc,
			grade,
			locale: 'en'
		});
		expect(ctx).not.toBeNull();
		expect(ctx!.title).toBe('Ends with ab');
		expect(ctx!.failure.kind).toBe('wrong');
		const failure = ctx!.failure;
		if (failure.kind !== 'wrong') throw new Error('expected wrong failure');
		expect(failure.witness).toBe('ab');
		expect(failure.studentAccepted).toBe(false);
		expect(failure.falseAccepts).toHaveLength(4);
		expect(failure.falseRejects).toEqual(['ab']);
		expect(failure.trace).toHaveLength(2);
		expect(failure.endStates).toEqual(['q0']);
	});

	it('enforces payload size ceiling on oversized machines and traces', () => {
		const states = Array.from({ length: 120 }, (_, i) => ({
			id: i,
			name: `state_long_name_${i}`,
			x: i * 10,
			y: 0
		}));
		const transitions = states.map((s, i) => ({
			from: s.id,
			on: 'a',
			to: (i + 1) % states.length
		}));
		const bigDoc: MachineDocument = {
			...sampleDoc,
			states,
			transitions,
			nextStateId: 120
		};
		const bigTrace = Array.from({ length: 80 }, (_, i) => ({
			position: i,
			from: [`state_long_name_${i}`],
			symbol: 'a',
			to: [`state_long_name_${(i + 1) % 120}`]
		}));
		const grade: Grade = {
			kind: 'wrong',
			closeness: 'far',
			accepted: [],
			rejected: [{ input: 'a'.repeat(80), text: 'a'.repeat(80) }],
			truncated: false,
			witness: { input: 'a'.repeat(80), text: 'a'.repeat(80) },
			computation: {
				accepted: false,
				rows: bigTrace,
				end: ['state_long_name_80']
			}
		};
		const ctx = buildTutorContext({
			question: sampleQuestion,
			doc: bigDoc,
			grade,
			locale: 'id'
		});
		expect(ctx).not.toBeNull();
		const bytes = new TextEncoder().encode(JSON.stringify(ctx)).length;
		expect(bytes).toBeLessThan(MAX_PAYLOAD_BYTES);
	});
});
