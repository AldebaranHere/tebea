// Logic for the Turing machine edge label form (popover on laptop, sheet on phone).
// Mirrors `pda-label.ts`: turns form rows into `TmCommand[]` for `commitEdge`.
import type { MessageKey } from '#lib/i18n/id.ts';
import { hasMessage } from '#lib/i18n/translate.ts';
import { checkNewSymbol } from './document.ts';
import type { Refusal } from './interaction/editor.ts';
import type { MenuAction } from './interaction/menu.ts';
import type { TmCommand } from './tm-commands.ts';
import { TM_BLANK } from './tm-document.ts';
import type { TmActionEntry, TmDocument, TmMove } from './tm-document.ts';

export interface TmTapeFields {
	read: string;
	write: string;
	move: TmMove;
}

/** One transition in the form: what it does on each tape. */
export interface TmRow {
	tapes: TmTapeFields[];
}

/** A new row: tape 1 moves right, the others stay, every field is the blank. */
export const emptyTmRow = (tapes: number): TmRow => ({
	tapes: Array.from({ length: tapes }, (_, i) => ({
		read: '',
		write: '',
		move: i === 0 ? 'R' : 'S'
	}))
});

export const tmMenuLabels: Partial<Record<MenuAction, MessageKey>> = {
	edit: 'tm_editor.menu_edit',
	accepting: 'tm_editor.menu_halting'
};

/** Transitions of edge `(from, to)` formatted as editable form rows. */
export function tmRowsOf(doc: TmDocument, from: number, to: number): TmRow[] {
	return doc.transitions
		.filter((t) => t.from === from && t.to === to)
		.map((t) => ({
			tapes: t.actions.map((a) => ({
				read: a.read ?? TM_BLANK,
				write: a.write ?? TM_BLANK,
				move: a.move
			}))
		}));
}

type SymbolResult = { ok: true; symbol: string | null } | { ok: false; refusal: Refusal };

/** Narrows a checked message key to `MessageKey`, falling back to `editor.refused`. */
function toMessageKey(key: string): MessageKey {
	return hasMessage(key) ? (key as MessageKey) : 'editor.refused';
}

function parseSymbolField(text: string): SymbolResult {
	const trimmed = text.trim();
	if (trimmed === '' || trimmed === TM_BLANK) {
		return { ok: true, symbol: null };
	}
	if (/\s/.test(trimmed)) {
		return { ok: false, refusal: { key: 'tm_editor.one_symbol', params: {} } };
	}
	const check = checkNewSymbol(trimmed);
	if (!check.ok) {
		return {
			ok: false,
			refusal: {
				key: toMessageKey(check.error.key),
				params: check.error.params
			}
		};
	}
	return { ok: true, symbol: trimmed };
}

const sameActions = (a: readonly TmActionEntry[], b: readonly TmActionEntry[]): boolean =>
	a.length === b.length &&
	a.every((x, i) => x.read === b[i]!.read && x.write === b[i]!.write && x.move === b[i]!.move);

/**
 * Parses form rows into the unique transitions they stand for, one action for each tape.
 * Returns `Refusal` if any field is invalid.
 */
export function parseTmRows(rows: readonly TmRow[]): TmActionEntry[][] | Refusal {
	const parsed: TmActionEntry[][] = [];
	for (const row of rows) {
		const actions: TmActionEntry[] = [];
		for (const tape of row.tapes) {
			const r = parseSymbolField(tape.read);
			if (!r.ok) return r.refusal;
			const w = parseSymbolField(tape.write);
			if (!w.ok) return w.refusal;
			actions.push({ read: r.symbol, write: w.symbol, move: tape.move });
		}
		if (!parsed.some((p) => sameActions(p, actions))) parsed.push(actions);
	}
	return parsed;
}

/**
 * Computes the commands needed so edge `(from, to)` has exactly the transitions of `rows`.
 * Any symbol not yet in `doc.tapeAlphabet` is added via `addInputSymbol` (joining both Σ and Γ
 * so canvas-built machines can be simulated immediately; symbols already in Γ are untouched).
 */
export function tmRowCommands(
	doc: TmDocument,
	from: number,
	to: number,
	rows: readonly TmRow[]
): TmCommand[] | Refusal {
	const parsed = parseTmRows(rows);
	if ('key' in parsed) return parsed;

	const newSymbols: string[] = [];
	for (const a of parsed.flat()) {
		for (const sym of [a.read, a.write]) {
			if (sym !== null && !doc.tapeAlphabet.includes(sym) && !newSymbols.includes(sym)) {
				newSymbols.push(sym);
			}
		}
	}

	const commands: TmCommand[] = newSymbols.map((symbol) => ({ type: 'addInputSymbol', symbol }));
	const current = doc.transitions.filter((t) => t.from === from && t.to === to);

	for (const actions of parsed) {
		if (!current.some((c) => sameActions(c.actions, actions))) {
			commands.push({ type: 'addTransition', from, to, actions });
		}
	}
	for (const c of current) {
		if (!parsed.some((p) => sameActions(p, c.actions))) {
			commands.push({ type: 'removeTransition', from, to, actions: c.actions });
		}
	}

	return commands;
}
