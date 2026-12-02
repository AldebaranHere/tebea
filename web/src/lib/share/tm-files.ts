// The files of a Turing machine: telling a Turing file from the files of the other kinds, reading it,
// and writing the two kinds of file the editor gives back (mirrors `pda-files.ts`). The file is
// untrusted: its size is checked before it is read, and a `.jff` result passes through the document
// rules too. Nothing here throws, and there is no DOM.
import { jffLayout, message } from '../editor/document.ts';
import type { Result } from '../editor/document.ts';
import {
	fromEngineTm,
	parseTmDocumentText,
	serializeTmDocument,
	toEngineTm
} from '../editor/tm-document.ts';
import type { TmDocument } from '../editor/tm-document.ts';
import type { EngineResult, JffState, Message, Tm, TmJff, TmJffExport } from '../engine/types.ts';
import { FILE_BYTE_LIMIT, fileKind, titleOfFileName } from './open-file.ts';
import type { ImportFile } from './open-file.ts';

/** `turingbb` (building blocks) is ours to refuse, so that the student gets the reason. */
const TM_JFF = /<type>\s*turing(bb)?\s*<\/type>/u;
/** A sniff of a JSON file, not a parse: the parser checks the rest. */
const TM_JSON = /"kind"\s*:\s*"tm"/u;

export interface ImportTmEngine {
	importTmJff(xml: string): Promise<EngineResult<TmJff>>;
}

export interface TmJffEngine {
	exportTmJff(tm: Tm, layout: JffState[]): Promise<EngineResult<TmJffExport>>;
}

export interface OpenedTmFile {
	doc: TmDocument;
	/** What was changed on the way in. */
	notes: readonly Message[];
}

const fail = (key: string, params: Record<string, string | number> = {}): Result<never> => ({
	ok: false,
	error: message(key, params)
});

/** Is this a Turing machine file? A file over the limit or one that cannot be read is not. */
export async function isTmFile(file: ImportFile): Promise<boolean> {
	if (!(file.size <= FILE_BYTE_LIMIT)) return false;
	let text: string;
	try {
		text = await file.text();
	} catch {
		return false;
	}
	const kind = fileKind(file.name, text);
	if (kind === null) return false;
	return (kind === 'jff' ? TM_JFF : TM_JSON).test(text);
}

/** The Turing document of a file, or why it was refused. It never throws. */
export async function openTmFile(
	file: ImportFile,
	engine: ImportTmEngine
): Promise<Result<OpenedTmFile>> {
	if (!(file.size <= FILE_BYTE_LIMIT)) return fail('import.too_big', { limit: FILE_BYTE_LIMIT });
	try {
		const text = await file.text();
		const kind = fileKind(file.name, text);
		if (kind === null) return fail('import.unknown_type');
		if (kind === 'json') {
			const parsed = parseTmDocumentText(text);
			return parsed.ok ? { ok: true, value: { doc: parsed.value, notes: [] } } : parsed;
		}
		const answer = await engine.importTmJff(text);
		if (!answer.ok) return answer;
		const { machine, states, notes } = answer.value;
		const titled = { ...fromEngineTm(machine, states), title: titleOfFileName(file.name) };
		const checked = parseTmDocumentText(serializeTmDocument(titled));
		return checked.ok ? { ok: true, value: { doc: checked.value, notes } } : checked;
	} catch {
		return fail('import.unreadable');
	}
}

/** The `.jff` of a document with the notes of what JFLAP cannot keep, or why there is none. */
export async function tmJffFile(
	engine: TmJffEngine,
	doc: TmDocument
): Promise<Result<TmJffExport>> {
	const answer = await engine.exportTmJff(toEngineTm(doc), jffLayout(doc));
	return answer.ok ? { ok: true, value: answer.value } : { ok: false, error: answer.error };
}

/** The document file, written so that a person can read it. `parseTmDocumentText` reads it back. */
export function tmJsonFile(doc: TmDocument): string {
	return JSON.stringify(JSON.parse(serializeTmDocument(doc)), null, 2) + '\n';
}
