// TM-M3: machines with several tapes in the document, its commands, storage, labels and the run view.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import init, * as wasm from '../engine/tm-wasm/engine_tm_wasm.js';
import { createSyncTmEngine } from '../engine/tm-handlers.ts';
import type { TmEngineApi } from '../engine/tm-protocol.ts';
import { createTmMachine, openLatestTm, readStoredTm } from '../storage/tm-work.ts';
import { createMemoryStore } from '../storage/memory.ts';
import { tmDiagram, tmEdgeText, tmTransitionLabel } from './diagram/tm-diagram.ts';
import { applyTmCommand, tapeRemovalEffect } from './tm-commands.ts';
import type { TmCommand } from './tm-commands.ts';
import {
	createTmDocument,
	fromEngineTm,
	parseTmDocumentText,
	serializeTmDocument,
	tmDocumentsEqual,
	toEngineTm
} from './tm-document.ts';
import type { TmActionEntry, TmDocument, TmMove } from './tm-document.ts';
import { createTmHistory } from './tm-history.ts';
import { tmRowCommands, tmRowsOf } from './tm-label.ts';
import { createTmRunner } from './tm-run.ts';
import { aToBSample } from './tm-samples.ts';

let engine: TmEngineApi;

beforeAll(async () => {
	const bytes = readFileSync(new URL('../engine/tm-wasm/engine_tm_wasm_bg.wasm', import.meta.url));
	await init({ module_or_path: bytes });
	engine = createSyncTmEngine(wasm);
});

const act = (read: string | null, write: string | null, move: TmMove): TmActionEntry => ({
	read,
	write,
	move
});

function apply(doc: TmDocument, command: TmCommand): TmDocument {
	const result = applyTmCommand(doc, command);
	if (!result.ok) throw new Error(result.error.key);
	return result.doc;
}

/** The two-tape copy machine of the task. */
function copyMachine(): TmDocument {
	const add = (from: number, to: number, ...actions: TmActionEntry[]): TmCommand => ({
		type: 'addTransition',
		from,
		to,
		actions
	});
	return apply(createTmDocument(), {
		type: 'batch',
		commands: [
			{ type: 'setTapes', tapes: 2 },
			{ type: 'addInputSymbol', symbol: 'a' },
			{ type: 'addInputSymbol', symbol: 'b' },
			{ type: 'addState', x: 100, y: 100, name: 's0' },
			{ type: 'addState', x: 260, y: 100, name: 'q' },
			{ type: 'addState', x: 420, y: 100, name: 'h' },
			{ type: 'setStart', id: 0 },
			{ type: 'setAccepting', id: 2, accepting: true },
			add(0, 1, act(null, null, 'R'), act(null, null, 'S')),
			add(1, 1, act('a', 'a', 'R'), act(null, 'a', 'R')),
			add(1, 1, act('b', 'b', 'R'), act(null, 'b', 'R')),
			add(1, 2, act(null, null, 'S'), act(null, null, 'S'))
		]
	});
}

describe('a Turing document with several tapes', () => {
	it('is accepted by the engine and copies the input to tape 2', () => {
		const answer = engine.simulateTm(toEngineTm(copyMachine()), 'ab');
		if (!answer.ok) throw new Error(answer.error.key);
		expect(answer.value.outcome).toBe('accepted');
		expect(answer.value.tapes[1]!.cells).toEqual(['a', 'b', null]);
		expect(answer.value.clean).toBe(false);
	});

	it('round-trips through JSON, the engine format and the store', async () => {
		const doc = copyMachine();
		const parsed = parseTmDocumentText(serializeTmDocument(doc));
		expect(parsed.ok && tmDocumentsEqual(parsed.value, doc)).toBe(true);
		expect(fromEngineTm(toEngineTm(doc)).tapes).toBe(2);
		const store = createMemoryStore();
		await createTmMachine(store, doc);
		expect((await openLatestTm(store)).doc.transitions).toEqual(doc.transitions);
	});

	it('keeps a saved one-tape record readable as it is', () => {
		const text = serializeTmDocument(aToBSample());
		expect(text).toContain('"tapes":1');
		const read = readStoredTm(text);
		expect(read.ok && serializeTmDocument(read.doc)).toBe(text);
	});

	it('refuses 0 and 6 tapes and a wrong action count', () => {
		for (const tapes of [0, 6, 1.5]) {
			const result = applyTmCommand(createTmDocument(), { type: 'setTapes', tapes });
			expect(result.ok ? '' : result.error.key).toBe('tm.unsupported_tapes');
			const text = serializeTmDocument(createTmDocument()).replace('"tapes":1', `"tapes":${tapes}`);
			expect(parseTmDocumentText(text).ok).toBe(false);
		}
		expect(apply(createTmDocument(), { type: 'setTapes', tapes: 5 }).tapes).toBe(5);
		const wrong = applyTmCommand(copyMachine(), {
			type: 'addTransition',
			from: 0,
			to: 0,
			actions: [act(null, null, 'S')]
		});
		expect(wrong.ok ? '' : wrong.error.key).toBe('tm.wrong_action_count');
		const short = serializeTmDocument(copyMachine()).replace('"tapes":2', '"tapes":3');
		const read = parseTmDocumentText(short);
		expect(read.ok ? '' : read.error.key).toBe('tm.wrong_action_count');
	});

	it('adds blank staying actions, drops the last tapes, and undoes both in one step', () => {
		const history = createTmHistory(aToBSample());
		const before = history.doc;
		history.execute({ type: 'setTapes', tapes: 3 });
		expect(history.doc.transitions[0]!.actions.slice(1)).toEqual([
			act(null, null, 'S'),
			act(null, null, 'S')
		]);
		history.execute({ type: 'setTapes', tapes: 1 });
		expect(history.doc.transitions).toEqual(before.transitions);
		history.undo();
		expect(history.doc.tapes).toBe(3);
		history.undo();
		expect(tmDocumentsEqual(history.doc, before)).toBe(true);
	});

	it('merges transitions that become identical and keeps competing ones', () => {
		const add = (to: number, second: TmActionEntry): TmCommand => ({
			type: 'addTransition',
			from: 0,
			to,
			actions: [act(null, null, 'R'), second]
		});
		const doc = apply(copyMachine(), {
			type: 'batch',
			commands: [add(1, act('a', 'a', 'S')), add(2, act('b', 'b', 'S'))]
		});
		expect(tapeRemovalEffect(doc, 1)).toEqual({ merged: 1, competing: 2 });
		const one = apply(doc, { type: 'setTapes', tapes: 1 });
		expect(one.transitions).toHaveLength(doc.transitions.length - 1);
		// What is left to choose between is still there, and the checks name it.
		expect(one.transitions.filter((t) => t.from === 0).map((t) => t.to)).toEqual([1, 2]);
		const issues = engine.validateTm(toEngineTm(one));
		expect(issues.ok && issues.value.map((i) => i.message.key)).toContain(
			'tm.competing_transitions'
		);
		expect(parseTmDocumentText(serializeTmDocument(one)).ok).toBe(true);
	});

	it('labels two tapes in full and three or more by their reads', () => {
		const two = copyMachine();
		const row = two.transitions.find((t) => t.from === 1 && t.actions[0]!.read === 'a')!;
		expect(tmTransitionLabel(row)).toBe('a,❑ / a,a / R,R');
		const three = apply(two, { type: 'setTapes', tapes: 3 });
		expect(tmTransitionLabel(three.transitions[0]!)).toBe('❑,❑,❑ / …');
		expect(tmEdgeText(three, 0, 1)).toBe('❑,❑,❑ / ❑,❑,❑ / R,S,S');
		// The drawing shows the `text` of an edge with one line, so that is the short label too.
		const single = tmDiagram(three, String).edges.find((e) => e.from === 0 && e.to === 1)!;
		expect(single.text).toBe('❑,❑,❑ / …');
		expect(tmTransitionLabel(aToBSample().transitions[0]!)).toBe('❑/❑/R');
	});
});

describe('the run of a machine with several tapes', () => {
	it('replays every tape and writes each one in the configurations', async () => {
		const runner = createTmRunner({
			simulate: async (doc, input) => engine.simulateTm(toEngineTm(doc), input)
		});
		await runner.start(copyMachine(), 'ab');
		const start = runner.view()!;
		expect(start.tapes.map((tape) => tape.head)).toEqual([-1, 0]);
		runner.goTo(start.total - 1);
		const end = runner.view()!;
		expect(end.tapes.map((tape) => tape.head)).toEqual([2, 2]);
		const second = end.tapes[1]!.cells.filter((cell) => cell.symbol !== null);
		expect(second.map((cell) => [cell.index, cell.symbol])).toEqual([
			[0, 'a'],
			[1, 'b']
		]);
		const last = end.rows.at(-1)!;
		expect(last.parts.map((part) => [part.left.join(''), part.headGlyph])).toEqual([
			['ab', '❑'],
			['ab', '❑']
		]);
		expect(last.label).toBe('❑,❑ / ❑,❑ / S,S');
		expect(runner.announcement()!.params.head).toBe('2, 2');
		runner.dispose();
	});
});

describe('the label form with several tapes', () => {
	it('gives back the same transitions, and adds a new symbol of any tape', () => {
		const doc = copyMachine();
		const rows = tmRowsOf(doc, 1, 1);
		expect(rows.map((row) => row.tapes.length)).toEqual([2, 2]);
		expect(tmRowCommands(doc, 1, 1, rows)).toEqual([]);
		rows[0]!.tapes[1]!.write = 'X';
		const commands = tmRowCommands(doc, 1, 1, rows);
		if ('key' in commands) throw new Error(commands.key);
		const next = apply(doc, { type: 'batch', commands });
		expect(next.tapeAlphabet).toContain('X');
		expect(next.transitions).toHaveLength(doc.transitions.length);
	});
});
