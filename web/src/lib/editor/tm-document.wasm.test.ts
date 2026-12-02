import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import '#lib/i18n/tm-messages.ts';
import init, * as wasm from '../engine/tm-wasm/engine_tm_wasm.js';
import { createSyncTmEngine } from '../engine/tm-handlers.ts';
import type { TmEngineApi } from '../engine/tm-protocol.ts';
import { createDocument } from './document.ts';
import { createPdaDocument } from './pda-document.ts';
import { createEditor } from './interaction/editor.ts';
import { createPdaEditor } from './interaction/pda-editor.ts';
import { createTmEditor } from './interaction/tm-editor.ts';
import { tmDiagram, tmEdgeText, tmTakenLines, tmTransitionLabel } from './diagram/tm-diagram.ts';
import { tmCheckItems } from './tm-checks.ts';
import { applyTmCommand } from './tm-commands.ts';
import type { TmCommand } from './tm-commands.ts';
import {
	TM_BLANK,
	createTmDocument,
	fromEngineTm,
	parseTmDocumentText,
	serializeTmDocument,
	tmDocumentsEqual,
	toEngineTm
} from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';
import { createTmHistory } from './tm-history.ts';
import { tmRowCommands, tmRowsOf } from './tm-label.ts';
import { createTmRunner, isHeadUnconventional, tmRefusalText } from './tm-run.ts';

let tmEngine: TmEngineApi;

beforeAll(async () => {
	const bytes = readFileSync(new URL('../engine/tm-wasm/engine_tm_wasm_bg.wasm', import.meta.url));
	await init({ module_or_path: bytes });
	tmEngine = createSyncTmEngine(wasm);
});

function buildMachineA(): TmDocument {
	const cmds: TmCommand[] = [
		{ type: 'setTitle', title: 'Ubah a menjadi b' },
		{ type: 'addState', x: 100, y: 100, name: 's0' },
		{ type: 'addState', x: 240, y: 100, name: 'q1' },
		{ type: 'addState', x: 380, y: 100, name: 'q2' },
		{ type: 'addState', x: 520, y: 100, name: 'h' },
		{ type: 'setStart', id: 0 },
		{ type: 'setAccepting', id: 3, accepting: true },
		{ type: 'addInputSymbol', symbol: 'a' },
		{ type: 'addInputSymbol', symbol: 'b' },
		{ type: 'addTransition', from: 0, to: 1, actions: [{ read: null, write: null, move: 'R' }] },
		{ type: 'addTransition', from: 1, to: 1, actions: [{ read: 'a', write: 'b', move: 'R' }] },
		{ type: 'addTransition', from: 1, to: 1, actions: [{ read: 'b', write: 'b', move: 'R' }] },
		{ type: 'addTransition', from: 1, to: 2, actions: [{ read: null, write: null, move: 'L' }] },
		{ type: 'addTransition', from: 2, to: 2, actions: [{ read: 'b', write: 'b', move: 'L' }] },
		{ type: 'addTransition', from: 2, to: 3, actions: [{ read: null, write: null, move: 'S' }] }
	];
	const res = applyTmCommand(createTmDocument(), { type: 'batch', commands: cmds });
	expect(res.ok).toBe(true);
	return res.ok ? res.doc : createTmDocument();
}

describe('TmDocument, commands, history, and real TM WASM integration', () => {
	it('builds Machine A, round-trips JSON/engine, validates, and simulates ab and empty', () => {
		const doc = buildMachineA();
		expect(doc.headStart).toBe('blankBefore');
		expect(doc.tapes).toBe(1);

		const text = serializeTmDocument(doc);
		const parsed = parseTmDocumentText(text);
		expect(parsed.ok).toBe(true);
		expect(parsed.ok && tmDocumentsEqual(parsed.value, doc)).toBe(true);

		const engineTm = toEngineTm(doc);
		const loaded = tmEngine.loadTm(JSON.stringify(engineTm));
		expect(loaded.ok).toBe(true);
		expect(loaded.ok && fromEngineTm(loaded.value).transitions).toEqual(doc.transitions);

		const valid = tmEngine.validateTm(engineTm);
		expect(valid).toEqual({ ok: true, value: [] });

		const ab = tmEngine.simulateTm(engineTm, 'ab');
		expect(ab.ok).toBe(true);
		expect(ab).toMatchObject({
			ok: true,
			value: { outcome: 'accepted', output: ['b', 'b'], clean: true, tapes: [{ head: -1 }] }
		});
		expect(ab.ok && ab.value.trace).toHaveLength(7);
		expect(ab.ok && isHeadUnconventional(doc, ab.value)).toBe(false);

		const empty = tmEngine.simulateTm(engineTm, '');
		expect(empty).toMatchObject({
			ok: true,
			value: { outcome: 'accepted', output: [], clean: true }
		});
		expect(empty.ok && empty.value.trace).toHaveLength(3);
	});

	it('enforces halting/rejecting, symbol coupling, reserved blank, and atomic batch refusals', () => {
		let doc = createTmDocument();
		doc = (
			applyTmCommand(doc, { type: 'addState', x: 0, y: 0, name: 'q0' }) as {
				ok: true;
				doc: TmDocument;
			}
		).doc;

		// setRejecting(true) automatically adds to halting (accepting)
		const rejOn = applyTmCommand(doc, { type: 'setRejecting', id: 0, rejecting: true });
		expect(rejOn.ok).toBe(true);
		doc = (rejOn as { ok: true; doc: TmDocument }).doc;
		expect(doc.accepting).toEqual([0]);
		expect(doc.rejecting).toEqual([0]);

		// setAccepting(false) removes from both accepting and rejecting
		const haltOff = applyTmCommand(doc, { type: 'setAccepting', id: 0, accepting: false });
		expect(haltOff.ok).toBe(true);
		doc = (haltOff as { ok: true; doc: TmDocument }).doc;
		expect(doc.accepting).toEqual([]);
		expect(doc.rejecting).toEqual([]);

		// Reserved blank glyph refused
		expect(applyTmCommand(doc, { type: 'addInputSymbol', symbol: TM_BLANK })).toMatchObject({
			ok: false,
			error: { key: 'tm.reserved_symbol' }
		});
		expect(applyTmCommand(doc, { type: 'addTapeSymbol', symbol: TM_BLANK })).toMatchObject({
			ok: false,
			error: { key: 'tm.reserved_symbol' }
		});

		// addInputSymbol adds to both inputAlphabet and tapeAlphabet; removeTapeSymbol cascades
		doc = (
			applyTmCommand(doc, { type: 'addInputSymbol', symbol: 'a' }) as { ok: true; doc: TmDocument }
		).doc;
		doc = (
			applyTmCommand(doc, {
				type: 'addTransition',
				from: 0,
				to: 0,
				actions: [{ read: 'a', write: null, move: 'R' }]
			}) as { ok: true; doc: TmDocument }
		).doc;
		expect(doc.inputAlphabet).toEqual(['a']);
		expect(doc.tapeAlphabet).toEqual(['a']);
		expect(doc.transitions).toHaveLength(1);

		const removedTape = applyTmCommand(doc, { type: 'removeTapeSymbol', symbol: 'a' });
		expect(removedTape.ok).toBe(true);
		const afterRemove = (removedTape as { ok: true; doc: TmDocument }).doc;
		expect(afterRemove.inputAlphabet).toEqual([]);
		expect(afterRemove.tapeAlphabet).toEqual([]);
		expect(afterRemove.transitions).toEqual([]);

		// Atomic batch refusal changes nothing
		const badBatch = applyTmCommand(doc, {
			type: 'batch',
			commands: [
				{ type: 'setHeadStart', headStart: 'firstSymbol' },
				{ type: 'addTapeSymbol', symbol: TM_BLANK }
			]
		});
		expect(badBatch.ok).toBe(false);
		expect(doc.headStart).toBe('blankBefore');
	});

	it('undoes and redoes every TM edit via createTmHistory', () => {
		const history = createTmHistory(createTmDocument());
		history.execute({ type: 'addState', x: 10, y: 20, name: 's0' });
		history.execute({ type: 'setRejecting', id: 0, rejecting: true });
		history.execute({ type: 'setHeadStart', headStart: 'firstSymbol' });
		expect(history.doc.headStart).toBe('firstSymbol');
		expect(history.doc.rejecting).toEqual([0]);

		history.undo();
		expect(history.doc.headStart).toBe('blankBefore');
		history.undo();
		expect(history.doc.rejecting).toEqual([]);
		expect(history.doc.accepting).toEqual([]);
		history.redo();
		expect(history.doc.rejecting).toEqual([0]);
		expect(history.doc.accepting).toEqual([0]);
	});

	it('uses custom halting announcement keys on TmEditor while keeping defaults on FSM and PDA editors', () => {
		const fsm = createEditor(createDocument());
		fsm.addStateAt({ x: 0, y: 0 });
		fsm.addStateAt({ x: 100, y: 0 });
		fsm.selectOnly(0);
		fsm.toggleAccepting();
		expect(fsm.getState().announcement?.key).toBe('editor.accepting_on');
		fsm.toggleAccepting();
		expect(fsm.getState().announcement?.key).toBe('editor.accepting_off');
		fsm.selectAll();
		fsm.toggleAccepting();
		expect(fsm.getState().announcement?.key).toBe('editor.accepting_changed');

		const pda = createPdaEditor(createPdaDocument());
		pda.addStateAt({ x: 0, y: 0 });
		pda.addStateAt({ x: 100, y: 0 });
		pda.selectOnly(0);
		pda.toggleAccepting();
		expect(pda.getState().announcement?.key).toBe('editor.accepting_on');
		pda.toggleAccepting();
		expect(pda.getState().announcement?.key).toBe('editor.accepting_off');
		pda.selectAll();
		pda.toggleAccepting();
		expect(pda.getState().announcement?.key).toBe('editor.accepting_changed');

		const tm = createTmEditor(createTmDocument());
		tm.addStateAt({ x: 0, y: 0 });
		tm.addStateAt({ x: 100, y: 0 });
		tm.selectOnly(0);
		tm.toggleAccepting();
		expect(tm.getState().announcement?.key).toBe('tm_editor.halting_on');
		tm.toggleAccepting();
		expect(tm.getState().announcement?.key).toBe('tm_editor.halting_off');
		tm.selectAll();
		tm.toggleAccepting();
		expect(tm.getState().announcement?.key).toBe('tm_editor.halting_changed');

		// Lazy refusal key recognized via hasMessage in editor.ts
		const ref = tm.apply({ type: 'addTapeSymbol', symbol: TM_BLANK });
		expect(ref).toEqual({ key: 'tm.reserved_symbol', params: { symbol: TM_BLANK } });
	});

	it('formats diagram labels, overflow, taken lines, label rows, checks, and runner replay', async () => {
		const doc = buildMachineA();
		expect(tmTransitionLabel(doc.transitions[0]!)).toBe('❑/❑/R');
		expect(tmEdgeText(doc, 1, 1)).toBe('a/b/R; b/b/R');

		const diag = tmDiagram(doc, (n) => `+ ${n} lagi`);
		expect(diag.edges.find((e) => e.from === 1 && e.to === 1)?.lines).toEqual(['a/b/R', 'b/b/R']);
		expect(tmTakenLines(doc, [2]).get('1>1')).toEqual(new Set([0]));

		// Label form round-trip and symbol addition
		const rows = tmRowsOf(doc, 1, 1);
		expect(rows).toEqual([
			{ tapes: [{ read: 'a', write: 'b', move: 'R' }] },
			{ tapes: [{ read: 'b', write: 'b', move: 'R' }] }
		]);
		const emptyDoc = (
			applyTmCommand(createTmDocument(), {
				type: 'batch',
				commands: [
					{ type: 'addState', x: 0, y: 0, name: 'q0' },
					{ type: 'addState', x: 120, y: 0, name: 'q1' }
				]
			}) as { ok: true; doc: TmDocument }
		).doc;
		const cmds = tmRowCommands(emptyDoc, 0, 1, [{ tapes: [{ read: 'a', write: 'b', move: 'R' }] }]);
		expect(Array.isArray(cmds)).toBe(true);
		const applied = applyTmCommand(emptyDoc, { type: 'batch', commands: cmds as TmCommand[] });
		expect(applied.ok).toBe(true);
		expect((applied as { ok: true; doc: TmDocument }).doc.inputAlphabet).toEqual(['a', 'b']);

		// Checks map state ids to names
		const noStart = (
			applyTmCommand(doc, { type: 'setStart', id: null }) as { ok: true; doc: TmDocument }
		).doc;
		const issues = tmEngine.validateTm(toEngineTm(noStart));
		expect(issues.ok).toBe(true);
		const items = tmCheckItems(issues.ok ? issues.value : [], noStart);
		expect(items.some((i) => i.key === 'tm.no_start_state')).toBe(true);

		// Runner steps through Machine A on "ab"
		const runner = createTmRunner({
			simulate: async (d, input) => tmEngine.simulateTm(toEngineTm(d), input),
			stepMs: 10
		});
		await runner.start(doc, 'ab');
		expect(runner.status()).toBe('ready');
		expect(runner.view()?.index).toBe(0);
		expect(runner.view()?.head).toBe(-1);
		runner.goTo(7);
		expect(runner.view()?.verdict?.outcome).toBe('accepted');
		expect(runner.view()?.verdict?.output).toEqual(['b', 'b']);
		expect(runner.view()?.verdict?.clean).toBe(true);
		expect(runner.view()?.verdict?.headUnconventional).toBe(false);
		expect(tmRefusalText({ key: 'tm.no_start_state', params: {} }, doc).key).toBe(
			'tm.no_start_state'
		);
		runner.dispose();
	});
});
