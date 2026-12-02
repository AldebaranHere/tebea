// The three first-run Turing examples (TM-M2b), built through `applyTmCommand` with hand-chosen
// state positions and Indonesian titles. Every head starts on the blank before the input.
import { applyTmCommand } from './tm-commands.ts';
import type { TmCommand } from './tm-commands.ts';
import { createTmDocument } from './tm-document.ts';
import type { TmDocument, TmMove } from './tm-document.ts';

interface TmSpec {
	title: string;
	inputAlphabet: string[];
	/** [x, y, name]. Ids are 0, 1, 2, ... in this order; the first state is the start state. */
	states: [number, number, string][];
	halting: string[];
	rejecting?: string[];
	/** [from, to, "read/write/move" …]; `❑` is the blank. */
	transitions: [string, string, ...string[]][];
}

const symbol = (text: string) => (text === '❑' ? null : text);
const moveOf = (text: string): TmMove => (text === 'L' || text === 'S' ? text : 'R');

function tmDocumentFrom(spec: TmSpec): TmDocument {
	const id = (name: string) => spec.states.findIndex((state) => state[2] === name);
	const commands: TmCommand[] = [{ type: 'setTitle', title: spec.title }];
	for (const name of spec.inputAlphabet) commands.push({ type: 'addInputSymbol', symbol: name });
	for (const [x, y, name] of spec.states) commands.push({ type: 'addState', x, y, name });
	commands.push({ type: 'setStart', id: 0 });
	for (const name of spec.halting) {
		commands.push({ type: 'setAccepting', id: id(name), accepting: true });
	}
	for (const name of spec.rejecting ?? []) {
		commands.push({ type: 'setRejecting', id: id(name), rejecting: true });
	}
	for (const [from, to, ...labels] of spec.transitions) {
		for (const label of labels) {
			const [read = '', write = '', move = ''] = label.split('/');
			commands.push({
				type: 'addTransition',
				from: id(from),
				to: id(to),
				actions: [{ read: symbol(read), write: symbol(write), move: moveOf(move) }]
			});
		}
	}
	const result = applyTmCommand(createTmDocument(), { type: 'batch', commands });
	if (!result.ok) throw new Error(`tmDocumentFrom: ${result.error.key}`);
	return result.doc;
}

/** A function: every `a` of the input becomes `b`. */
export const aToBSample = (): TmDocument =>
	tmDocumentFrom({
		title: 'Ubah a menjadi b',
		inputAlphabet: ['a', 'b'],
		states: [
			[100, 200, 's0'],
			[260, 200, 'q1'],
			[440, 200, 'q2'],
			[600, 200, 'h']
		],
		halting: ['h'],
		transitions: [
			['s0', 'q1', '❑/❑/R'],
			['q1', 'q1', 'a/b/R', 'b/b/R'],
			['q1', 'q2', '❑/❑/L'],
			['q2', 'q2', 'b/b/L'],
			['q2', 'h', '❑/❑/S']
		]
	});

/** A recognizer: the first symbol of the input is the same as the last one. */
export const sameEndsSample = (): TmDocument =>
	tmDocumentFrom({
		title: 'Awal sama dengan akhir',
		inputAlphabet: ['a', 'b'],
		states: [
			[80, 300, 's0'],
			[220, 300, 'q'],
			[400, 140, 'A'],
			[620, 140, 'Ax'],
			[400, 460, 'B'],
			[620, 460, 'Bx'],
			[480, 300, 'y'],
			[780, 300, 'n']
		],
		halting: ['y', 'n'],
		rejecting: ['n'],
		transitions: [
			['s0', 'q', '❑/❑/R'],
			['q', 'A', 'a/a/R'],
			['q', 'B', 'b/b/R'],
			['q', 'y', '❑/❑/S'],
			['A', 'A', 'a/a/R'],
			['A', 'Ax', 'b/b/R'],
			['A', 'y', '❑/❑/S'],
			['Ax', 'A', 'a/a/R'],
			['Ax', 'Ax', 'b/b/R'],
			['Ax', 'n', '❑/❑/S'],
			['B', 'B', 'b/b/R'],
			['B', 'Bx', 'a/a/R'],
			['B', 'y', '❑/❑/S'],
			['Bx', 'B', 'b/b/R'],
			['Bx', 'Bx', 'a/a/R'],
			['Bx', 'n', '❑/❑/S']
		]
	});

/** A unary function: n becomes n + 1. */
export const successorSample = (): TmDocument =>
	tmDocumentFrom({
		title: 'Tambah satu',
		inputAlphabet: ['1'],
		states: [
			[100, 200, 's0'],
			[260, 200, 'q'],
			[440, 200, 'r'],
			[600, 200, 'h']
		],
		halting: ['h'],
		transitions: [
			['s0', 'q', '❑/❑/R'],
			['q', 'q', '1/1/R'],
			['q', 'r', '❑/1/L'],
			['r', 'r', '1/1/L'],
			['r', 'h', '❑/❑/S']
		]
	});
