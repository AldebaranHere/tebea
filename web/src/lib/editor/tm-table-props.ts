// What the Turing table view needs from the editor. In its own file so that the editor can name the
// type of the lazily loaded component without importing it (as `pda-table-props.ts`).
import type { MessageKey } from '#lib/i18n/id.ts';
import type { Params } from '#lib/i18n/translate.ts';
import type { Refusal } from './interaction/editor.ts';
import type { TmCommand } from './tm-commands.ts';
import type { TmDocument } from './tm-document.ts';

/** Runs a command as one undo step. Returns why the document refused it, or null. */
export type TmTableApply = (
	command: TmCommand,
	note?: { say?: { key: MessageKey; params?: Params }; toast?: boolean }
) => Refusal | null;

export interface TmTableProps {
	doc: TmDocument;
	/** The rows (indices of `doc.transitions`) that the diagram marked with `+ n lagi`. */
	marked: ReadonlySet<number>;
	onapply: TmTableApply;
}
