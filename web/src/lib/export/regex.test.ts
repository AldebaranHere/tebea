import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './codegen.ts';
import {
	parseRegex,
	patternRegExp,
	regexAlphabetRefusal,
	regexFile,
	tidy,
	toPattern
} from './regex.ts';
import type { RegexNode } from './regex.ts';
import { allWords, words } from './testing.ts';

/** The positions where a match of `node` that starts at `from` can end: the meaning of the expression. */
function ends(node: RegexNode, text: string[], from: number): Set<number> {
	switch (node.k) {
		case 'empty':
			return new Set();
		case 'eps':
			return new Set([from]);
		case 'sym':
			return text[from] === node.s ? new Set([from + 1]) : new Set();
		case 'alt':
			return new Set(node.xs.flatMap((x) => [...ends(x, text, from)]));
		case 'cat':
			return node.xs.reduce(
				(at, x) => new Set([...at].flatMap((i) => [...ends(x, text, i)])),
				new Set([from])
			);
		case 'opt':
			return new Set([from, ...ends(node.x, text, from)]);
		case 'star':
		case 'plus': {
			const reached = new Set(node.k === 'star' ? [from] : []);
			let frontier = [...ends(node.x, text, from)];
			while (frontier.length > 0) {
				const next: number[] = [];
				for (const i of frontier) {
					if (reached.has(i)) continue;
					reached.add(i);
					next.push(...ends(node.x, text, i));
				}
				frontier = next;
			}
			return reached;
		}
	}
}

const means = (node: RegexNode, word: string[]) => ends(node, word, 0).has(word.length);

const EXPRESSIONS = [
	'(a∪b)*abb',
	'a*b*a*',
	'(ab∪ba)+',
	'ε',
	'∅',
	'(a∪ε)(b∪ε)',
	'(a∪∅)b*',
	'((a*)*∪ε)+b',
	'(a∪b∪ε)*',
	'a(ε∪b(a∪b)*)',
	'(aa∪ab∪ba∪bb)*',
	'∅*',
	'a∅∪b'
];

describe('parseRegex', () => {
	it('reads Rich notation with the usual precedence', () => {
		expect(parseRegex('ab∪c*')).toEqual({
			k: 'alt',
			xs: [
				{
					k: 'cat',
					xs: [
						{ k: 'sym', s: 'a' },
						{ k: 'sym', s: 'b' }
					]
				},
				{ k: 'star', x: { k: 'sym', s: 'c' } }
			]
		});
	});

	it('refuses text that is not an expression', () => {
		expect(parseRegex('(ab')).toBeNull();
		expect(parseRegex('*a')).toBeNull();
		expect(parseRegex('a)')).toBeNull();
	});
});

describe('toPattern', () => {
	it.each(EXPRESSIONS)('matches exactly the strings of %s', (text) => {
		const tree = parseRegex(text)!;
		const tidied = tidy(tree);
		const regexp = patternRegExp(toPattern(tidied));
		for (const word of allWords(['a', 'b'], 7)) {
			const expected = means(tree, word);
			expect(means(tidied, word)).toBe(expected);
			expect(regexp?.test(word.join('')) ?? false).toBe(expected);
		}
	});

	it('writes readable patterns', () => {
		const pattern = (text: string) => toPattern(tidy(parseRegex(text)!));
		expect(pattern('(a∪b)*abb')).toBe('[ab]*abb');
		expect(pattern('(a∪ε)b')).toBe('a?b');
		expect(pattern('(ab∪ε)*')).toBe('(?:ab)*');
		expect(pattern('ε')).toBe('');
		expect(pattern('∅')).toBeNull();
	});

	it('escapes the characters that mean something in a pattern', () => {
		const tree = tidy(parseRegex('(.∪$)*[')!);
		const regexp = patternRegExp(toPattern(tree))!;
		expect(regexp.test('.$.[')).toBe(true);
		expect(regexp.test('x[')).toBe(false);
	});

	it('groups a non-ASCII character before an operator', () => {
		expect(toPattern(tidy(parseRegex('é*(é∪a)')!))).toBe('(?:é)*(?:é|a)');
	});
});

describe('regexAlphabetRefusal', () => {
	it('takes one-character symbols only, and no operator', () => {
		expect(regexAlphabetRefusal(['a', 'b'])).toBeNull();
		expect(regexAlphabetRefusal(['num', 'b'])).toBe('export.reason_regex_long_symbols');
		expect(regexAlphabetRefusal(['a', '*'])).toBe('export.reason_regex_operators');
	});
});

describe('regexFile', () => {
	it.each(LANGUAGES)('anchors the whole string (%s)', (language) => {
		const { code } = regexFile(
			language,
			{ title: 'Abb', formal: '(a∪b)*abb', pattern: '[ab]*abb' },
			words
		);
		const anchoredOrFull =
			code.includes('^(?:[ab]*abb)$') || code.includes('fullmatch') || code.includes('regex_match');
		expect(anchoredOrFull).toBe(true);
	});

	it('escapes a slash in a TypeScript literal, and picks raw-string delimiters that fit', () => {
		expect(regexFile('ts', { title: '', formal: '', pattern: 'a/b' }, words).code).toContain(
			'/^(?:a\\/b)$/u'
		);
		expect(regexFile('rust', { title: '', formal: '', pattern: 'a"b' }, words).code).toContain(
			'r#"^(?:a"b)$"#'
		);
		expect(regexFile('cpp', { title: '', formal: '', pattern: 'a)re"' }, words).code).toContain(
			'R"re2(a)re")re2"'
		);
		expect(regexFile('python', { title: '', formal: '', pattern: 'a"b' }, words).code).toContain(
			'"a\\"b"'
		);
	});

	it.each(LANGUAGES)(
		'writes a function that matches nothing for the empty language (%s)',
		(language) => {
			const { code } = regexFile(language, { title: '', formal: '∅', pattern: null }, words);
			expect(code).toMatch(/false|False/u);
		}
	);
});
