<script lang="ts">
	import '#lib/i18n/grammar-to-pda-messages.ts';
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { engine } from '#lib/engine/client.ts';
	import type { CnfTransformationTrace, Grammar, Message } from '#lib/engine/types.ts';
	import { t, getLocale } from '#lib/i18n/index.svelte.ts';
	import type { MessageKey } from '#lib/i18n/id.ts';
	import GrammarMathDisplay from './GrammarMathDisplay.svelte';
	import GrammarCnfStepper from './GrammarCnfStepper.svelte';
	import GrammarCykTester from './GrammarCykTester.svelte';
	import GrammarToPdaTab from './GrammarToPdaTab.svelte';
	import Announcer from '../editor/Announcer.svelte';
	import Toast from '../editor/Toast.svelte';
	import type { Announcement } from '../editor/interaction/editor.ts';
	import { formatEngineError } from '#lib/engine/error-text.ts';
	import type { Params } from '#lib/i18n/translate.ts';
	import WorkstationPhoneTabs, {
		type PhoneTabItem
	} from '#lib/components/WorkstationPhoneTabs.svelte';
	import { GRAMMAR_PRESETS, type PresetGrammar } from './presets.ts';
	import {
		computeCnfTitle,
		grammarToText,
		nextCustomId,
		receiveGrammarRequest,
		type GrammarOpenRequest
	} from './grammar-text.ts';

	let {
		openRequest = null,
		onopenpda
	}: {
		openRequest?: GrammarOpenRequest | null;
		onopenpda?: (id: string) => void;
	} = $props();

	interface MatrixRow {
		id: string;
		lhs: string;
		alternatives: string[];
	}

	interface QuickSymbol {
		label: string;
		insertText: string;
		title: string;
	}

	const QUICK_SYMBOLS: QuickSymbol[] = [
		{ label: 'λ', insertText: 'λ', title: 'String kosong (lambda)' },
		{ label: 'ε', insertText: 'ε', title: 'String kosong (epsilon)' },
		{ label: '→', insertText: ' -> ', title: 'Panah produksi (->)' },
		{ label: '|', insertText: ' | ', title: 'Alternatif (|)' },
		{ label: 'S', insertText: 'S', title: 'Simbol S' },
		{ label: 'A', insertText: 'A', title: 'Simbol A' },
		{ label: 'B', insertText: 'B', title: 'Simbol B' },
		{ label: 'C', insertText: 'C', title: 'Simbol C' },
		{ label: 'a', insertText: 'a', title: 'Terminal a' },
		{ label: 'b', insertText: 'b', title: 'Terminal b' },
		{ label: 'c', insertText: 'c', title: 'Terminal c' }
	];

	interface LegendEntry {
		symbol: string;
		meaningKey: MessageKey;
		example: string;
	}

	const LEGEND_ENTRIES: LegendEntry[] = [
		{ symbol: '-> / →', meaningKey: 'grammar.legend_arrow_desc', example: 'S -> a S b' },
		{ symbol: '|', meaningKey: 'grammar.legend_alt_desc', example: 'A -> a | b | c' },
		{ symbol: 'ε / λ / ^', meaningKey: 'grammar.legend_empty_desc', example: 'A -> λ' },
		{ symbol: 'S, A, B', meaningKey: 'grammar.legend_nt_desc', example: 'S0 -> S, T_a -> a' },
		{ symbol: 'a, b, (, )', meaningKey: 'grammar.legend_t_desc', example: 'S -> ( S )' }
	];

	interface CustomGrammar {
		id: string;
		title: string;
		grammar: string;
	}

	const CUSTOM_STORAGE_KEY = 'tebea.grammar.custom';
	const SELECTED_ID_KEY = 'tebea.grammar.selected_id';
	const LIBRARY_WIDTH_KEY = 'tebea.grammar.col1_width';
	const OUTPUT_WIDTH_KEY = 'tebea.grammar.col3_width';
	const CNF_VERSION_KEY = 'tebea.grammar.cnf_version';

	let customGrammars = $state<CustomGrammar[]>([]);
	let selectedId = $state<string>('CNF_ORDER');
	/** What the last delete removed, for the toast with Urungkan. It goes with the next change. */
	let undoDelete = $state<{ grammar: CustomGrammar; index: number; wasSelected: boolean } | null>(
		null
	);
	let deletedToast = $state<Announcement | null>(null);
	/** What a screen reader hears; the toast is not a live region itself. */
	let liveAnnouncement = $state<Announcement | null>(null);
	let announcementSeq = 0;
	/** The select button of each custom card, so that the focus can follow the list. */
	const selectButtonRefs = new SvelteMap<string, HTMLButtonElement>();
	let newGrammarButton = $state<HTMLButtonElement | null>(null);
	let cnfVersion = $state<'long' | 'short'>('long');
	let pipelineCallId = 0;
	let mounted = $state(false);
	let lastHandledSeq = 0;

	// Matrix State
	let rows = $state<MatrixRow[]>([]);
	let focusedRowIndex = $state<number>(-1);
	let focusedAltIndex = $state<number>(0);
	let focusedField = $state<'lhs' | 'rhs'>('rhs');

	// Map of inputs for programmatically shifting focus between alternative cells
	let cellInputRefs = new SvelteMap<string, HTMLInputElement>();

	// Context Menu State for deleting rows
	let contextMenu = $state<{ visible: boolean; x: number; y: number; rowIndex: number }>({
		visible: false,
		x: 0,
		y: 0,
		rowIndex: -1
	});

	let libraryWidth = $state<number>(280);
	let outputWidth = $state<number>(420);
	let workstationRef = $state<HTMLDivElement | null>(null);

	let activeTab = $state<'cnf' | 'cyk' | 'topda'>('cnf');
	let phoneTab = $state<'pustaka' | 'editor' | 'cnf' | 'cyk' | 'topda'>('editor');
	let isTransforming = $state<boolean>(false);
	let pipelineError = $state<Message | null>(null);
	const errorMessage = $derived(
		pipelineError ? formatEngineError(pipelineError, t, 'grammar.error.generic') : null
	);

	let isPhone = $state(false);

	let parsedGrammar = $state<Grammar | null>(null);
	let cnfTrace = $state<CnfTransformationTrace | null>(null);
	let isLegendOpen = $state<boolean>(false);

	const activePreset = $derived(GRAMMAR_PRESETS.find((p) => p.id === selectedId));
	const activeTitle = $derived(
		(activePreset
			? getLocale() === 'en'
				? activePreset.titleEn
				: activePreset.titleId
			: undefined) ??
			customGrammars.find((c) => c.id === selectedId)?.title ??
			''
	);

	const grammarText = $derived(matrixRowsToGrammarText(rows));

	const GRAMMAR_PHONE_TABS: PhoneTabItem[] = [
		{ id: 'pustaka', labelKey: 'workstation.tab_library' },
		{ id: 'editor', labelKey: 'workstation.tab_editor' },
		{ id: 'cnf', labelKey: 'workstation.tab_cnf' },
		{ id: 'cyk', labelKey: 'workstation.tab_cyk' },
		{ id: 'topda', labelKey: 'workstation.tab_topda' }
	];

	function textToMatrixRows(text: string): MatrixRow[] {
		const lines = text
			.split('\n')
			.map((l) => l.trim())
			.filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));
		if (lines.length === 0) {
			return [{ id: crypto.randomUUID(), lhs: 'S', alternatives: [''] }];
		}
		const res: MatrixRow[] = [];
		for (const line of lines) {
			const arrowIdx = line.search(/->|→|::=/);
			if (arrowIdx !== -1) {
				const lhs = line.slice(0, arrowIdx).trim();
				const match = line.slice(arrowIdx).match(/^(->|→|::=)/);
				const sepLen = match ? match[0].length : 2;
				const rhs = line.slice(arrowIdx + sepLen).trim();
				const alts = rhs
					.split('|')
					.map((a) => a.trim())
					.filter((a) => a.length > 0);
				res.push({
					id: crypto.randomUUID(),
					lhs,
					alternatives: alts.length > 0 ? alts : ['']
				});
			} else {
				res.push({ id: crypto.randomUUID(), lhs: line, alternatives: [''] });
			}
		}
		return res;
	}

	function matrixRowsToGrammarText(matrix: MatrixRow[]): string {
		const outLines: string[] = [];
		for (const row of matrix) {
			const head = row.lhs.trim();
			if (!head) continue;

			// Strictly filter non-empty alternatives
			const validAlts = row.alternatives.map((a) => a.trim()).filter((a) => a.length > 0);
			if (validAlts.length === 0) {
				// Do not produce a rule for an empty / incomplete row!
				continue;
			}
			outLines.push(`${head} -> ${validAlts.join(' | ')}`);
		}
		return outLines.join('\n');
	}

	onMount(() => {
		try {
			let loadedCustom: CustomGrammar[] = [];
			const saved = localStorage.getItem(CUSTOM_STORAGE_KEY);
			if (saved) {
				const parsed = JSON.parse(saved) as CustomGrammar[];
				if (Array.isArray(parsed) && parsed.length > 0) {
					customGrammars = parsed;
					loadedCustom = parsed;
				}
			}
			const savedWidth = localStorage.getItem(LIBRARY_WIDTH_KEY);
			if (savedWidth) {
				const w = Number(savedWidth);
				if (w >= 200 && w <= 700) {
					libraryWidth = w;
				}
			}
			const savedOutWidth = localStorage.getItem(OUTPUT_WIDTH_KEY);
			if (savedOutWidth) {
				const ow = Number(savedOutWidth);
				if (ow >= 280 && ow <= 700) {
					outputWidth = ow;
				}
			}
			const savedCnfVersion = localStorage.getItem(CNF_VERSION_KEY);
			if (savedCnfVersion === 'short') {
				cnfVersion = 'short';
			} else {
				cnfVersion = 'long';
			}
			const savedSelected = localStorage.getItem(SELECTED_ID_KEY);
			let initialText = GRAMMAR_PRESETS[0]?.grammar ?? 'S -> λ';
			if (savedSelected) {
				const foundCustom = loadedCustom.find((c) => c.id === savedSelected);
				const foundPreset = GRAMMAR_PRESETS.find((p) => p.id === savedSelected);
				if (foundCustom) {
					selectedId = foundCustom.id;
					initialText = foundCustom.grammar;
				} else if (foundPreset) {
					selectedId = foundPreset.id;
					initialText = foundPreset.grammar;
				}
			}
			rows = textToMatrixRows(initialText);
		} catch {
			rows = textToMatrixRows(GRAMMAR_PRESETS[0]?.grammar ?? 'S -> λ');
		}
		void runPipeline();
		mounted = true;

		const closeMenu = () => {
			if (contextMenu.visible) {
				contextMenu.visible = false;
			}
		};
		window.addEventListener('click', closeMenu);

		let mql: MediaQueryList | null = null;
		let onMediaChange: ((e: MediaQueryListEvent) => void) | null = null;
		if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
			mql = window.matchMedia('(max-width: 900px)');
			isPhone = mql.matches;
			onMediaChange = (e: MediaQueryListEvent) => {
				isPhone = e.matches;
			};
			mql.addEventListener('change', onMediaChange);
		}

		return () => {
			window.removeEventListener('click', closeMenu);
			if (mql && onMediaChange) {
				mql.removeEventListener('change', onMediaChange);
			}
		};
	});

	$effect(() => {
		if (!mounted || !openRequest || openRequest.seq <= lastHandledSeq) return;
		lastHandledSeq = openRequest.seq;
		const { updated, created } = receiveGrammarRequest(customGrammars, openRequest, (id) =>
			t('grammar.default_custom_title', { id })
		);
		dropUndo();
		saveCustomGrammars(updated);
		selectCustom(created);
	});

	function saveCustomGrammars(updated: CustomGrammar[]) {
		customGrammars = updated;
		try {
			localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
		} catch {
			// ignore storage errors
		}
	}

	/** One message for the toast and for the live region; `seq` makes the same words said again. */
	function announce(key: MessageKey, params: Params = {}): Announcement {
		return { key, params, seq: ++announcementSeq };
	}

	/**
	 * The deletion becomes final: the toast and the undo go, and nothing is said. Every other change
	 * of the list calls this, because a new grammar can take the id that the delete freed.
	 */
	function dropUndo() {
		undoDelete = null;
		deletedToast = null;
	}

	/** The focus follows the list: the next card's select button, or the new-grammar button. */
	function focusSelect(grammarId: string | null) {
		requestAnimationFrame(() => {
			const target = grammarId ? selectButtonRefs.get(grammarId) : newGrammarButton;
			if (!target) return;
			target.focus();
			revealAboveToast(target);
		});
	}

	/** A focused card under the toast is scrolled up, so that the toast does not hide its ring. */
	function revealAboveToast(target: HTMLElement) {
		const toast = workstationRef?.querySelector('.toast');
		if (!toast) return;
		if (target.getBoundingClientRect().bottom > toast.getBoundingClientRect().top) {
			target.scrollIntoView({ block: 'center' });
		}
	}

	function registerSelectRef(node: HTMLButtonElement, id: string) {
		selectButtonRefs.set(id, node);
		return {
			destroy() {
				selectButtonRefs.delete(id);
			}
		};
	}

	function startLibraryResize(event: PointerEvent) {
		event.preventDefault();
		const onPointerMove = (e: PointerEvent) => {
			if (!workstationRef) return;
			const rect = workstationRef.getBoundingClientRect();
			const newWidth = Math.max(200, Math.min(700, e.clientX - rect.left));
			libraryWidth = newWidth;
		};

		const onPointerUp = () => {
			window.removeEventListener('pointermove', onPointerMove);
			window.removeEventListener('pointerup', onPointerUp);
			window.removeEventListener('pointercancel', onPointerUp);
			document.body.style.cursor = '';
			document.body.style.userSelect = '';
			try {
				localStorage.setItem(LIBRARY_WIDTH_KEY, String(libraryWidth));
			} catch {
				// ignore
			}
		};

		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
	}

	function handleSplitterKeydown(event: KeyboardEvent) {
		const STEP = 20;
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			libraryWidth = Math.max(200, libraryWidth - STEP);
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			libraryWidth = Math.min(700, libraryWidth + STEP);
		}
	}

	function startOutputResize(event: PointerEvent) {
		event.preventDefault();
		const onPointerMove = (e: PointerEvent) => {
			if (!workstationRef) return;
			const rect = workstationRef.getBoundingClientRect();
			const newWidth = Math.max(280, Math.min(700, rect.right - e.clientX));
			outputWidth = newWidth;
		};

		const onPointerUp = () => {
			window.removeEventListener('pointermove', onPointerMove);
			window.removeEventListener('pointerup', onPointerUp);
			window.removeEventListener('pointercancel', onPointerUp);
			document.body.style.cursor = '';
			document.body.style.userSelect = '';
			try {
				localStorage.setItem(OUTPUT_WIDTH_KEY, String(outputWidth));
			} catch {
				// ignore
			}
		};

		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
		document.body.style.cursor = 'col-resize';
		document.body.style.userSelect = 'none';
	}

	function handleOutputSplitterKeydown(event: KeyboardEvent) {
		const STEP = 20;
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			outputWidth = Math.min(700, outputWidth + STEP);
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			outputWidth = Math.max(280, outputWidth - STEP);
		}
	}

	function selectPreset(preset: PresetGrammar) {
		selectedId = preset.id;
		rows = textToMatrixRows(preset.grammar);
		focusedRowIndex = -1;
		phoneTab = 'editor';
		try {
			localStorage.setItem(SELECTED_ID_KEY, preset.id);
		} catch {
			// ignore
		}
		void runPipeline();
	}

	function selectCustom(custom: CustomGrammar) {
		selectedId = custom.id;
		rows = textToMatrixRows(custom.grammar);
		focusedRowIndex = -1;
		phoneTab = 'editor';
		try {
			localStorage.setItem(SELECTED_ID_KEY, custom.id);
		} catch {
			// ignore
		}
		void runPipeline();
	}

	function createNewCustomGrammar() {
		dropUndo();
		const id = nextCustomId(customGrammars);
		const newGrammar: CustomGrammar = {
			id,
			title: t('grammar.default_custom_title', { id }),
			grammar: `S -> aSb | λ`
		};
		const updated = [...customGrammars, newGrammar];
		saveCustomGrammars(updated);
		selectCustom(newGrammar);
	}

	function handleOpenCnfAsNewGrammar() {
		if (!cnfTrace) return;
		dropUndo();
		const text = grammarToText(cnfTrace.finalGrammar);
		const id = nextCustomId(customGrammars);
		const title = computeCnfTitle(activeTitle, customGrammars);
		const newGrammar: CustomGrammar = {
			id,
			title,
			grammar: text
		};
		const updated = [...customGrammars, newGrammar];
		saveCustomGrammars(updated);
		selectCustom(newGrammar);
	}

	function deleteCustomGrammar(id: string, event: MouseEvent) {
		event.stopPropagation();
		const index = customGrammars.findIndex((c) => c.id === id);
		const grammar = customGrammars[index];
		if (!grammar) return;
		const wasSelected = selectedId === id;
		const updated = customGrammars.filter((c) => c.id !== id);
		saveCustomGrammars(updated);
		if (wasSelected) {
			const fallback = GRAMMAR_PRESETS[0];
			if (fallback) selectPreset(fallback);
			// The library stays on screen: the toast and the focus that follows live there.
			if (isPhone) phoneTab = 'pustaka';
		}
		const message = announce('grammar.deleted_custom', { title: grammar.title });
		undoDelete = { grammar: { ...grammar }, index, wasSelected };
		deletedToast = message;
		liveAnnouncement = message;
		const next = updated[index] ?? updated[index - 1];
		focusSelect(next?.id ?? null);
	}

	function undoDeleteGrammar() {
		const pending = undoDelete;
		if (!pending) return;
		const at = Math.min(pending.index, customGrammars.length);
		saveCustomGrammars([
			...customGrammars.slice(0, at),
			pending.grammar,
			...customGrammars.slice(at)
		]);
		// The selection comes back only if it is still the fallback that the delete left there.
		const fallback = GRAMMAR_PRESETS[0];
		if (pending.wasSelected && fallback && selectedId === fallback.id) {
			selectCustom(pending.grammar);
		}
		if (isPhone) phoneTab = 'pustaka';
		undoDelete = null;
		deletedToast = null;
		liveAnnouncement = announce('editor.undone');
		focusSelect(pending.grammar.id);
	}

	function addRow() {
		const lastRow = rows[rows.length - 1];
		if (lastRow && lastRow.alternatives.every((a) => a.trim() === '')) {
			focusCell(rows.length - 1, 0);
			return;
		}
		const lastLhs = lastRow?.lhs.trim() || 'S';
		rows = [...rows, { id: crypto.randomUUID(), lhs: lastLhs, alternatives: [''] }];
		focusedRowIndex = rows.length - 1;
		focusedAltIndex = 0;
		focusedField = 'rhs';
		void onMatrixChange();
		focusCell(rows.length - 1, 0);
	}

	function deleteRow(index: number) {
		if (rows.length <= 1) {
			rows = [{ id: crypto.randomUUID(), lhs: 'S', alternatives: [''] }];
		} else {
			rows = rows.filter((_, i) => i !== index);
		}
		contextMenu.visible = false;
		focusedRowIndex = -1;
		void onMatrixChange();
	}

	function handleDeleteRowButton(index: number) {
		const isLast = index >= rows.length - 1;
		deleteRow(index);
		const targetRowIdx = isLast ? Math.max(0, rows.length - 1) : index;
		focusedRowIndex = targetRowIdx;
		focusedAltIndex = 0;
		focusedField = 'rhs';
		focusCell(targetRowIdx, 0);
	}

	function handleContextMenu(event: MouseEvent, index: number) {
		event.preventDefault();
		contextMenu = {
			visible: true,
			x: event.clientX,
			y: event.clientY,
			rowIndex: index
		};
	}

	function registerCellRef(node: HTMLInputElement, key: string) {
		cellInputRefs.set(key, node);
		return {
			destroy() {
				cellInputRefs.delete(key);
			}
		};
	}

	function focusCell(rowIdx: number, altIdx: number) {
		requestAnimationFrame(() => {
			const row = rows[rowIdx];
			if (!row) return;
			const key = `${row.id}-${altIdx}`;
			const el = cellInputRefs.get(key);
			if (el) {
				el.focus();
				el.setSelectionRange(el.value.length, el.value.length);
			}
		});
	}

	function handleAltKeydown(event: KeyboardEvent, rowIdx: number, altIdx: number) {
		const row = rows[rowIdx];
		if (!row) return;

		if (event.key === ' ' || event.key === '|') {
			event.preventDefault();
			// User pressed space or pipe -> add new alternative cell immediately after
			row.alternatives.splice(altIdx + 1, 0, '');
			rows = [...rows];
			focusedRowIndex = rowIdx;
			focusedAltIndex = altIdx + 1;
			void onMatrixChange();
			focusCell(rowIdx, altIdx + 1);
		} else if (event.key === 'Backspace') {
			const target = event.currentTarget as HTMLInputElement;
			if (target.value === '' && row.alternatives.length > 1) {
				event.preventDefault();
				row.alternatives.splice(altIdx, 1);
				rows = [...rows];
				const prevAltIdx = Math.max(0, altIdx - 1);
				focusedRowIndex = rowIdx;
				focusedAltIndex = prevAltIdx;
				void onMatrixChange();
				focusCell(rowIdx, prevAltIdx);
			}
		} else if (event.key === 'Enter') {
			event.preventDefault();
			addRow();
		}
	}

	function handleAltInput(event: Event, rowIdx: number, altIdx: number) {
		const input = event.currentTarget as HTMLInputElement;
		const val = input.value;
		const row = rows[rowIdx];
		if (!row) return;

		// If pasted text contains pipe or spaces, parse into cells
		if (val.includes('|') || val.includes(' ')) {
			const splitted = val
				.split(/[|\s]+/)
				.map((s) => s.trim())
				.filter((s) => s.length > 0);
			if (splitted.length > 1) {
				row.alternatives.splice(altIdx, 1, ...splitted);
				rows = [...rows];
				focusedRowIndex = rowIdx;
				focusedAltIndex = altIdx + splitted.length - 1;
				void onMatrixChange();
				focusCell(rowIdx, altIdx + splitted.length - 1);
				return;
			}
		}

		row.alternatives[altIdx] = val;
		void onMatrixChange();
	}

	function handleRowFocusOut(event: FocusEvent, rowId: string) {
		const rowEl = event.currentTarget as HTMLElement;
		// Check if the newly focused element is still inside this row or its toolbar
		const relatedTarget = event.relatedTarget as Node | null;
		if (relatedTarget && rowEl.contains(relatedTarget)) {
			// Still inside row, do not prune
			return;
		}

		// Leaving the row entirely: prune trailing or empty alternative cells
		const rowIdx = rows.findIndex((r) => r.id === rowId);
		if (rowIdx === -1) return;
		const row = rows[rowIdx];
		if (!row) return;

		const nonEmpty = row.alternatives.map((a) => a.trim()).filter((a) => a.length > 0);
		if (nonEmpty.length === 0) {
			if (rows.length > 1) {
				// Delete empty row to prevent clutter
				rows = rows.filter((_, i) => i !== rowIdx);
			} else {
				// Preserve single empty starting row
				row.lhs = 'S';
				row.alternatives = [''];
				rows = [...rows];
			}
		} else {
			row.alternatives = nonEmpty;
			rows = [...rows];
		}

		if (focusedRowIndex === rowIdx) {
			focusedRowIndex = -1;
		}
		void onMatrixChange();
	}

	function addAlternativeCell(rowIdx: number) {
		const row = rows[rowIdx];
		if (!row) return;

		const lastAlt = row.alternatives[row.alternatives.length - 1];
		if (lastAlt !== undefined && lastAlt.trim() === '') {
			focusCell(rowIdx, row.alternatives.length - 1);
			return;
		}

		row.alternatives.push('');
		rows = [...rows];
		focusedRowIndex = rowIdx;
		focusedAltIndex = row.alternatives.length - 1;
		focusedField = 'rhs';
		focusCell(rowIdx, row.alternatives.length - 1);
	}

	function insertSymbol(insertText: string) {
		if (focusedRowIndex === -1 || rows.length === 0) {
			if (rows.length === 0) {
				rows = [{ id: crypto.randomUUID(), lhs: 'S', alternatives: [''] }];
			}
			focusedRowIndex = rows.length - 1;
			focusedAltIndex = 0;
		}
		const currentRow = rows[focusedRowIndex];
		if (!currentRow) return;

		if (focusedField === 'lhs') {
			currentRow.lhs += insertText.trim();
		} else {
			if (insertText.trim() === '|' || insertText.trim() === '->') {
				currentRow.alternatives.splice(focusedAltIndex + 1, 0, '');
				focusedAltIndex += 1;
				focusCell(focusedRowIndex, focusedAltIndex);
			} else {
				currentRow.alternatives[focusedAltIndex] =
					(currentRow.alternatives[focusedAltIndex] ?? '') + insertText.trim();
				focusCell(focusedRowIndex, focusedAltIndex);
			}
		}
		rows = [...rows];
		void onMatrixChange();
	}

	function onMatrixChange() {
		const text = matrixRowsToGrammarText(rows);
		const customIdx = customGrammars.findIndex((c) => c.id === selectedId);
		if (customIdx !== -1) {
			const target = customGrammars[customIdx];
			if (target && target.grammar !== text) {
				// The rules of this custom grammar changed: an earlier delete is not undoable any more.
				dropUndo();
				const updated = [...customGrammars];
				updated[customIdx] = {
					id: target.id,
					title: target.title,
					grammar: text
				};
				saveCustomGrammars(updated);
			}
		}
		void runPipeline();
	}

	function handleVersionChange(newVersion: 'long' | 'short') {
		if (newVersion === cnfVersion) return;
		cnfVersion = newVersion;
		try {
			localStorage.setItem(CNF_VERSION_KEY, newVersion);
		} catch {
			// ignore storage errors
		}
		void runPipeline();
	}

	async function runPipeline() {
		const grammarText = matrixRowsToGrammarText(rows);
		if (!grammarText.trim()) {
			parsedGrammar = null;
			cnfTrace = null;
			pipelineError = null;
			return;
		}

		const callId = ++pipelineCallId;
		isTransforming = true;
		pipelineError = null;

		try {
			const parseRes = await engine.parseGrammar(grammarText);
			if (callId !== pipelineCallId) return;
			if (!parseRes.ok) {
				pipelineError = parseRes.error;
				parsedGrammar = null;
				cnfTrace = null;
				return;
			}
			parsedGrammar = parseRes.value;

			const cnfRes = await engine.transformToCnf(grammarText, cnfVersion === 'short');
			if (callId !== pipelineCallId) return;
			if (!cnfRes.ok) {
				pipelineError = cnfRes.error;
				cnfTrace = null;
				return;
			}
			cnfTrace = cnfRes.value;
		} catch {
			if (callId !== pipelineCallId) return;
			pipelineError = { key: 'grammar.error.generic', params: {} };
			parsedGrammar = null;
			cnfTrace = null;
		} finally {
			if (callId === pipelineCallId) {
				isTransforming = false;
			}
		}
	}
</script>

<div
	class="workstation"
	bind:this={workstationRef}
	style:--library-width="{libraryWidth}px"
	style:--output-width="{outputWidth}px"
>
	<WorkstationPhoneTabs
		tabs={GRAMMAR_PHONE_TABS}
		activeTab={phoneTab}
		onselect={(tab) => {
			phoneTab = tab as 'pustaka' | 'editor' | 'cnf' | 'cyk' | 'topda';
			if (tab === 'cnf') activeTab = 'cnf';
			if (tab === 'cyk') activeTab = 'cyk';
			if (tab === 'topda') activeTab = 'topda';
		}}
		ariaLabelKey="workstation.tabs_grammar_aria"
		idPrefix="grammar"
	/>

	<!-- The words of the toast with Urungkan; the toast itself is not a live region. -->
	<Announcer announcement={liveAnnouncement} />

	<!-- Column 1: Grammar Library (Presets + Custom) -->
	<div
		class="col library-col"
		id="grammar-pane-pustaka"
		role={isPhone ? 'tabpanel' : 'complementary'}
		aria-labelledby={isPhone ? 'grammar-tab-pustaka' : undefined}
		aria-label={t('grammar.library_aria')}
		hidden={phoneTab !== 'pustaka'}
	>
		<div class="col-header">
			<h2 class="col-title">{t('grammar.library_title')}</h2>
			<button
				type="button"
				class="btn-new"
				bind:this={newGrammarButton}
				onclick={createNewCustomGrammar}
			>
				{t('grammar.new_grammar')}
			</button>
		</div>

		<div class="library-scroll">
			<div class="section-label">{t('grammar.preset_section')}</div>
			<div class="preset-list">
				{#each GRAMMAR_PRESETS as preset (preset.id)}
					<div
						class="preset-card"
						class:selected={selectedId === preset.id}
						role="button"
						tabindex="0"
						onclick={() => selectPreset(preset)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								selectPreset(preset);
							}
						}}
					>
						<div class="card-top">
							<span class="preset-id-badge">{preset.id}</span>
							<span class="card-title"
								>{getLocale() === 'en' ? preset.titleEn : preset.titleId}</span
							>
						</div>
						<div class="card-desc">
							{getLocale() === 'en' ? preset.descriptionEn : preset.descriptionId}
						</div>
					</div>
				{/each}
			</div>

			{#if customGrammars.length > 0}
				<div class="section-label custom-label">{t('grammar.custom_section')}</div>
				<div class="preset-list">
					{#each customGrammars as custom (custom.id)}
						<div class="preset-card custom-card" class:selected={selectedId === custom.id}>
							<button
								type="button"
								class="card-select"
								use:registerSelectRef={custom.id}
								onclick={() => selectCustom(custom)}
							>
								<span class="preset-id-badge custom-badge">{custom.id}</span>
								<span class="card-title">{custom.title}</span>
							</button>
							<button
								type="button"
								class="btn-delete"
								aria-label={t('grammar.delete_custom')}
								onclick={(e) => deleteCustomGrammar(custom.id, e)}
							>
								×
							</button>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	<!-- The toast of the library: over the library column on a laptop, at the bottom of the screen on a phone. -->
	<div class="toast-slot">
		<Toast toast={deletedToast} onundo={undoDeleteGrammar} ondismiss={dropUndo} />
	</div>

	<!-- Splitter 1: Library to Editor -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="splitter"
		role="separator"
		tabindex="0"
		aria-orientation="vertical"
		aria-label={t('grammar.resize_library_aria')}
		aria-valuenow={libraryWidth}
		aria-valuemin={200}
		aria-valuemax={700}
		onpointerdown={startLibraryResize}
		onkeydown={handleSplitterKeydown}
		ondblclick={() => {
			libraryWidth = 280;
			try {
				localStorage.setItem(LIBRARY_WIDTH_KEY, '280');
			} catch {
				// ignore
			}
		}}
	>
		<div class="splitter-line"></div>
	</div>

	<!-- Column 2: Grammar Editor & Mathematical Notation -->
	<div
		class="col editor-col"
		id="grammar-pane-editor"
		role={isPhone ? 'tabpanel' : 'region'}
		aria-labelledby={isPhone ? 'grammar-tab-editor' : undefined}
		aria-label={t('grammar.editor_aria')}
		hidden={phoneTab !== 'editor'}
	>
		<div class="col-header">
			<h2 class="col-title">{t('grammar.editor_title')}</h2>
			{#if activeTitle}
				<span class="active-item-title">{activeTitle}</span>
			{/if}
			{#if isTransforming}
				<div class="grammar-summary">
					<span>{t('grammar.cyk_testing')}</span>
				</div>
			{:else if parsedGrammar}
				<div class="grammar-summary">
					{t('grammar.start_symbol_label')} <span class="start-sym">{parsedGrammar.start}</span>
				</div>
			{/if}
		</div>

		<div class="editor-body">
			<!-- JFLAP-style Nx3 Grammar Matrix Editor with Multi-Cell RHS & Inline Active Toolbar -->
			<div class="matrix-card">
				<!-- svelte-ignore a11y_no_redundant_roles -->
				<table class="matrix-table" role="table">
					<!-- svelte-ignore a11y_no_redundant_roles -->
					<thead role="rowgroup">
						<!-- svelte-ignore a11y_no_redundant_roles -->
						<tr role="row">
							<th class="th-lhs" role="columnheader">{t('grammar.matrix_col_lhs')}</th>
							<th class="th-arrow" role="columnheader">{t('grammar.matrix_col_arrow')}</th>
							<th class="th-rhs" role="columnheader">{t('grammar.matrix_col_rhs')}</th>
						</tr>
					</thead>
					<!-- svelte-ignore a11y_no_redundant_roles -->
					<tbody role="rowgroup">
						{#each rows as row, idx (row.id)}
							<!-- svelte-ignore a11y_no_redundant_roles -->
							<tr
								class="matrix-row"
								class:row-active={focusedRowIndex === idx}
								role="row"
								oncontextmenu={(e) => handleContextMenu(e, idx)}
								onfocusout={(e) => handleRowFocusOut(e, row.id)}
							>
								<td class="td-lhs" role="cell">
									<input
										type="text"
										class="matrix-input lhs-input"
										bind:value={row.lhs}
										onfocus={() => {
											focusedRowIndex = idx;
											focusedField = 'lhs';
										}}
										oninput={onMatrixChange}
										placeholder={idx === 0
											? t('grammar.matrix_ph_lhs_start')
											: t('grammar.matrix_ph_lhs_other')}
										spellcheck="false"
									/>
								</td>
								<td class="td-arrow" role="cell">
									<span class="arrow-glyph">→</span>
								</td>
								<td class="td-rhs" role="cell">
									<div class="rhs-wrapper">
										<div class="alts-cell-container">
											{#each row.alternatives as alt, altIdx (altIdx)}
												{#if altIdx > 0}
													<span class="alt-divider">|</span>
												{/if}
												<input
													type="text"
													class="alt-cell-input"
													style:width="{Math.max(45, (alt.length + 1) * 11)}px"
													value={alt}
													onfocus={() => {
														focusedRowIndex = idx;
														focusedAltIndex = altIdx;
														focusedField = 'rhs';
													}}
													oninput={(e) => handleAltInput(e, idx, altIdx)}
													onkeydown={(e) => handleAltKeydown(e, idx, altIdx)}
													placeholder={altIdx === 0 && idx === 0
														? t('grammar.matrix_ph_rhs_start')
														: t('grammar.matrix_ph_rhs_other')}
													spellcheck="false"
													use:registerCellRef={`${row.id}-${altIdx}`}
												/>
											{/each}
											<button
												type="button"
												class="btn-add-alt"
												title={t('grammar.matrix_add_alt')}
												aria-label={t('grammar.matrix_add_alt')}
												onpointerdown={(e) => e.preventDefault()}
												onclick={() => addAlternativeCell(idx)}
											>
												+
											</button>
										</div>

										<!-- Contextual Special Symbol Bar for Active Row -->
										{#if focusedRowIndex === idx}
											<div
												class="inline-symbol-bar"
												role="toolbar"
												aria-label={t('grammar.symbol_toolbar')}
											>
												<span class="inline-toolbar-label">{t('grammar.insert_label')}</span>
												<div class="inline-toolbar-group">
													{#each QUICK_SYMBOLS as sym (sym.label)}
														<button
															type="button"
															class="inline-sym-btn"
															title={sym.title}
															onpointerdown={(e) => {
																e.preventDefault();
																insertSymbol(sym.insertText);
															}}
														>
															{sym.label}
														</button>
													{/each}
												</div>
											</div>
										{/if}
									</div>
								</td>
								<td class="td-delete" role="cell">
									<button
										type="button"
										class="btn-delete-row"
										aria-label={t('grammar.matrix_delete_row')}
										onclick={() => handleDeleteRowButton(idx)}
									>
										×
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>

				<div class="matrix-footer">
					<button type="button" class="btn-add-row" onclick={addRow}>
						{t('grammar.matrix_add_row')}
					</button>
				</div>
			</div>

			{#if errorMessage}
				<div class="error-banner" role="alert">
					<span class="error-icon">!</span>
					<span class="error-text">{errorMessage}</span>
				</div>
			{/if}

			<!-- Mathematical Notation Preview -->
			{#if parsedGrammar}
				<div class="math-card">
					<div class="math-card-header">{t('grammar.math_preview_title')}</div>
					<GrammarMathDisplay grammar={parsedGrammar} />
				</div>
			{/if}

			<!-- Collapsible Formatting & Notation Guide -->
			<div class="legend-card" class:expanded={isLegendOpen}>
				<button
					type="button"
					class="legend-header"
					aria-expanded={isLegendOpen}
					onclick={() => (isLegendOpen = !isLegendOpen)}
				>
					<span class="legend-title">{t('grammar.legend_title')}</span>
					<span class="legend-toggle-icon">
						{isLegendOpen ? t('grammar.legend_hide') : t('grammar.legend_show')}
					</span>
				</button>

				{#if isLegendOpen}
					<div class="legend-content">
						<table class="legend-table">
							<thead>
								<tr>
									<th>{t('grammar.legend_col_symbol')}</th>
									<th>{t('grammar.legend_col_meaning')}</th>
									<th>{t('grammar.legend_col_example')}</th>
								</tr>
							</thead>
							<tbody>
								{#each LEGEND_ENTRIES as entry (entry.symbol)}
									<tr>
										<td class="legend-sym">{entry.symbol}</td>
										<td class="legend-meaning">{t(entry.meaningKey)}</td>
										<td class="legend-example">{entry.example}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>

			<!-- Shortcut button to CNF tab (phone layout only) -->
			<div class="phone-cnf-shortcut">
				<button
					type="button"
					class="btn-convert-cnf"
					onclick={() => {
						phoneTab = 'cnf';
						activeTab = 'cnf';
					}}
				>
					{t('grammar.btn_convert_to_cnf')}
				</button>
			</div>
		</div>
	</div>

	<!-- Splitter 2: Editor to Output -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="splitter"
		role="separator"
		tabindex="0"
		aria-orientation="vertical"
		aria-label={t('grammar.resize_output_aria')}
		aria-valuenow={outputWidth}
		aria-valuemin={280}
		aria-valuemax={700}
		onpointerdown={startOutputResize}
		onkeydown={handleOutputSplitterKeydown}
		ondblclick={() => {
			outputWidth = 420;
			try {
				localStorage.setItem(OUTPUT_WIDTH_KEY, '420');
			} catch {
				// ignore
			}
		}}
	>
		<div class="splitter-line"></div>
	</div>

	<!-- Column 3: Processing & Transformation Tabs (CNF / CYK / Ke PDA) -->
	<div
		class="col output-col"
		role={isPhone ? undefined : 'region'}
		aria-label={t('grammar.output_aria')}
		hidden={phoneTab !== 'cnf' && phoneTab !== 'cyk' && phoneTab !== 'topda'}
	>
		<div class="tabs-header">
			<button
				type="button"
				class="tab-btn"
				class:active={activeTab === 'cnf'}
				onclick={() => {
					activeTab = 'cnf';
					phoneTab = 'cnf';
				}}
			>
				{t('grammar.tab_cnf')}
			</button>
			<button
				type="button"
				class="tab-btn"
				class:active={activeTab === 'cyk'}
				onclick={() => {
					activeTab = 'cyk';
					phoneTab = 'cyk';
				}}
			>
				{t('grammar.tab_cyk')}
			</button>
			<button
				type="button"
				class="tab-btn"
				class:active={activeTab === 'topda'}
				onclick={() => {
					activeTab = 'topda';
					phoneTab = 'topda';
				}}
			>
				{t('grammar.to_pda_tab')}
			</button>
		</div>

		<div class="tab-panel">
			<div
				role="tabpanel"
				id="grammar-pane-cnf"
				aria-labelledby="grammar-tab-cnf"
				class="pane-cnf"
				hidden={phoneTab !== 'cnf' && activeTab !== 'cnf'}
			>
				{#if cnfTrace}
					<GrammarCnfStepper
						trace={cnfTrace}
						version={cnfVersion}
						onversionchange={handleVersionChange}
						onopen={handleOpenCnfAsNewGrammar}
					/>
				{:else if errorMessage}
					<div class="empty-state">
						<p>{errorMessage}</p>
					</div>
				{:else}
					<div class="empty-state">
						<p>{t('grammar.empty_cnf')}</p>
					</div>
				{/if}
			</div>

			<div
				role="tabpanel"
				id="grammar-pane-cyk"
				aria-labelledby="grammar-tab-cyk"
				class="pane-cyk"
				hidden={phoneTab !== 'cyk' && activeTab !== 'cyk'}
			>
				{#if cnfTrace}
					<GrammarCykTester
						grammar={cnfTrace.finalGrammar}
						presetStrings={activePreset?.testStrings ?? []}
					/>
				{:else}
					<div class="empty-state">
						<p>{t('grammar.empty_cyk')}</p>
					</div>
				{/if}
			</div>

			<div
				role="tabpanel"
				id="grammar-pane-topda"
				aria-labelledby="grammar-tab-topda"
				class="pane-topda"
				hidden={phoneTab !== 'topda' && activeTab !== 'topda'}
			>
				<GrammarToPdaTab
					{grammarText}
					grammarTitle={activeTitle}
					{parsedGrammar}
					active={isPhone ? phoneTab === 'topda' : activeTab === 'topda'}
					{onopenpda}
				/>
			</div>
		</div>
	</div>
</div>

<!-- Custom Right-Click Row Context Menu -->
{#if contextMenu.visible}
	<div class="custom-context-menu" style:top="{contextMenu.y}px" style:left="{contextMenu.x}px">
		<button
			type="button"
			class="context-menu-item delete-item"
			onclick={() => deleteRow(contextMenu.rowIndex)}
		>
			<span class="delete-icon">×</span>
			<span>{t('grammar.matrix_delete_row')}</span>
		</button>
	</div>
{/if}

<style>
	.workstation {
		display: grid;
		grid-template-columns: var(--library-width, 280px) 8px minmax(0, 1fr) 8px var(
				--output-width,
				420px
			);
		height: calc(100vh - 64px);
		width: 100%;
		background: var(--color-surface);
		overflow: hidden;
		user-select: text;
		font-family: var(--font-ui);
		/* The toast of the library positions itself on this box (see .toast-slot). */
		position: relative;
	}

	.col {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
		background: var(--color-surface);
		border-right: 1px solid var(--color-border);
	}

	.col:last-child {
		border-right: none;
	}

	.col-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--color-border);
		min-height: 48px;
		flex-shrink: 0;
	}

	.col-title {
		font-family: var(--font-ui);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--color-ink);
		margin: 0;
	}

	.library-col {
		background: var(--color-surface);
	}

	.library-scroll {
		flex: 1;
		overflow-y: auto;
		padding: var(--space-3);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		scrollbar-color: var(--color-border-strong) transparent;
		scrollbar-width: thin;
	}

	.section-label {
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		padding: var(--space-1) var(--space-2);
	}

	.custom-label {
		margin-top: var(--space-3);
	}

	.preset-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.preset-card {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		text-align: left;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.preset-card:hover {
		background: var(--color-ground);
		border-color: var(--color-border-strong);
	}

	.preset-card.selected {
		border-color: var(--color-accent);
		background: var(--color-accent-tint);
	}

	.card-top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.preset-id-badge {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		color: var(--color-accent-ink);
		background: var(--color-accent-tint);
		padding: 2px 6px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--color-border);
	}

	.custom-badge {
		color: var(--color-ink);
	}

	/* The custom card is one row: a select button that fills it, and the × at the right edge. */
	.custom-card {
		flex-direction: row;
		align-items: stretch;
		gap: var(--space-2);
	}

	.card-select {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: 1;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	/* A long title is cut off, so that it cannot push the × out of the card. */
	.custom-card .card-title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.card-title {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--color-ink);
		flex: 1;
	}

	.card-desc {
		font-size: var(--text-xs);
		color: var(--color-muted);
		line-height: 1.4;
	}

	.btn-new {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 500;
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-ink);
		cursor: pointer;
		transition: background 0.15s ease;
	}

	.btn-new:hover {
		background: var(--color-ground);
	}

	.btn-delete {
		font-size: var(--text-sm);
		color: var(--color-muted);
		background: none;
		border: none;
		cursor: pointer;
		padding: 0 4px;
	}

	.btn-delete:hover {
		color: var(--color-warning-ink);
	}

	/* Where the toast of the library sits: over the library column, at its bottom. The box lets the
	   pointer through, so that it never blocks the cards behind it; the toast itself takes it. */
	.toast-slot {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: var(--library-width, 280px);
		pointer-events: none;
	}

	.toast-slot :global(.toast) {
		pointer-events: auto;
	}

	/* Resizable Splitter */
	.splitter {
		width: 8px;
		flex-shrink: 0;
		cursor: col-resize;
		position: relative;
		user-select: none;
		background: transparent;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.splitter:hover,
	.splitter:focus-visible {
		outline: none;
	}

	.splitter-line {
		width: 2px;
		height: 100%;
		background: var(--color-border);
		transition: background 0.15s ease;
	}

	.splitter:hover .splitter-line,
	.splitter:focus-visible .splitter-line {
		background: var(--color-accent);
		width: 3px;
	}

	/* Column 2: Editor */
	.editor-col {
		min-width: 320px;
		background: var(--color-surface);
	}

	.editor-body {
		flex: 1;
		overflow-y: auto;
		padding: var(--space-4);
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		scrollbar-color: var(--color-border-strong) transparent;
		scrollbar-width: thin;
	}

	.editor-body > * {
		flex-shrink: 0;
	}

	.grammar-summary {
		font-size: var(--text-xs);
		color: var(--color-muted);
	}

	.start-sym {
		font-family: var(--font-math);
		font-weight: var(--weight-strong);
		color: var(--color-accent);
	}

	/* JFLAP Nx3 Matrix Card */
	.matrix-card {
		width: 100%;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		overflow: hidden;
		display: flex;
		flex-direction: column;
	}

	.matrix-table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	.matrix-table thead {
		background: var(--color-ground);
		border-bottom: 1px solid var(--color-border);
	}

	.matrix-table th {
		padding: var(--space-2) var(--space-3);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--color-muted);
		text-align: left;
		font-family: var(--font-ui);
	}

	.th-lhs {
		width: 80px;
	}

	.th-arrow {
		width: 50px;
		text-align: center !important;
	}

	.th-rhs {
		width: auto;
	}

	.matrix-row {
		border-bottom: 1px solid var(--color-border);
		transition: background 0.1s ease;
	}

	.matrix-row:last-child {
		border-bottom: none;
	}

	.matrix-row:hover,
	.matrix-row.row-active {
		background: var(--color-ground);
	}

	.td-lhs,
	.td-arrow,
	.td-rhs,
	.td-delete {
		padding: var(--space-2) var(--space-2);
		vertical-align: top;
	}

	.td-delete {
		display: none;
	}

	.btn-delete-row {
		display: none;
	}

	.td-arrow {
		text-align: center;
		padding-top: var(--space-3);
	}

	.arrow-glyph {
		font-family: var(--font-math);
		font-size: var(--text-base);
		color: var(--color-muted);
		user-select: none;
	}

	.matrix-input {
		width: 100%;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		padding: var(--space-1) var(--space-2);
		font-family: var(--font-math);
		font-size: var(--text-base);
		color: var(--color-ink);
		background: transparent;
		transition: all 0.15s ease;
	}

	.matrix-input:hover {
		border-color: var(--color-border);
		background: var(--color-surface);
	}

	.matrix-input:focus {
		outline: none;
		border-color: var(--color-accent);
		background: var(--color-surface);
	}

	.lhs-input {
		font-weight: 600;
		text-align: center;
		margin-top: 2px;
	}

	.rhs-wrapper {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.alts-cell-container {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-1);
		min-height: 36px;
	}

	.alt-divider {
		font-family: var(--font-math);
		font-size: var(--text-sm);
		color: var(--color-muted);
		user-select: none;
		padding: 0 2px;
	}

	.alt-cell-input {
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		padding: 2px 6px;
		font-family: var(--font-math);
		font-size: var(--text-base);
		color: var(--color-ink);
		background: var(--color-surface);
		transition: all 0.15s ease;
		min-width: 45px;
	}

	.alt-cell-input:hover {
		border-color: var(--color-border-strong);
	}

	.alt-cell-input:focus {
		outline: none;
		border-color: var(--color-accent);
		box-shadow: 0 0 0 1px var(--color-accent);
	}

	.btn-add-alt {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 0;
		font-family: var(--font-math);
		font-size: var(--text-sm);
		line-height: 1;
		color: var(--color-muted);
		background: transparent;
		border: 1px dashed var(--color-border);
		border-radius: var(--radius-sm);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.btn-add-alt:hover {
		color: var(--color-accent);
		border-color: var(--color-accent);
		background: var(--color-accent-tint);
	}

	/* Contextual Special Symbol Bar */
	.inline-symbol-bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		width: fit-content;
		box-shadow: var(--shadow-popover);
	}

	.inline-toolbar-label {
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--color-muted);
	}

	.inline-toolbar-group {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.inline-sym-btn {
		font-family: var(--font-math);
		font-size: var(--text-xs);
		min-width: 24px;
		min-height: 24px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 1px 6px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-ink);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.inline-sym-btn:hover {
		border-color: var(--color-accent);
		color: var(--color-accent);
		background: var(--color-accent-tint);
	}

	.matrix-footer {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--color-border);
		background: var(--color-ground);
	}

	.btn-add-row {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--color-accent);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		padding: var(--space-1) var(--space-3);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.btn-add-row:hover {
		border-color: var(--color-accent);
		background: var(--color-accent-tint);
	}

	/* Custom Context Menu */
	.custom-context-menu {
		position: fixed;
		z-index: 1000;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-popover);
		padding: 4px;
		min-width: 140px;
	}

	.context-menu-item {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: none;
		background: transparent;
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 500;
		cursor: pointer;
		border-radius: var(--radius-sm);
		text-align: left;
	}

	.delete-item {
		color: var(--color-warning-ink);
	}

	.delete-item:hover {
		background: var(--color-warning-tint);
	}

	.delete-icon {
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}

	.error-banner {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--color-warning-tint);
		border: 1px solid var(--color-warning);
		color: var(--color-warning-ink);
		font-size: var(--text-xs);
	}

	.error-icon {
		font-weight: var(--weight-strong);
	}

	.math-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.math-card-header {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.legend-card {
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		overflow: hidden;
	}

	.legend-header {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2) var(--space-3);
		background: var(--color-surface);
		border: none;
		cursor: pointer;
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--color-ink);
	}

	.legend-header:hover {
		background: var(--color-ground);
	}

	.legend-title {
		font-family: var(--font-ui);
	}

	.legend-toggle-icon {
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		color: var(--color-muted);
	}

	.legend-content {
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--color-border);
		overflow-x: auto;
	}

	.legend-table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-xs);
		font-family: var(--font-ui);
	}

	.legend-table th,
	.legend-table td {
		padding: var(--space-1) var(--space-2);
		text-align: left;
		border-bottom: 1px solid var(--color-border);
	}

	.legend-table th {
		color: var(--color-muted);
		font-weight: 600;
	}

	.legend-sym {
		font-family: var(--font-math);
		font-weight: 600;
		color: var(--color-accent);
	}

	.legend-meaning {
		color: var(--color-ink);
	}

	.legend-example {
		font-family: var(--font-math);
		color: var(--color-muted);
	}

	/* Column 3: Output / Stepper / CYK */
	.output-col {
		background: var(--color-surface);
	}

	.tabs-header {
		display: flex;
		align-items: center;
		border-bottom: 1px solid var(--color-border);
		min-height: 48px;
		flex-shrink: 0;
		background: var(--color-surface);
	}

	.tab-btn {
		flex: 1;
		padding: var(--space-3);
		font-family: var(--font-ui);
		font-size: var(--text-xs);
		font-weight: 600;
		border: none;
		background: transparent;
		color: var(--color-muted);
		cursor: pointer;
		border-bottom: 2px solid transparent;
		transition: all 0.15s ease;
	}

	.tab-btn:hover {
		color: var(--color-ink);
	}

	.tab-btn.active {
		color: var(--color-accent);
		border-bottom-color: var(--color-accent);
		background: var(--color-accent-tint);
	}

	.tab-panel {
		flex: 1;
		overflow-y: auto;
		padding: var(--space-4);
		scrollbar-color: var(--color-border-strong) transparent;
		scrollbar-width: thin;
	}

	.empty-state {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--color-muted);
		font-size: var(--text-sm);
		text-align: center;
		padding: var(--space-4);
	}

	.active-item-title {
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		background: var(--color-neutral-tint);
		color: var(--color-ink);
	}

	.phone-cnf-shortcut {
		display: none;
	}

	@media (min-width: 900.02px) {
		.col[hidden] {
			display: flex !important;
		}
	}

	@media (max-width: 900px) {
		.workstation {
			display: flex;
			flex-direction: column;
			height: auto;
			min-height: 100%;
			overflow: visible;
		}

		.library-col {
			border-right: none;
			border-bottom: none;
			height: auto;
			min-height: 0;
			overflow: visible;
		}

		.splitter {
			display: none;
		}

		.editor-col {
			border-right: none;
			border-bottom: none;
			height: auto;
			min-height: 0;
			overflow: visible;
		}

		.output-col {
			border-right: none;
			height: auto;
			min-height: 0;
			overflow: visible;
		}

		.col[hidden] {
			display: none !important;
		}

		.library-scroll {
			overflow-y: visible;
			height: auto;
		}

		/* The library column scrolls with the page, so the toast keeps to the bottom of the screen. */
		.toast-slot {
			position: fixed;
			inset: 0;
			width: auto;
		}

		.editor-body {
			overflow-y: visible;
			height: auto;
		}

		.tab-panel {
			overflow-y: visible;
			height: auto;
		}

		.pane-cnf[hidden],
		.pane-cyk[hidden],
		.pane-topda[hidden] {
			display: none !important;
		}

		.tabs-header {
			display: none;
		}

		.phone-cnf-shortcut {
			display: block;
			margin-top: var(--space-4);
			padding-bottom: var(--space-4);
		}

		.editor-col .col-header {
			flex-wrap: wrap;
			gap: var(--space-2);
			height: auto;
			min-height: 48px;
		}

		.btn-convert-cnf {
			display: block;
			width: 100%;
			min-height: var(--target-min);
			padding: var(--space-3) var(--space-4);
			background: var(--color-accent);
			color: var(--color-on-accent);
			border: 0;
			border-radius: var(--radius-md);
			font: inherit;
			font-size: var(--text-sm);
			font-weight: var(--weight-strong);
			text-align: center;
			cursor: pointer;
			transition: background 0.15s ease;
		}

		.btn-convert-cnf:hover {
			background: var(--color-accent-ink);
		}

		.btn-convert-cnf:focus-visible {
			outline: var(--focus-ring-width) solid var(--focus-ring-color);
			outline-offset: var(--focus-ring-offset);
		}

		.btn-new {
			min-height: var(--target-min);
		}

		.preset-card {
			min-height: var(--target-min);
		}

		.btn-delete {
			min-width: var(--target-min);
			min-height: var(--target-min);
		}

		.legend-header {
			min-height: var(--target-min);
		}
	}

	@media (max-width: 900px), (pointer: coarse) {
		.matrix-table {
			display: block;
			width: 100%;
			table-layout: auto;
		}

		.matrix-table thead {
			position: absolute;
			width: 1px;
			height: 1px;
			margin: -1px;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
			border: 0;
		}

		.matrix-table tbody {
			display: block;
			width: 100%;
		}

		.matrix-row {
			display: grid !important;
			grid-template-columns: 72px auto 1fr auto;
			grid-template-areas:
				'lhs arrow . delete'
				'rhs rhs rhs rhs';
			align-items: center;
			gap: var(--space-2);
			padding: var(--space-3);
			border-bottom: 1px solid var(--color-border);
		}

		.matrix-row:last-child {
			border-bottom: none;
		}

		.td-lhs {
			grid-area: lhs;
			padding: 0;
			width: 72px;
		}

		.lhs-input {
			width: 72px;
			min-height: var(--target-min);
			box-sizing: border-box;
			margin-top: 0;
		}

		.td-arrow {
			grid-area: arrow;
			padding: 0;
			display: flex;
			align-items: center;
			justify-content: center;
		}

		.td-delete {
			grid-area: delete;
			padding: 0;
			display: flex;
			align-items: center;
			justify-content: flex-end;
		}

		.btn-delete-row {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: var(--target-min);
			height: var(--target-min);
			min-width: var(--target-min);
			min-height: var(--target-min);
			padding: 0;
			font-family: inherit;
			font-size: var(--text-base);
			line-height: 1;
			color: var(--color-muted);
			background: transparent;
			border: none;
			border-radius: var(--radius-sm);
			cursor: pointer;
			transition: all 0.15s ease;
		}

		.btn-delete-row:hover,
		.btn-delete-row:focus-visible {
			color: var(--color-warning-ink);
			background: var(--color-warning-tint);
			outline: var(--focus-ring-width) solid var(--focus-ring-color);
			outline-offset: var(--focus-ring-offset);
		}

		.td-rhs {
			grid-area: rhs;
			padding: 0;
			width: 100%;
		}

		.rhs-wrapper {
			width: 100%;
		}

		.alts-cell-container {
			min-height: var(--target-min);
			gap: var(--space-1);
		}

		.alt-cell-input {
			min-width: 64px;
			min-height: var(--target-min);
			box-sizing: border-box;
		}

		.btn-add-alt {
			width: var(--target-min);
			height: var(--target-min);
			min-width: var(--target-min);
			min-height: var(--target-min);
		}

		.inline-symbol-bar {
			width: 100%;
			box-sizing: border-box;
			flex-wrap: wrap;
		}

		.inline-toolbar-group {
			flex-wrap: wrap;
		}

		.inline-sym-btn {
			width: var(--target-min);
			height: var(--target-min);
			min-width: var(--target-min);
			min-height: var(--target-min);
			display: inline-flex;
			align-items: center;
			justify-content: center;
			padding: 0;
		}

		.matrix-footer {
			width: 100%;
			box-sizing: border-box;
			padding: var(--space-2);
		}

		.btn-add-row {
			width: 100%;
			min-height: var(--target-min);
			display: flex;
			align-items: center;
			justify-content: center;
			text-align: center;
		}
	}
</style>
