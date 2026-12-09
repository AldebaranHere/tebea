// Names for generated code: the names of states and symbols as identifiers, and the name of a file or
// a module from the title. A name of the diagram can hold anything (`{q0, q1}`, `Bayar!`, `0`), so the
// identifiers keep only the ASCII letters and digits of it, and a name that is taken gets a number.

/** The words of the identifiers that the languages keep for themselves (lower and Pascal case). */
const RESERVED = new Set([
	// Rust
	'as',
	'async',
	'await',
	'break',
	'const',
	'continue',
	'crate',
	'dyn',
	'else',
	'enum',
	'extern',
	'false',
	'fn',
	'for',
	'if',
	'impl',
	'in',
	'let',
	'loop',
	'match',
	'mod',
	'move',
	'mut',
	'pub',
	'ref',
	'return',
	'self',
	'Self',
	'static',
	'struct',
	'super',
	'trait',
	'true',
	'type',
	'unsafe',
	'use',
	'where',
	'while',
	'abstract',
	'become',
	'box',
	'do',
	'final',
	'macro',
	'override',
	'priv',
	'typeof',
	'unsized',
	'virtual',
	'yield',
	'try',
	'gen',
	// C++
	'auto',
	'bool',
	'case',
	'catch',
	'char',
	'class',
	'default',
	'delete',
	'double',
	'explicit',
	'export',
	'float',
	'friend',
	'goto',
	'inline',
	'int',
	'long',
	'namespace',
	'new',
	'operator',
	'private',
	'protected',
	'public',
	'register',
	'short',
	'signed',
	'sizeof',
	'std',
	'switch',
	'template',
	'this',
	'throw',
	'typedef',
	'typename',
	'union',
	'unsigned',
	'using',
	'void',
	'volatile',
	'and',
	'or',
	'not',
	'xor',
	// Python
	'assert',
	'def',
	'del',
	'elif',
	'except',
	'from',
	'global',
	'import',
	'is',
	'lambda',
	'nonlocal',
	'pass',
	'raise',
	'with',
	'None',
	'True',
	'False'
]);

const words = (text: string): string[] => text.split(/[^A-Za-z0-9]+/u).filter((w) => w !== '');

/** Makes a name unique in `used` by adding 2, 3, ... and records it. */
function claim(name: string, used: Set<string>): string {
	let found = name;
	for (let n = 2; used.has(found) || RESERVED.has(found); n++) found = `${name}${n}`;
	used.add(found);
	return found;
}

/** `pay success` and `PAY SUCCESS` → `PaySuccess`; a word in capitals is read as a word, not letters. */
const pascal = (parts: string[]) =>
	parts
		.map((w) =>
			/^[A-Z][A-Z0-9]+$/u.test(w) && /[A-Z]{2}/u.test(w)
				? w.charAt(0) + w.slice(1).toLowerCase()
				: w
		)
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join('');

/**
 * Pascal-case identifiers for the states (`q0` → `Q0`, `{q0, q1}` → `Q0Q1`, `0` → `S0`). A name with
 * no ASCII letter or digit becomes `S` and its position.
 */
export function stateIdents(names: readonly string[]): string[] {
	const used = new Set<string>();
	return names.map((name, i) => {
		let ident = pascal(words(name));
		if (ident === '') ident = `S${i}`;
		else if (/^[0-9]/.test(ident)) ident = `S${ident}`;
		return claim(ident, used);
	});
}

/**
 * Pascal-case identifiers for the symbols (`a` → `A`, `num` → `Num`, `0` → `D0`). A symbol with no
 * ASCII letter or digit is named by its code points (`+` → `U2B`).
 */
export function symbolIdents(symbols: readonly string[]): string[] {
	const used = new Set<string>();
	return symbols.map((symbol) => {
		let ident = pascal(words(symbol));
		if (ident === '') {
			ident = 'U' + [...symbol].map((c) => c.codePointAt(0)!.toString(16).toUpperCase()).join('U');
		} else if (/^[0-9]/.test(ident)) ident = `D${ident}`;
		return claim(ident, used);
	});
}

/** `Pembayaran Tiket` → `pembayaran_tiket`, for a Rust or Python module and a C++ namespace. */
export function snakeName(title: string, fallback = 'machine'): string {
	const parts = words(title).map((w) => w.toLowerCase());
	let name = parts.join('_').slice(0, 48).replace(/_+$/u, '');
	if (name === '') name = fallback;
	if (/^[0-9]/.test(name)) name = `m_${name}`;
	if (RESERVED.has(name)) name = `${name}_fsm`;
	return name;
}

/** `Pembayaran Tiket` → `pembayaranTiket`, for a TypeScript file. */
export function camelName(title: string, fallback = 'machine'): string {
	const parts = words(title);
	if (parts.length === 0) return fallback;
	let name = parts[0]!.charAt(0).toLowerCase() + parts[0]!.slice(1) + pascal(parts.slice(1));
	name = name.slice(0, 48);
	return /^[0-9]/.test(name) ? `m${name}` : name;
}
