// "Ekspor ke kode", the regex form: an expression in Rich's notation (what the engine's FSM → regex
// gives: `∪`, `*`, `+`, `ε`, `∅` and parentheses) written as a pattern that the regex libraries of
// TypeScript, Python, Rust and C++ all read the same way, with a small file around it.
//
// The pattern uses only what the four have in common: `(?:...)`, `|`, `*`, `+`, `?`, a character class
// and escaped characters. Before it is printed, the expression is tidied by the identities that hold
// for every language (`ε` drops out of a concatenation, `∅` out of a union, `(α∪ε)` becomes `α?`), so
// that a pattern never needs an empty group.
import type { MessageKey } from '#lib/i18n/id.ts';
import type { Language } from './codegen.ts';
import { camelName, snakeName } from './names.ts';

export type RegexNode =
	| { k: 'empty' }
	| { k: 'eps' }
	| { k: 'sym'; s: string }
	| { k: 'alt'; xs: RegexNode[] }
	| { k: 'cat'; xs: RegexNode[] }
	| { k: 'star'; x: RegexNode }
	| { k: 'plus'; x: RegexNode }
	| { k: 'opt'; x: RegexNode };

const EMPTY: RegexNode = { k: 'empty' };
const EPS: RegexNode = { k: 'eps' };
const OPERATORS = new Set(['(', ')', '*', '+', '∪', 'ε', '∅']);

/** Why an alphabet cannot be written as a pattern: its symbols must be single, non-operator characters. */
export function regexAlphabetRefusal(alphabet: readonly string[]): MessageKey | null {
	if (alphabet.some((s) => [...s].length !== 1)) return 'export.reason_regex_long_symbols';
	if (alphabet.some((s) => OPERATORS.has(s) || /\s/u.test(s)))
		return 'export.reason_regex_operators';
	return null;
}

/** Reads an expression in Rich's notation (one character per symbol). Null if it is not one. */
export function parseRegex(text: string): RegexNode | null {
	const chars = [...text].filter((c) => !/\s/u.test(c));
	let at = 0;
	const peek = () => chars[at];
	function alt(): RegexNode | null {
		const xs: RegexNode[] = [];
		for (;;) {
			const x = cat();
			if (x === null) return null;
			xs.push(x);
			if (peek() !== '∪') break;
			at++;
		}
		return xs.length === 1 ? xs[0]! : { k: 'alt', xs };
	}
	function cat(): RegexNode | null {
		const xs: RegexNode[] = [];
		while (at < chars.length && peek() !== '∪' && peek() !== ')') {
			const x = post();
			if (x === null) return null;
			xs.push(x);
		}
		return xs.length === 0 ? EPS : xs.length === 1 ? xs[0]! : { k: 'cat', xs };
	}
	function post(): RegexNode | null {
		let x = atom();
		while (x !== null && (peek() === '*' || peek() === '+')) {
			x = { k: chars[at++] === '*' ? 'star' : 'plus', x };
		}
		return x;
	}
	function atom(): RegexNode | null {
		const c = chars[at++];
		if (c === undefined || c === '*' || c === '+') return null;
		if (c === 'ε') return EPS;
		if (c === '∅') return EMPTY;
		if (c === '(') {
			const x = alt();
			if (x === null || chars[at++] !== ')') return null;
			return x;
		}
		return { k: 'sym', s: c };
	}
	const tree = alt();
	return tree !== null && at === chars.length ? tree : null;
}

/** A key that is the same for two nodes that are written the same. */
const keyOf = (node: RegexNode): string => JSON.stringify(node);

/** The expression tidied by identities that keep its language (see the top of the file). */
export function tidy(node: RegexNode): RegexNode {
	switch (node.k) {
		case 'empty':
		case 'eps':
		case 'sym':
			return node;
		case 'alt': {
			let optional = false;
			const seen = new Set<string>();
			const xs: RegexNode[] = [];
			const add = (x: RegexNode) => {
				if (x.k === 'empty') return;
				if (x.k === 'eps') return void (optional = true);
				if (x.k === 'opt') {
					optional = true;
					return add(x.x);
				}
				if (x.k === 'alt') return x.xs.forEach(add);
				const key = keyOf(x);
				if (!seen.has(key)) {
					seen.add(key);
					xs.push(x);
				}
			};
			node.xs.map(tidy).forEach(add);
			const body: RegexNode =
				xs.length === 0 ? (optional ? EPS : EMPTY) : xs.length === 1 ? xs[0]! : { k: 'alt', xs };
			if (!optional || body.k === 'eps') return body;
			// (α*)? and (α+)? are α*.
			if (body.k === 'star') return body;
			if (body.k === 'plus') return { k: 'star', x: body.x };
			return { k: 'opt', x: body };
		}
		case 'cat': {
			const xs: RegexNode[] = [];
			for (const x of node.xs.map(tidy)) {
				if (x.k === 'empty') return EMPTY;
				if (x.k === 'eps') continue;
				if (x.k === 'cat') xs.push(...x.xs);
				else xs.push(x);
			}
			return xs.length === 0 ? EPS : xs.length === 1 ? xs[0]! : { k: 'cat', xs };
		}
		case 'star':
		case 'plus': {
			let x = tidy(node.x);
			if (x.k === 'empty') return node.k === 'star' ? EPS : EMPTY;
			if (x.k === 'eps') return EPS;
			// (α*)*, (α+)*, (α?)* and (α?)+ are all α*; (α+)+ is α+.
			if (x.k === 'star' || x.k === 'opt') return { k: 'star', x: x.x };
			if (x.k === 'plus') {
				if (node.k === 'plus') return x;
				x = x.x;
			}
			return { k: node.k, x };
		}
		case 'opt': {
			const x = tidy(node.x);
			return tidy({ k: 'alt', xs: [x, EPS] });
		}
	}
}

/** The characters that mean something in a pattern, escaped with a backslash (outside a class). */
const SPECIAL = new Set(['\\', '^', '$', '.', '|', '?', '*', '+', '(', ')', '[', ']', '{', '}']);
/** The characters that mean something inside a class. */
const CLASS_SPECIAL = new Set(['\\', ']', '[', '^', '-']);

const escape = (c: string) => (SPECIAL.has(c) ? `\\${c}` : c);
const escapeInClass = (c: string) => (CLASS_SPECIAL.has(c) ? `\\${c}` : c);

// A symbol has no space and no control character (the rules of the engine): printable ASCII is all
// the ASCII that a symbol can be.
/** Text that a postfix operator can follow directly: one ASCII character, or an escape of one. */
const isAtomText = (text: string) => /^\\?[!-~]$/u.test(text);
const ascii = (c: string) => /^[!-~]$/u.test(c);

/**
 * The pattern of a tidied expression, without anchors; null for `∅` (no string matches). Non-ASCII
 * characters are grouped before an operator, so a library that reads bytes (C++) repeats the whole
 * character.
 */
export function toPattern(node: RegexNode): string | null {
	if (node.k === 'empty') return null;
	// `level`: 0 union, 1 concatenation, 2 an operand of a postfix operator.
	function write(n: RegexNode, level: number): string {
		switch (n.k) {
			case 'empty':
				// Only the whole expression can be ∅ after `tidy`; a class that matches nothing is safe anyway.
				return '[^\\s\\S]';
			case 'eps':
				return '';
			case 'sym': {
				const text = escape(n.s);
				return level === 2 && !isAtomText(text) ? `(?:${text})` : text;
			}
			case 'alt': {
				// A class of ASCII characters only: a library that reads bytes (C++) would split another.
				if (n.xs.every((x) => x.k === 'sym' && ascii(x.s))) {
					return `[${n.xs.map((x) => escapeInClass((x as { s: string }).s)).join('')}]`;
				}
				const text = n.xs.map((x) => write(x, 0)).join('|');
				return level > 0 ? `(?:${text})` : text;
			}
			case 'cat': {
				const text = n.xs.map((x) => write(x, 1)).join('');
				return level === 2 ? `(?:${text})` : text;
			}
			case 'star':
			case 'plus':
			case 'opt':
				return write(n.x, 2) + (n.k === 'star' ? '*' : n.k === 'plus' ? '+' : '?');
		}
	}
	return write(node, 0);
}

/** The sentences of the comments: `export.code.<word>` in the messages. */
export type RegexWord =
	| 'regex_header'
	| 'link'
	| 'regex_formal'
	| 'regex_backtracking'
	| 'regex_linear'
	| 'regex_crate'
	| 'regex_empty';
export type RegexWords = (word: RegexWord, params?: Record<string, string | number>) => string;

export interface RegexFileInput {
	title: string;
	/** The expression in Rich's notation, as the engine gave it. */
	formal: string;
	/** The pattern of `toPattern`, or null when the language is empty. */
	pattern: string | null;
	link?: string | null;
}

/** A raw string of Rust that holds `text`: as many `#` as it needs. */
function rustRaw(text: string): string {
	let hashes = '';
	while (text.includes(`"${hashes}`)) hashes += '#';
	return `r${hashes}"${text}"${hashes}`;
}

/** A Python string that holds `text` exactly (a raw string cannot hold every text). */
const pythonString = (text: string) => (text.includes('"') ? JSON.stringify(text) : `r"${text}"`);

/** A raw string of C++ with a delimiter that the text does not contain. */
function cppRaw(text: string): string {
	let delimiter = 're';
	for (let n = 2; text.includes(`)${delimiter}"`); n++) delimiter = `re${n}`;
	return `R"${delimiter}(${text})${delimiter}"`;
}

/** The file of a pattern in `language`. */
export function regexFile(
	language: Language,
	input: RegexFileInput,
	words: RegexWords
): { name: string; code: string } {
	const { pattern } = input;
	const notes = [words('regex_header', { title: input.title || '—' })];
	if (input.link) notes.push(`${words('link')} ${input.link}`);
	notes.push(`${words('regex_formal')} ${input.formal}`);
	if (pattern === null) notes.push(words('regex_empty'));
	else if (language === 'rust') notes.push(words('regex_linear'), words('regex_crate'));
	else notes.push(words('regex_backtracking'));
	const out: string[] = [];
	switch (language) {
		case 'ts': {
			out.push(...notes.map((l) => `// ${l}`), '');
			if (pattern === null) {
				out.push('export function matches(_input: string): boolean {', '\treturn false;', '}');
			} else {
				// In a literal, a slash ends the pattern: it is escaped (the RegExp is the same).
				const body = pattern === '' ? '' : `(?:${pattern.replaceAll('/', '\\/')})`;
				out.push(`export const PATTERN = /^${body}$/u;`, '');
				out.push(
					'export function matches(input: string): boolean {',
					'\treturn PATTERN.test(input);',
					'}'
				);
			}
			return { name: `${camelName(input.title)}Pattern.ts`, code: out.join('\n') + '\n' };
		}
		case 'python': {
			out.push(...notes.map((l) => `# ${l}`));
			if (pattern === null) {
				out.push('', '', 'def matches(text: str) -> bool:', '    return False');
			} else {
				out.push('import re', '', `PATTERN = re.compile(${pythonString(pattern)})`, '', '');
				out.push(
					'def matches(text: str) -> bool:',
					'    return PATTERN.fullmatch(text) is not None'
				);
			}
			return { name: `${snakeName(input.title)}_pattern.py`, code: out.join('\n') + '\n' };
		}
		case 'rust': {
			out.push(...notes.map((l) => `//! ${l}`), '');
			if (pattern === null) {
				out.push('pub fn matches(_input: &str) -> bool {', '    false', '}');
			} else {
				out.push('use std::sync::LazyLock;', '', 'use regex::Regex;', '');
				out.push('static PATTERN: LazyLock<Regex> =');
				const anchored = pattern === '' ? '^$' : `^(?:${pattern})$`;
				out.push(
					`    LazyLock::new(|| Regex::new(${rustRaw(anchored)}).expect("valid pattern"));`,
					''
				);
				out.push('pub fn matches(input: &str) -> bool {', '    PATTERN.is_match(input)', '}');
			}
			return { name: `${snakeName(input.title)}_pattern.rs`, code: out.join('\n') + '\n' };
		}
		case 'cpp': {
			const space = `${snakeName(input.title)}_pattern`;
			out.push(
				'/*',
				...notes.map((l) => ` * ${l.replaceAll('*/', '* /')}`),
				' */',
				'#pragma once',
				''
			);
			if (pattern === null) {
				out.push('#include <string_view>', '', `namespace ${space} {`, '');
				out.push('inline bool matches(std::string_view) { return false; }');
			} else {
				out.push('#include <regex>', '#include <string>', '', `namespace ${space} {`, '');
				out.push(`inline const std::regex kPattern(${cppRaw(pattern)});`, '');
				out.push('inline bool matches(const std::string& input) {');
				out.push('    return std::regex_match(input, kPattern);');
				out.push('}');
			}
			out.push('', `}  // namespace ${space}`);
			return { name: `${space}.hpp`, code: out.join('\n') + '\n' };
		}
	}
}

/** The pattern as a RegExp of this page, for the try-out (the same pattern the TypeScript file holds). */
export function patternRegExp(pattern: string | null): RegExp | null {
	if (pattern === null) return null;
	try {
		return new RegExp(`^(?:${pattern})$`, 'u');
	} catch {
		return null;
	}
}
