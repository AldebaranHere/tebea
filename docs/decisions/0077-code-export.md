# 0076. "Ekspor ke kode": a DFSM as dependency-free code

- **Status:** Proposed (2026-12-08)
- **Context:** The finals strategy lists a code and regex transpiler as a high-value bonus: it links the course to real software (typed state machines, linear-time validators) without a backend and without adding to the WASM budget.

## Decision

1. **Frontend only, no new dependency.** The generators (`web/src/lib/export/`) are plain TypeScript functions of a DFSM table. The engine is called only through the existing Konversi calls: `determinize` for an NDFSM, `minimize` on request, and `fsmToRegex` plus `simplifyViaMachine` for the regex form. The dialog is lazy-loaded, so no route's initial JavaScript grows, and the `.wasm` file is unchanged.
2. **Code is written only from a DFSM.** An NDFSM is determinized first, and the dialog says so. A missing transition is kept as "none" (`null`, `None`, `std::nullopt`) and `accepts` rejects there, as a dead state would; a complete machine gets a total `transition`.
3. **Four languages, two functions.** TypeScript (string-literal unions), Rust (enums with an exhaustive `match`), Python (`Literal` types and a table) and C++17 (`constexpr` tables). Each has `transition(state, symbol)` and `accepts(input)`. Rust, Python and C++ can include self-checks built from sample strings (a unit test, asserts, `static_assert`).
4. **A round-trip link.** The first comment holds the share link of the diagram (`/sandbox#m1=...`), so the code can be opened and checked again. A link longer than 2,048 characters is left out with a note.
5. **Regex form only for one-character, non-operator symbols.** Rich's notation is translated to the subset that ECMAScript, Python `re`, the Rust `regex` crate and C++ `std::regex` read the same way. Other alphabets use the state machine form.

## Consequences

- `codegen.test.ts` type-checks the generated TypeScript strictly and runs it against the table on every string up to length 7. `regex.test.ts` checks each pattern against the meaning of the expression.
- The Rust and C++ output is not compiled in CI. Adding a `rustc` and `g++` step to CI is follow-up work.
- Each generated file carries a line map (`CodeLines`): the line that names the start state, the line that reads each pair (state, symbol), the line that stops at an unknown symbol, and the line that gives the verdict. "Uji kode" steps through a run and lights that line, so the diagram, the run and the code show the same step. A test checks every pair of every language against its line.
- "Abaikan event tanpa transisi" (`ignoreMissing`) turns each missing transition into a loop before the code is written. It changes the language, which is what an app wants (an event that does not apply is ignored), and the dialog and the file header both say so. It is off by default and only offered when the DFSM is partial; the regex form ignores it.
- Two examples in "Coba contoh" lead to the export: "Alur pembayaran" (word symbols, partial) and "Lexer: literal angka" (the number-literal DFSM of a lexer, for Teknik Kompilasi; `d` stands for one digit, the character class a compiler textbook draws, so the diagram stays readable).
