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

export interface TmRow {
	read: string;
	write: string;
	move: TmMove;
}

export const tmMenuLabels: Partial<Record<MenuAction, MessageKey>> = {
	edit: 'tm_editor.menu_edit',
	accepting: 'tm_editor.menu_halting'
};

/** Transitions of edge `(from, to)` formatted as editable form rows. */
export function tmRowsOf(doc: TmDocument, from: number, to: number): TmRow[] {
	return doc.transitions
		.filter((t) => t.from === from && t.to === to)
		.map((t) => {
			const a = t.actions[0]!;
			return {
				read: a.read ?? TM_BLANK,
				write: a.write ?? TM_BLANK,
				move: a.move
			};
		});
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

function sameAction(a: TmActionEntry, b: TmActionEntry): boolean {
	return a.read === b.read && a.write === b.write && a.move === b.move;
}

/**
 * Parses form rows into unique 1-tape transition actions.
 * Returns `Refusal` if any field is invalid.
 */
export function parseTmRows(rows: readonly TmRow[]): TmActionEntry[] | Refusal {
	const parsed: TmActionEntry[] = [];
	for (const row of rows) {
		const r = parseSymbolField(row.read);
		if (!r.ok) return r.refusal;
		const w = parseSymbolField(row.write);
		if (!w.ok) return w.refusal;
		const entry: TmActionEntry = { read: r.symbol, write: w.symbol, move: row.move };
		if (!parsed.some((p) => sameAction(p, entry))) {
			parsed.push(entry);
		}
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
	for (const a of parsed) {
		for (const sym of [a.read, a.write]) {
			if (sym !== null && !doc.tapeAlphabet.includes(sym) && !newSymbols.includes(sym)) {
				newSymbols.push(sym);
			}
		}
	}

	const commands: TmCommand[] = [];
	for (const symbol of newSymbols) {
		commands.push({ type: 'addInputSymbol', symbol });
	}

	const current = doc.transitions.filter((t) => t.from === from && t.to === to);

	for (const wanted of parsed) {
		const exists = current.some((c) => c.actions.length === 1 && sameAction(c.actions[0]!, wanted));
		if (!exists) {
			commands.push({ type: 'addTransition', from, to, actions: [wanted] });
		}
	}

	for (const c of current) {
		const stillWanted = c.actions.length === 1 && parsed.some((p) => sameAction(p, c.actions[0]!));
		if (!stillWanted) {
			commands.push({ type: 'removeTransition', from, to, actions: c.actions });
		}
	}

	return commands;
}
