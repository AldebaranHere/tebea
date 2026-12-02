// Undo and redo for a TM document. Mirrors `pda-history.ts` so the first load never imports
// `tm-document.ts` or `tm-commands.ts`.
import type { GenericHistory } from './history.ts';
import { createGenericHistory } from './history.ts';
import { applyTmCommand } from './tm-commands.ts';
import type { TmCommand } from './tm-commands.ts';
import { tmDocumentsEqual } from './tm-document.ts';
import type { TmDocument } from './tm-document.ts';

export type TmHistory = GenericHistory<TmDocument, TmCommand>;

export function createTmHistory(initial: TmDocument, options: { limit?: number } = {}): TmHistory {
	return createGenericHistory<TmDocument, TmCommand>(initial, {
		apply: applyTmCommand,
		equal: tmDocumentsEqual,
		limit: options.limit
	});
}
