// The Turing machine editor kind and factory wrapping `createEditorCore`.
import { tmEdgeText } from '../diagram/tm-diagram.ts';
import { createTmHistory } from '../tm-history.ts';
import type { TmCommand } from '../tm-commands.ts';
import { tmDocumentsEqual } from '../tm-document.ts';
import type { TmDocument } from '../tm-document.ts';
import type { EditorKind } from './document-view.ts';
import { createEditorCore } from './editor.ts';
import type { EditorCore, EditorState } from './editor.ts';

export type TmEditorCore = EditorCore<TmDocument, TmCommand>;
export type TmEditorState = EditorState<TmDocument>;

export const tmKind: EditorKind<TmDocument, TmCommand> = {
	createHistory: createTmHistory,
	equal: tmDocumentsEqual,
	edgeText: (doc, from, to) => tmEdgeText(doc, from, to),
	removeEdge: (doc, from, to) =>
		doc.transitions
			.filter((t) => t.from === from && t.to === to)
			.map((t) => ({
				type: 'removeTransition',
				from,
				to,
				actions: t.actions
			})),
	acceptingKeys: {
		on: 'tm_editor.halting_on',
		off: 'tm_editor.halting_off',
		changed: 'tm_editor.halting_changed'
	}
};

export function createTmEditor(initial: TmDocument): TmEditorCore {
	const { setLabelingAsk: _, ...core } = createEditorCore(initial, tmKind);
	void _;
	return core;
}
