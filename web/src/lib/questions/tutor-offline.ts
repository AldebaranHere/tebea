// Offline-first (Daerah 3T) deterministic Socratic tutor engine.
// Zero network calls, zero model weights, 0% hallucination: every statement cites only the
// engine-verified `TutorContext` (machine states/transitions, witness, trace, issues, hints).
import { translate } from '#lib/i18n/core.ts';
import type {
	TutorContext,
	TutorMessage,
	TutorQuickAction,
	TutorQuickActionId,
	TutorReply,
	TutorTraceRow
} from './tutor-types.ts';

const fmtWord = (word: string): string => (word === '' ? 'ε' : `"${word}"`);

const fmtStates = (names: readonly string[]): string =>
	names.length === 0 ? '∅' : names.length === 1 ? names[0]! : `{${names.join(', ')}}`;

function buildChips(
	context: TutorContext,
	hintsShown: number,
	traceShown: number
): TutorQuickAction[] {
	const { locale, failure, hints } = context;
	const chips: TutorQuickAction[] = [
		{ id: 'why_failed', label: translate(locale, 'tutor.chip_why') }
	];
	if (failure.kind === 'wrong' && failure.trace.length > 0 && traceShown < failure.trace.length) {
		chips.push({ id: 'trace_step', label: translate(locale, 'tutor.chip_trace') });
	}
	if (hintsShown < hints.length) {
		chips.push({ id: 'next_hint', label: translate(locale, 'tutor.chip_hint') });
	}
	if (failure.kind === 'wrong') {
		chips.push({
			id: 'try_in_sim',
			label: translate(locale, 'tutor.chip_try'),
			input: failure.witness
		});
	}
	return chips;
}

function structureQuestion(key: string, context: TutorContext): string {
	const id = context.locale === 'id';
	const alpha = `{${context.alphabet.join(', ')}}`;
	if (key.includes('missing_start')) {
		return id
			? 'State mana yang mewakili kondisi awal sebelum simbol apa pun dibaca?'
			: 'Which state represents the starting condition before any symbol is read?';
	}
	if (key.includes('missing_transition')) {
		return id
			? `Pada DFSM lengkap atas ${alpha}, setiap state perlu tepat satu panah untuk tiap simbol. Ke state mana seharusnya transisi yang hilang itu mengarah?`
			: `In a complete DFSM over ${alpha}, every state needs one outgoing arrow per symbol. Where should the missing transition lead?`;
	}
	if (key.includes('not_minimal')) {
		return id
			? 'Dua state mana di mesinmu yang memiliki perilaku sama untuk semua sisa input sehingga bisa digabung?'
			: 'Which two states in your machine behave identically on every remaining suffix and can be merged?';
	}
	if (key.includes('too_many_states')) {
		return id
			? 'Apakah ada state yang tidak dapat dijangkau atau menjalankan peran yang sama dengan state lain?'
			: 'Is there an unreachable state or a state playing the exact same role as another?';
	}
	if (key.includes('need_dfsm') || key.includes('nondeterministic')) {
		return id
			? 'Di state mana terdapat lebih dari satu transisi untuk simbol yang sama, dan bagaimana cara memilih satu tujuan pasti?'
			: 'At which state are there multiple transitions on the same symbol, and how can you make the target unique?';
	}
	if (key.includes('epsilon')) {
		return id
			? 'Transisi ε mana yang bisa diganti dengan menghubungkan langsung ke state tujuan untuk simbol input yang sesuai?'
			: 'Which ε-transition can be replaced by direct transitions on actual input symbols?';
	}
	if (key.includes('alphabet')) {
		return id
			? `Bandingkan alfabet mesinmu dengan alfabet soal ${alpha}. Simbol mana yang perlu disesuaikan?`
			: `Compare your machine alphabet with the question alphabet ${alpha}. Which symbol needs adjusting?`;
	}
	return id
		? 'Bagian struktur mana pada mesinmu yang perlu diperbaiki dulu sebelum bahasa mesin diuji?'
		: 'Which structural part of your machine needs fixing before we test its language?';
}

function countRevealedHints(context: TutorContext, history: readonly TutorMessage[]): number {
	if (context.hints.length === 0) return 0;
	let count = 0;
	for (const hint of context.hints) {
		if (history.some((m) => m.role === 'assistant' && m.content.includes(hint))) {
			count += 1;
		}
	}
	return count;
}

function countShownTraces(history: readonly TutorMessage[]): number {
	return history.filter(
		(m) => m.role === 'assistant' && (m.content.includes('Langkah ') || m.content.includes('Step '))
	).length;
}

function formatTraceStep(row: TutorTraceRow, index: number, total: number, isId: boolean): string {
	const from = fmtStates(row.from);
	const to = fmtStates(row.to);
	const sym = row.symbol === '' ? 'ε' : row.symbol;
	if (isId) {
		return `Langkah ${index + 1}/${total}: dari ${from} membaca "${sym}" → ${to}. Apakah state ${to} sudah mencerminkan informasi yang perlu diingat mesin sampai posisi ini?`;
	}
	return `Step ${index + 1}/${total}: from ${from} reading "${sym}" → ${to}. Does ${to} capture what the machine needs to remember at this point?`;
}

function findMentionedState(context: TutorContext, text: string): string | null {
	const lower = text.toLowerCase();
	// Match longest state names first to avoid `q1` matching inside `q10`.
	const sorted = [...context.machine.states].sort((a, b) => b.length - a.length);
	for (const state of sorted) {
		const escaped = state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const re = new RegExp(`(^|[^a-z0-9_])${escaped.toLowerCase()}($|[^a-z0-9_])`);
		if (re.test(lower)) return state;
	}
	return null;
}

function stateSummaryReply(context: TutorContext, state: string): string {
	const isId = context.locale === 'id';
	const outgoing = context.machine.transitions.filter((t) => t.from === state);
	const isStart = context.machine.start === state;
	const isAccept = context.machine.accepting.includes(state);
	const transText =
		outgoing.length === 0
			? isId
				? 'belum punya transisi keluar'
				: 'has no outgoing transitions'
			: outgoing.map((t) => `${t.symbol} → ${t.to}`).join(', ');
	const role = isId
		? [isStart ? 'state awal' : null, isAccept ? 'state penerima' : 'bukan state penerima']
				.filter(Boolean)
				.join(', ')
		: [isStart ? 'start state' : null, isAccept ? 'accepting state' : 'non-accepting state']
				.filter(Boolean)
				.join(', ');
	if (isId) {
		return `Di mesinmu, ${state} (${role}) punya transisi: ${transText}. Kondisi input apa yang seharusnya diwakili oleh ${state}?`;
	}
	return `In your machine, ${state} (${role}) has transitions: ${transText}. What input condition is ${state} supposed to represent?`;
}

/**
 * Produces the initial Socratic diagnostic message when the student opens the tutor.
 */
export function openingOfflineReply(context: TutorContext): TutorReply {
	const isId = context.locale === 'id';
	const { failure } = context;

	if (failure.kind === 'structure') {
		const first = failure.issues[0];
		const issueSummary = first
			? first.text
			: isId
				? 'Struktur mesin belum memenuhi syarat soal.'
				: 'The machine structure does not yet meet the question requirements.';
		const question = structureQuestion(first?.key ?? '', context);
		const content = isId
			? `Sebelum menguji string, ada masalah struktur: ${issueSummary} ${question}`
			: `Before testing strings, there is a structure issue: ${issueSummary} ${question}`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, 0, 0)
		};
	}

	const w = fmtWord(failure.witness);
	const end = fmtStates(failure.endStates);
	const content = failure.studentAccepted
		? isId
			? `Mesinmu menerima ${w} (berakhir di ${end}), padahal ${w} seharusnya ditolak. Menurutmu, di langkah mana ${w} menyimpang dari syarat bahasa?`
			: `Your machine accepts ${w} (ending at ${end}), but ${w} should be rejected. At which step does ${w} violate the language condition?`
		: isId
			? `Mesinmu menolak ${w} (berakhir di ${end}), padahal ${w} seharusnya diterima. Informasi apa yang seharusnya diingat mesin saat membaca ${w}?`
			: `Your machine rejects ${w} (ending at ${end}), but ${w} should be accepted. What should the machine remember while reading ${w}?`;

	return {
		mode: 'offline',
		content,
		actions: buildChips(context, 0, 0),
		tryInput: failure.witness
	};
}

/**
 * Produces a deterministic Socratic follow-up grounded strictly in `context`.
 */
export function respondOffline(
	context: TutorContext,
	history: readonly TutorMessage[],
	userMessage: string,
	actionId?: TutorQuickActionId
): TutorReply {
	const isId = context.locale === 'id';
	const { failure, hints } = context;
	const hintsShown = countRevealedHints(context, history);
	const traceShown = countShownTraces(history);
	const lower = userMessage.toLowerCase();
	const tryInput = failure.kind === 'wrong' ? failure.witness : undefined;

	// 1. Progressive hint request (via chip or keyword).
	if (actionId === 'next_hint' || /\b(petunjuk|hint|clue|bantu|bingung|stuck)\b/i.test(lower)) {
		if (hintsShown < hints.length) {
			const hint = hints[hintsShown]!;
			const nextHintsShown = hintsShown + 1;
			const content = isId
				? `Petunjuk ${nextHintsShown}/${hints.length}: ${hint} Bagaimana petunjuk ini mengubah rencana state di mesinmu?`
				: `Hint ${nextHintsShown}/${hints.length}: ${hint} How does this change what your states should track?`;
			return {
				mode: 'offline',
				content,
				actions: buildChips(context, nextHintsShown, traceShown),
				...(tryInput !== undefined ? { tryInput } : {})
			};
		}
		const content = isId
			? `Semua petunjuk soal sudah ditampilkan.${tryInput !== undefined ? ` Coba jalankan ${fmtWord(tryInput)} di Simulasi` : ' Periksa kembali setiap transisi'} lalu lihat state mana yang perilakunya belum sesuai.`
			: `All question hints have been shown.${tryInput !== undefined ? ` Try running ${fmtWord(tryInput)} in Simulate` : ' Review each transition'} and check which state behaves differently from what you expect.`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, hintsShown, traceShown),
			...(tryInput !== undefined ? { tryInput } : {})
		};
	}

	// 2. Step-by-step trace walkthrough (via chip or keyword).
	if (
		failure.kind === 'wrong' &&
		(actionId === 'trace_step' || /\b(langkah|trace|jalur|komputasi|step)\b/i.test(lower))
	) {
		if (failure.trace.length > 0) {
			const idx = Math.min(traceShown, failure.trace.length - 1);
			const row = failure.trace[idx]!;
			const content = formatTraceStep(row, idx, failure.trace.length, isId);
			return {
				mode: 'offline',
				content,
				actions: buildChips(context, hintsShown, idx + 1),
				tryInput: failure.witness
			};
		}
		const content = isId
			? `Untuk ${fmtWord(failure.witness)}, mesinmu langsung berhenti di ${fmtStates(failure.endStates)} tanpa membaca simbol. Apakah state awal seharusnya menjadi state penerima?`
			: `For ${fmtWord(failure.witness)}, your machine stops immediately at ${fmtStates(failure.endStates)} with no symbols read. Should the start state be accepting?`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, hintsShown, traceShown),
			tryInput: failure.witness
		};
	}

	// 3. "Why did this fail?" diagnostic breakdown.
	if (actionId === 'why_failed' || /\b(kenapa|mengapa|why|salah|wrong|gagal|fail)\b/i.test(lower)) {
		if (failure.kind === 'structure') {
			const list = failure.issues.map((i) => i.text).join(' ');
			const q = structureQuestion(failure.issues[0]?.key ?? '', context);
			return {
				mode: 'offline',
				content: `${list} ${q}`,
				actions: buildChips(context, hintsShown, traceShown)
			};
		}
		const parts: string[] = [];
		if (failure.falseAccepts.length > 0) {
			const list = failure.falseAccepts.map(fmtWord).join(', ');
			parts.push(
				isId
					? `Mesinmu masih menerima string yang seharusnya ditolak: ${list}.`
					: `Your machine accepts strings it should reject: ${list}.`
			);
		}
		if (failure.falseRejects.length > 0) {
			const list = failure.falseRejects.map(fmtWord).join(', ');
			parts.push(
				isId
					? `Mesinmu masih menolak string yang seharusnya diterima: ${list}.`
					: `Your machine rejects strings it should accept: ${list}.`
			);
		}
		const q = isId
			? `Fokus pada ${fmtWord(failure.witness)}: pola apa yang membedakan string yang diterima dan ditolak?`
			: `Focus on ${fmtWord(failure.witness)}: what property separates the accepted strings from the rejected ones?`;
		return {
			mode: 'offline',
			content: `${parts.join(' ')} ${q}`.trim(),
			actions: buildChips(context, hintsShown, traceShown),
			tryInput: failure.witness
		};
	}

	// 4. Specific state name mentioned by the student.
	const mentioned = findMentionedState(context, userMessage);
	if (mentioned) {
		return {
			mode: 'offline',
			content: stateSummaryReply(context, mentioned),
			actions: buildChips(context, hintsShown, traceShown),
			...(tryInput !== undefined ? { tryInput } : {})
		};
	}

	// 5. Dead state / completeness / minimality keywords.
	if (/\b(dead|trap|lengkap|complete)\b/i.test(lower)) {
		const alpha = `{${context.alphabet.join(', ')}}`;
		const content = isId
			? `Pada DFSM lengkap atas ${alpha}, setiap state harus punya transisi untuk semua simbol. Jika sebuah string sudah pasti tidak bisa diterima, simbol mana yang perlu diarahkan ke dead state?`
			: `In a complete DFSM over ${alpha}, every state needs a transition for every symbol. Once a string can never be accepted, which transitions should lead to a dead state?`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, hintsShown, traceShown),
			...(tryInput !== undefined ? { tryInput } : {})
		};
	}
	if (/\b(minimal|ekuivalen|equivalent|gabung|merge)\b/i.test(lower)) {
		const statesList = fmtStates(context.machine.states);
		const content = isId
			? `Dari state ${statesList}, coba uji pasangan state dengan status penerimaan sama: apakah ada dua state yang selalu berpindah ke kelas yang sama untuk setiap simbol?`
			: `Among ${statesList}, check pairs with the same accepting status: do any two states always transition to the same class on every symbol?`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, hintsShown, traceShown),
			...(tryInput !== undefined ? { tryInput } : {})
		};
	}

	// 6. General Socratic reflection anchored on the concrete failure.
	if (failure.kind === 'structure') {
		const first = failure.issues[0];
		const q = structureQuestion(first?.key ?? '', context);
		const content = isId
			? `Ide bagus untuk dicek. Kembali ke masalah struktur (${first?.text ?? ''}): ${q}`
			: `Good thought to check. Back to the structure issue (${first?.text ?? ''}): ${q}`;
		return {
			mode: 'offline',
			content,
			actions: buildChips(context, hintsShown, traceShown)
		};
	}

	const w = fmtWord(failure.witness);
	const end = fmtStates(failure.endStates);
	const content = isId
		? `Coba uji dugaanmu pada ${w} yang berakhir di ${end}. Jika kamu mengikuti transisinya satu per satu, perubahan apa di state atau panah yang membuat ${w} punya hasil yang tepat tanpa merusak string lain?`
		: `Test that idea on ${w}, which ends at ${end}. Following its transitions one by one, which state or arrow change fixes ${w} without breaking other strings?`;
	return {
		mode: 'offline',
		content,
		actions: buildChips(context, hintsShown, traceShown),
		tryInput: failure.witness
	};
}
