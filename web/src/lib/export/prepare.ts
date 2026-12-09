// The way from the diagram to code, the part of "Ekspor ke kode" that calls the engine. Code is written
// only from a DFSM, so an NDFSM is determinized first (subset construction); on request the DFSM is
// minimized; and the regex form asks the engine for FSM → regex (state elimination) and then for the
// shortest form of that expression. Each stage is one engine call, the same calls as the Konversi tab,
// so the code is built from machines that the engine has checked.
import type { MessageKey } from '#lib/i18n/id.ts';
import { namesOf, resultDocument, runConversion } from '../editor/conversion.ts';
import type { ConvertEngine } from '../editor/conversion.ts';
import type { MachineDocument } from '../editor/document.ts';
import { runFsmToRegex } from '../editor/regex-conversion.ts';
import type { RegexEngine } from '../editor/regex-conversion.ts';
import { runSimplify } from '../editor/regex-simplify.ts';
import type { SimplifyEngine } from '../editor/regex-simplify.ts';
import { modelOf } from './model.ts';
import type { ExportModel } from './model.ts';

/** The stages that the machine went through on its way to code. */
export type Stage = 'determinize' | 'minimize';

export type Prepared =
	| { ok: true; model: ExportModel; doc: MachineDocument; stages: Stage[] }
	| { ok: false; key: MessageKey };

/**
 * The DFSM to write as code: `doc` itself, or what the engine made of it. `deadName` names the state
 * that a subset construction adds for the empty set. A call that fails (a crash, a timeout) throws.
 */
export async function prepareMachine(
	engine: ConvertEngine,
	doc: MachineDocument,
	options: { minimize: boolean; deadName: string }
): Promise<Prepared> {
	const early = modelOf({ ...doc, kind: 'dfsm' });
	// The reasons that no stage can fix (no state, no start, no alphabet) are given at once.
	if (!early.ok && early.key !== 'export.reason_needs_dfsm') return early;
	let current = doc;
	const stages: Stage[] = [];
	const ops: Stage[] = [
		...(doc.kind === 'ndfsm' ? (['determinize'] as const) : []),
		...(options.minimize ? (['minimize'] as const) : [])
	];
	for (const op of ops) {
		const outcome = await runConversion(engine, current, op);
		if (outcome.kind === 'stopped') return { ok: false, key: 'export.stopped' };
		if (outcome.kind === 'refused') return { ok: false, key: outcome.key };
		const names = namesOf(outcome.run, options.deadName);
		current = resultDocument(outcome.run, names, null, outcome.run.final, doc.title);
		stages.push(op);
	}
	const outcome = modelOf(current);
	return outcome.ok ? { ok: true, model: outcome.model, doc: current, stages } : outcome;
}

export type PreparedRegex = { ok: true; formal: string } | { ok: false; key: MessageKey };

/** The expression of a DFSM in Rich's notation, as short as the engine can make it. */
export async function prepareRegex(
	engine: RegexEngine & SimplifyEngine,
	doc: MachineDocument
): Promise<PreparedRegex> {
	const outcome = await runFsmToRegex(engine, doc);
	if (outcome.kind === 'stopped') return { ok: false, key: 'export.stopped' };
	if (outcome.kind === 'refused') return { ok: false, key: outcome.key };
	const formal = outcome.run.regex;
	// A shorter form is a nicety: when the engine cannot give one, the first expression is kept.
	const simpler = await runSimplify(engine, formal, 'machine').catch(() => null);
	return {
		ok: true,
		formal:
			simpler?.kind === 'finished' && simpler.run.regex.length <= formal.length
				? simpler.run.regex
				: formal
	};
}
