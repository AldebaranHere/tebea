// TM-M2b AC2 and AC3: the Turing files against the real engine, and who is asked to open them.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import init, * as wasm from '../engine/tm-wasm/engine_tm_wasm.js';
import { createSyncTmEngine } from '../engine/tm-handlers.ts';
import { tmDocumentsEqual, toEngineTm } from '../editor/tm-document.ts';
import type { TmDocument } from '../editor/tm-document.ts';
import { aToBSample, sameEndsSample, successorSample } from '../editor/tm-samples.ts';
import { FILE_BYTE_LIMIT } from './open-file.ts';
import type { ImportFile } from './open-file.ts';
import { isPdaFile } from './pda-files.ts';
import { isTmFile, openTmFile, tmJffFile, tmJsonFile } from './tm-files.ts';

let sync: ReturnType<typeof createSyncTmEngine>;

beforeAll(async () => {
	const bytes = readFileSync(new URL('../engine/tm-wasm/engine_tm_wasm_bg.wasm', import.meta.url));
	await init({ module_or_path: bytes });
	sync = createSyncTmEngine(wasm);
});

const engine = {
	importTmJff: async (xml: string) => sync.importTmJff(xml),
	exportTmJff: async (...args: Parameters<typeof sync.exportTmJff>) => sync.exportTmJff(...args)
};

const file = (name: string, text: string): ImportFile => ({
	name,
	size: new TextEncoder().encode(text).length,
	text: async () => text
});

/** Whether the machine accepts, and what it leaves, for each input. */
function verdicts(doc: TmDocument, inputs: string[]) {
	return inputs.map((input) => {
		const answer = sync.simulateTm(toEngineTm(doc), input);
		if (!answer.ok) throw new Error(answer.error.key);
		const accepted = answer.value.outcome === 'accepted';
		return [input, accepted, accepted ? answer.value.output.join('') : ''];
	});
}

describe('Turing files', () => {
	it('gives the same machine back from a JSON download', async () => {
		for (const sample of [aToBSample, sameEndsSample, successorSample]) {
			const doc = sample();
			const text = tmJsonFile(doc);
			const target = file('m.json', text);
			expect(await isTmFile(target)).toBe(true);
			expect(await isPdaFile(target)).toBe(false);
			const opened = await openTmFile(target, engine);
			expect(opened.ok && tmDocumentsEqual(opened.value.doc, doc)).toBe(true);
		}
	});

	it('gives the same verdicts and output back from a .jff download', async () => {
		const cases: [() => TmDocument, string[]][] = [
			[aToBSample, ['', 'a', 'ab', 'bba']],
			[sameEndsSample, ['', 'a', 'aba', 'bab', 'ab', 'abb', 'baa']],
			[successorSample, ['', '1', '11']]
		];
		for (const [sample, inputs] of cases) {
			const doc = sample();
			const written = await tmJffFile(engine, doc);
			if (!written.ok) throw new Error(written.error.key);
			const target = file('Mesin.jff', written.value.xml);
			expect(await isTmFile(target)).toBe(true);
			const opened = await openTmFile(target, engine);
			if (!opened.ok) throw new Error(opened.error.key);
			expect(opened.value.doc.title).toBe('Mesin');
			expect(opened.value.notes.map((n) => n.key)).toContain('tm.jff_alphabets_merged');
			expect(verdicts(opened.value.doc, inputs)).toEqual(verdicts(doc, inputs));
		}
	});

	it('notes what a .jff cannot keep', async () => {
		const written = await tmJffFile(engine, sameEndsSample());
		expect(written.ok && written.value.notes.map((n) => n.key).sort()).toEqual([
			'tm.jff_added_start',
			'tm.jff_reject_states'
		]);
	});

	it('refuses building blocks with their own message and does not claim other files', async () => {
		const blocks = file('b.jff', '<structure><type>turingbb</type><automaton/></structure>');
		expect(await isTmFile(blocks)).toBe(true);
		expect(await openTmFile(blocks, engine)).toMatchObject({
			ok: false,
			error: { key: 'tm.jff_blocks_unsupported' }
		});
		expect(await isTmFile(file('f.jff', '<structure><type>fa</type></structure>'))).toBe(false);
		expect(
			await isTmFile({ name: 'x.json', size: FILE_BYTE_LIMIT + 1, text: async () => '' })
		).toBe(false);
	});
});
