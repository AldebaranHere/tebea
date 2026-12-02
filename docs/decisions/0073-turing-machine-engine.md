# 0073. Turing machines: data model, simulation, a second WASM module and `.jff`

Status: accepted when the owner merges the pull request that adds it (2026-12-02).

## Context

The owner scheduled Turing machines (one tape, then several, then macro notation). The definitions are Rich's: `M = (K, Σ, Γ, δ, s, H)`, with `δ : (K − H) × Γ → K × Γ × {L, R, S}`, deterministic, on a tape that is unbounded both ways. The lectures and JFLAP differ in where the head starts and ends. The main WASM file is 238 KB gzip of a 250 KB limit.

## Machine (`engine-core`, `tm.rs`)

```json
{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore",
 "inputAlphabet":["a","b"],"tapeAlphabet":["a","b","X"],
 "states":[0,1,2],"start":0,"halting":[2],"rejecting":[],
 "transitions":[{"from":0,"to":1,"actions":[{"read":null,"write":null,"move":"R"}]}]}
```

- Every field is required (`start`, `read` and `write` may be `null`). Unknown fields are refused, the version is checked first, and JSON is at most 1 MiB.
- `null` is the blank. `tapeAlphabet` omits it, contains every input symbol, and may not hold `❑`.
- `headStart` is `blankBefore` or `firstSymbol`. `move` is `L`, `R` or `S`. `actions` has one entry for each tape.
- `rejecting` is a subset of `halting`. Recognizer or function computer is not stored.
- Limits: `MAX_STATES`, `MAX_SYMBOLS`, `MAX_SYMBOL_CHARS`, `MAX_TRANSITIONS`. `tapes` is 1 in the first milestone and 1 to 5 from the multi-tape milestone.
- Canonical order: `states`, `halting`, `rejecting` ascending; alphabets as given; transitions by `(from, reads, writes, moves, to)`, blank before every symbol, symbols in `tapeAlphabet` order, `L < R < S`.
- Refusals: the shared `machine.*` keys, and `tm.unknown_tape_symbol {symbol}`, `tm.input_symbol_not_in_tape {symbol}`, `tm.reserved_symbol {symbol}`, `tm.rejecting_not_halting {state}`, `tm.unsupported_tapes {tapes}`, `tm.wrong_action_count {from, to}`.
- Validation: errors `tm.no_start_state`, `tm.competing_transitions {from, first, second}` (same state and same read tuple), `tm.transition_from_halting_state {state}`; warnings `tm.no_halting_state`, `tm.unreachable_state {state}`.

## Simulation (`tm_simulate.rs`)

- The input is on tape 1 from cell 0. The head of tape 1 starts at -1 (`blankBefore`) or 0 (`firstSymbol`); other tapes are blank with the head at 0.
- A machine with a validation error is not run; the answer is that error.
- Outcomes: `accepted` (a halting state not in `rejecting`), `rejected`, `crashed` (no transition applies), `stopped` (`max_steps` or `max_cells`). Nothing claims that a machine loops.
- Budgets: `maxSteps` 5,000 by default, `maxCells` 10,000 by default per tape (the width of the visited span). Larger requests are clamped to 20,000 and 10,000. An input of more symbols than `maxCells` is refused before the tape is built.
- The stop reason is its own type, `TmStopReason`, so the main WASM module does not change.
- A trace step holds the transition index, the new state and, per tape, the written symbol and the new head. The answer holds the final tapes (the non-blank span and the head), the output and `clean`.
- Output: if the cell under the head of tape 1 is not blank, read from the head to the next blank; else read from the next cell to the next blank. `clean` is false if any other cell of any tape is not blank.
- The many-strings call takes at most 100 strings, returns no traces, and shares a total of 100,000 steps.

## Second WASM module

- `crates/engine-tm-wasm` exports the functions of `engine_core::tm_api`. `engine-core` stays one crate.
- It has its own worker and typed client with the crash and timeout rules of ADR 0020, and is requested only by Turing code. The CSP does not change.
- `engine_wasm_bg.wasm` must not grow by a byte. The 250 KB limit applies to each file.

## `.jff`

- Import `<type>turing</type>`: `<final/>` is a halting state, empty `<read/>` or `<write/>` is the blank, `headStart` is `firstSymbol`, Σ and Γ both get every symbol (note `tm.jff_alphabets_merged`). A `<block>` element is read as a state only if its tag element is empty. This is from memory of JFLAP's format and is to be confirmed with a real file.
- Refused: `turingbb` (`tm.jff_blocks_unsupported`), more than one tape, a read or write of more than one character, and `~` (a JFLAP wildcard).
- Export is comment-free XML. It refuses symbols longer than one character. For `blankBefore` it adds a new start state that moves the head one cell **left** into the old start state, for every tape symbol and the blank (note `tm.jff_added_start`), so the verdict and tape are the same in JFLAP. Rejecting states are written as ordinary states with no transitions (note `tm.jff_reject_states {count}`). A round trip is exact only for `firstSymbol` machines without rejecting states.

## Not here

Nondeterministic Turing machines, share links, building blocks, folding, a fuzz target.
