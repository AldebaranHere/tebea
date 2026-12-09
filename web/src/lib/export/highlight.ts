// The colors of the code in the "Ekspor ke kode" dialog. A small tokenizer, written for the code that
// codegen.ts and regex.ts write (it is not a general parser): comments, strings, numbers, keywords,
// type names and function names. No library: the four languages need a few dozen words, and a
// highlighter package would cost more than the whole dialog.
import type { Language } from './codegen.ts';

export type TokenKind = 'plain' | 'comment' | 'string' | 'number' | 'keyword' | 'type' | 'function';
export interface Token {
	kind: TokenKind;
	text: string;
}

const KEYWORDS: Record<Language, ReadonlySet<string>> = {
	ts: new Set(
		'export type const let function return switch case if for of in new null true false is import from'.split(
			' '
		)
	),
	rust: new Set(
		'pub enum impl const fn match matches let mut for in if else return use mod self Self super static true false Some None'.split(
			' '
		)
	),
	python: new Set(
		'from import def return for in if not is None True False and or assert print'.split(' ')
	),
	cpp: new Set(
		'namespace enum class inline constexpr const return switch case default if for static_assert true false auto char bool'.split(
			' '
		)
	)
};

/** Comments of a line: `//` (and `#` in Python). C++ block comments are read as whole lines. */
const LINE_COMMENT: Record<Language, RegExp> = {
	ts: /^\/\/.*/u,
	rust: /^\/\/.*/u,
	python: /^#.*/u,
	cpp: /^\/\/.*/u
};

/** One line in tokens. `inBlock` says that a C++ block comment is open at the start of the line. */
function line(
	text: string,
	language: Language,
	inBlock: boolean
): { tokens: Token[]; inBlock: boolean } {
	const tokens: Token[] = [];
	const push = (kind: TokenKind, part: string) => {
		const last = tokens[tokens.length - 1];
		if (last && last.kind === kind) last.text += part;
		else tokens.push({ kind, text: part });
	};
	let at = 0;
	if (inBlock) {
		const end = text.indexOf('*/');
		if (end === -1) return { tokens: [{ kind: 'comment', text }], inBlock: true };
		push('comment', text.slice(0, end + 2));
		at = end + 2;
	}
	const keywords = KEYWORDS[language];
	while (at < text.length) {
		const rest = text.slice(at);
		const comment = LINE_COMMENT[language].exec(rest);
		if (comment) {
			push('comment', comment[0]);
			break;
		}
		if (rest.startsWith('/*')) {
			const end = rest.indexOf('*/', 2);
			if (end === -1) {
				push('comment', rest);
				return { tokens, inBlock: true };
			}
			push('comment', rest.slice(0, end + 2));
			at += end + 2;
			continue;
		}
		// C++ preprocessor lines.
		if (language === 'cpp' && rest.startsWith('#')) {
			push('keyword', rest);
			break;
		}
		const string = /^(?:r#*"|R"[^(]*\(|r"|""")/u.test(rest)
			? rawString(rest)
			: /^"(?:[^"\\]|\\.)*"?/u.exec(rest)?.[0];
		if (string) {
			push('string', string);
			at += string.length;
			continue;
		}
		// A char literal ('a', '\'') but not a Rust lifetime ('static, 'a).
		const char = /^'(?:\\.|[^'\\])'/u.exec(rest)?.[0];
		if (char) {
			push('string', char);
			at += char.length;
			continue;
		}
		// A regex literal of TypeScript, after `=`.
		if (language === 'ts' && rest.startsWith('/^') && /=\s*$/u.test(text.slice(0, at))) {
			const literal = /^\/(?:[^/\\]|\\.)*\/[a-z]*/u.exec(rest)?.[0];
			if (literal) {
				push('string', literal);
				at += literal.length;
				continue;
			}
		}
		const number = /^\d+\b/u.exec(rest)?.[0];
		if (number) {
			push('number', number);
			at += number.length;
			continue;
		}
		const word = /^[A-Za-z_][A-Za-z0-9_]*!?/u.exec(rest)?.[0];
		if (word) {
			const after = rest.slice(word.length);
			const kind: TokenKind = keywords.has(word.replace(/!$/u, ''))
				? 'keyword'
				: word.endsWith('!') || /^\s*\(/u.test(after)
					? 'function'
					: /^[A-Z]/u.test(word)
						? 'type'
						: 'plain';
			push(kind, word);
			at += word.length;
			continue;
		}
		push('plain', rest[0]!);
		at += rest[0]!.length;
	}
	return { tokens, inBlock: false };
}

/** A raw string of Rust (`r#"..."#`), Python (`r"..."`, `"""..."""`) or C++ (`R"re(...)re"`). */
function rawString(rest: string): string {
	if (rest.startsWith('"""')) {
		const end = rest.indexOf('"""', 3);
		return end === -1 ? rest : rest.slice(0, end + 3);
	}
	const cpp = /^R"([^(]*)\(/u.exec(rest);
	if (cpp) {
		const close = `)${cpp[1]}"`;
		const end = rest.indexOf(close, cpp[0].length);
		return end === -1 ? rest : rest.slice(0, end + close.length);
	}
	const hashes = /^r(#*)"/u.exec(rest)![1]!;
	const close = `"${hashes}`;
	const end = rest.indexOf(close, hashes.length + 2);
	return end === -1 ? rest : rest.slice(0, end + close.length);
}

/** The code in lines of tokens. */
export function highlight(code: string, language: Language): Token[][] {
	let inBlock = false;
	return code.split('\n').map((text) => {
		const result = line(text, language, inBlock);
		inBlock = result.inBlock;
		return result.tokens;
	});
}
