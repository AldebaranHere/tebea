// The pure part of the editable Turing table: what an edit of a row or of the draft row becomes,
// and the counts that a toast shows. No DOM, no editor. Mirrors `pda-table-edit.ts`; every symbol
// of a row comes from a list of Γ, so there is no text to parse here.
import type { TmCommand } from './tm-commands.ts';
import type { TmDocument } from './tm-document.ts';
import type { TmTapeFields } from './tm-label.ts';

/** The controls of a row as the student left them; an empty `read` or `write` is the blank. */
export interface TmRowFields {
	from: number | null;
	to: number | null;
	tapes: TmTapeFields[];
}

/** The fields of row `index`, or undefined when there is no such row. */
export function rowFields(doc: TmDocument, index: number): TmRowFields | undefined {
	const row = doc.transitions[index];
	if (!row) return undefined;
	return {
		from: row.from,
		to: row.to,
		tapes: row.actions.map((a) => ({ read: a.read ?? '', write: a.write ?? '', move: a.move }))
	};
}

const actionOf = (fields: TmTapeFields) => ({
	read: fields.read === '' ? null : fields.read,
	write: fields.write === '' ? null : fields.write,
	move: fields.move
});

/** The command that sends the draft row: null while its Dari or its Ke is not chosen. */
export function draftCommand(doc: TmDocument, fields: TmRowFields): TmCommand | null {
	if (fields.from === null || fields.to === null) return null;
	return {
		type: 'addTransition',
		from: fields.from,
		to: fields.to,
		actions: fields.tapes.map(actionOf)
	};
}

/**
 * The command of an edited row, or null when the edit changes nothing. It is ONE batch, so a row
 * that would be the same as another one is refused by the document and nothing is removed.
 */
export function editRowCommand(
	doc: TmDocument,
	index: number,
	fields: TmRowFields
): TmCommand | null {
	const old = doc.transitions[index];
	const before = rowFields(doc, index);
	const added = draftCommand(doc, fields);
	if (!old || !before || !added) return null;
	if (JSON.stringify(before) === JSON.stringify(fields)) return null;
	return {
		type: 'batch',
		commands: [
			{ type: 'removeTransition', from: old.from, to: old.to, actions: old.actions },
			added
		]
	};
}

/** How many transitions read or write a symbol: what removing it from Γ takes with it. */
export function symbolUseCount(doc: TmDocument, symbol: string): number {
	return doc.transitions.filter((t) =>
		t.actions.some((a) => a.read === symbol || a.write === symbol)
	).length;
}

/** How many transitions a state is in, from or to: what `removeState` takes with it. */
export function stateUseCount(doc: TmDocument, id: number): number {
	return doc.transitions.filter((t) => t.from === id || t.to === id).length;
}
