// Machines and helpers for the tests of the code export.
import ts from 'typescript';
import { documentFrom } from '../editor/diagram/samples.ts';
import type { Words } from './codegen.ts';
import type { RegexWords } from './regex.ts';

/** The words of the comments, as their keys: the tests read the structure, not the sentences. */
export const words: Words & RegexWords = (word, params) =>
	params ? `${word} ${JSON.stringify(params)}` : word;

/** Every string over `alphabet` of length 0 to `max`, as lists of symbols. */
export function allWords(alphabet: readonly string[], max: number): string[][] {
	const out: string[][] = [[]];
	let level: string[][] = [[]];
	for (let n = 1; n <= max; n++) {
		level = level.flatMap((w) => alphabet.map((s) => [...w, s]));
		out.push(...level);
	}
	return out;
}

/** The TypeScript errors of a file, checked with the strict options of the project. */
export function typeErrors(code: string): string[] {
	const name = '/generated.ts';
	const options: ts.CompilerOptions = {
		strict: true,
		noImplicitReturns: true,
		noUnusedLocals: true,
		noUnusedParameters: true,
		exactOptionalPropertyTypes: true,
		noUncheckedIndexedAccess: true,
		target: ts.ScriptTarget.ES2022,
		module: ts.ModuleKind.ESNext,
		lib: ['lib.es2022.d.ts'],
		noEmit: true
	};
	const host = ts.createCompilerHost(options);
	const read = host.getSourceFile.bind(host);
	host.getSourceFile = (file, version, ...rest) =>
		file === name ? ts.createSourceFile(file, code, version) : read(file, version, ...rest);
	host.fileExists = (
		(exists) => (file: string) =>
			file === name || exists(file)
	)(host.fileExists);
	const program = ts.createProgram([name], options, host);
	return ts
		.getPreEmitDiagnostics(program)
		.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

/** Runs a generated TypeScript file and returns its exports. */
export function load(code: string): Record<string, (...args: never[]) => unknown> {
	const js = ts.transpileModule(code, {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
	}).outputText;
	const exports: Record<string, (...args: never[]) => unknown> = {};
	new Function('exports', js)(exports);
	return exports;
}

/** Strings that end with 01 (complete). */
export const endsWith01 = () =>
	documentFrom({
		title: 'Berakhiran 01',
		alphabet: ['0', '1'],
		states: [
			[0, 0, 'q0'],
			[0, 0, 'q1'],
			[0, 0, 'q2']
		],
		start: 0,
		accepting: [2],
		transitions: [
			[0, '1', 0],
			[0, '0', 1],
			[1, '0', 1],
			[1, '1', 2],
			[2, '0', 1],
			[2, '1', 0]
		]
	});

/** The checkout of the pitch: missing transitions, names that are not identifiers, symbols of words. */
export const checkout = () =>
	documentFrom({
		title: 'Payment flow',
		alphabet: ['SUBMIT', 'PAY_SUCCESS', 'TIMEOUT', 'RETRY'],
		states: [
			[0, 0, 'Idle'],
			[0, 0, 'Pending'],
			[0, 0, 'Paid'],
			[0, 0, 'Expired']
		],
		start: 0,
		accepting: [2],
		transitions: [
			[0, 'SUBMIT', 1],
			[1, 'PAY_SUCCESS', 2],
			[1, 'TIMEOUT', 3],
			[3, 'RETRY', 1]
		]
	});

/** Awkward names and symbols: quotes, braces, a backslash, a non-ASCII letter and an emoji. */
export const awkward = () =>
	documentFrom({
		title: 'Nama "aneh" \\ */',
		alphabet: ['"', '\\', 'é', '😀', "'"],
		states: [
			[0, 0, '{q0, q1}'],
			[0, 0, '0'],
			[0, 0, 'Self'],
			[0, 0, '*/']
		],
		start: 0,
		accepting: [1, 3],
		transitions: [
			[0, '"', 1],
			[0, '\\', 2],
			[0, 'é', 3],
			[1, '😀', 0],
			[1, "'", 1],
			[2, '"', 2],
			[3, 'é', 3]
		]
	});
