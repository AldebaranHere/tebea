import { describe, expect, it } from 'vitest';
import { applyTmCommand } from './tm-commands.ts';
import type { TmCommand } from './tm-commands.ts';
import { tmDefinitionOf } from './tm-definition.ts';
import { createTmDocument } from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';
import { draftCommand, editRowCommand, rowFields, symbolUseCount } from './tm-table.ts';

function apply(doc: TmDocument, command: TmCommand): TmDocument {
	const result = applyTmCommand(doc, command);
	if (!result.ok) throw new Error(result.error.key);
	return result.doc;
}

const base = apply(createTmDocument(), {
	type: 'batch',
	commands: [
		{ type: 'addInputSymbol', symbol: 'a' },
		{ type: 'addTapeSymbol', symbol: 'X' },
		{ type: 'addState', x: 0, y: 0 },
		{ type: 'addState', x: 100, y: 0, name: 'h' },
		{ type: 'setStart', id: 0 },
		{ type: 'setRejecting', id: 1, rejecting: true },
		{ type: 'addTransition', from: 0, to: 1, actions: [{ read: null, write: null, move: 'R' }] }
	]
});

const tape = (read: string, write: string, move: 'L' | 'R' | 'S') => ({ read, write, move });
const fields = { from: 0, to: 1, tapes: [tape('', '', 'R')] };

describe('the rows of the Turing table', () => {
	it('changes nothing when the fields are the row itself', () => {
		expect(editRowCommand(base, 0, fields)).toBeNull();
	});

	it('replaces a row in one command', () => {
		const command = editRowCommand(base, 0, { ...fields, tapes: [tape('a', 'X', 'L')] });
		const next = apply(base, command!);
		expect(next.transitions).toEqual([
			{ from: 0, to: 1, actions: [{ read: 'a', write: 'X', move: 'L' }] }
		]);
	});

	it('refuses a row that would merge with another one', () => {
		const two = apply(base, draftCommand(base, { ...fields, tapes: [tape('a', '', 'R')] })!);
		const result = applyTmCommand(two, editRowCommand(two, 1, fields)!);
		expect(result.ok).toBe(false);
		expect(two.transitions).toHaveLength(2);
	});

	it('waits for Dari and Ke before it sends the draft row', () => {
		expect(draftCommand(base, { ...fields, from: null })).toBeNull();
		expect(draftCommand(base, { ...fields, to: null })).toBeNull();
	});

	it('counts the transitions that use a symbol', () => {
		const next = apply(base, draftCommand(base, { ...fields, tapes: [tape('a', 'a', 'R')] })!);
		expect(symbolUseCount(next, 'a')).toBe(1);
		expect(symbolUseCount(next, 'X')).toBe(0);
	});

	it('removes a symbol from the input alphabet only', () => {
		const next = apply(base, { type: 'removeInputSymbol', symbol: 'a' });
		expect(next.inputAlphabet).toEqual([]);
		expect(next.tapeAlphabet).toEqual(['a', 'X']);
	});
});

describe('the formal definition of a Turing machine', () => {
	it('writes the sets and the tuples with the blank', () => {
		const def = tmDefinitionOf(base);
		expect(def.heading).toBe('M = (K, Σ, Γ, δ, s, H)');
		expect(def.sets).toEqual([
			['K', '{q0, h}'],
			['Σ', '{a}'],
			['Γ', '{❑, a, X}'],
			['s', 'q0'],
			['H', '{h}']
		]);
		expect(def.rejecting).toBe('{h}');
		expect(def.transitions).toEqual(['((q0, ❑), (h, ❑, R))']);
	});
});

describe('the table and the definition with several tapes', () => {
	const two = apply(base, { type: 'setTapes', tapes: 2 });

	it('edits the action of one tape and keeps the others', () => {
		const row = rowFields(two, 0)!;
		expect(row.tapes).toEqual([tape('', '', 'R'), tape('', '', 'S')]);
		const next = apply(
			two,
			editRowCommand(two, 0, { ...row, tapes: [row.tapes[0]!, tape('X', 'a', 'L')] })!
		);
		expect(next.transitions[0]!.actions[1]).toEqual({ read: 'X', write: 'a', move: 'L' });
		expect(next.transitions[0]!.actions[0]).toEqual({ read: null, write: null, move: 'R' });
		expect(symbolUseCount(next, 'X')).toBe(1);
	});

	it('writes the tuples with every tape', () => {
		expect(tmDefinitionOf(two).transitions).toEqual(['((q0, (❑, ❑)), (h, (❑, ❑), (R, S)))']);
	});
});
