# TM-M3 report: multi-tape, 1 to 5

- **Task:** TM-M3
- **Branch:** `task/TM-M3-multitape`, cut from `origin/staging` at `3413f7c`
- **Design reference:** ADR 0073, `design/screens/tm-editor.md` E
- **Status:** `done`

## What changed

1. **Engine.** `tapes` is 1 to 5. The simulator already treated tapes as a list, so only the limit changed. A `.jff` with more than one tape is refused on import and export with the new key `tm.jff_multitape_unsupported`.
2. **Document and storage.** `tapes` 1 to 5; a `setTapes` command. Saved one-tape machines read and write the same text (tested).
3. **Simulation.** One tape row each, configurations that write every tape, every head in the announcement.
4. **Editing.** "Jumlah pita" in the panel head, one block for each tape in the label form, Baca, Tulis and Gerak for each tape in the table, tuples in the definition.
5. **Diagram labels.** Two tapes: `a,❑ / a,a / S,L`. Three or more: `a,❑,❑ / …`.

## Choices the planner should check

- **Removing tapes.** One command, one undo step. Transitions that become exactly equal are merged (a document cannot hold the same transition twice). Transitions that only compete are all kept, and the checks name them. The message, with Urungkan, says that what the removed tapes held is gone and gives both counts.
- **New refusal key** `tm.jff_multitape_unsupported` instead of `tm.unsupported_tapes`, which would say that two tapes are not supported. ADR 0073 does not list it yet.
- **Definition tuples** for several tapes: `((s0, (❑, ❑)), (q, (❑, ❑), (R, S)))`. The design shows only the one-tape form.
- **Long labels.** From three tapes on, an edge shows the reads only, also in its accessible name when it has one line; the table and the definition show everything. Two-tape and three-tape labels are wide and can run over neighbouring states when states are close.
- **Delete button** of a form row sits in the block of tape 1.

## New Indonesian strings (for the owner's review)

The "TM-M3" block of `web/src/lib/i18n/tm-messages.ts`, with `en`. "pita" is from `docs/glossary.md`, "Jumlah pita" from the design; the sentences are new. The glossary is unchanged.

## Sizes

| First-load JS (gzip bytes) | `origin/staging` | branch | growth | limit |
| --- | --- | --- | --- | --- |
| `index.html` | 85,440 | 85,438 | -2 | +0.6 KB |
| `sandbox.html` | 127,564 | 127,565 | +1 | +0.6 KB |

`engine_wasm_bg.wasm` is unchanged: cb22621a…fe333d (the same SHA-256 as on the base). The Turing WASM is 252,969 bytes raw (253,152 before), 113.2 KB gzip in the build.

## Verification

Chain on the final code (commit `9fe492a`):

```text
>>> cargo fmt --check
exit 0
>>> cargo clippy --all-targets -- -D warnings
exit 0
>>> cargo test (sum of the "test result" lines)
exit 0
passed 537 failed 0
>>> pnpm test:wasm
exit 0
>>> pnpm build:wasm
exit 0
>>> pnpm lint
exit 0
>>> pnpm format:check
exit 0
All matched files use Prettier code style!
>>> pnpm check
exit 0
svelte-check found 0 errors and 0 warnings
>>> pnpm test:web
exit 0
 Test Files  147 passed (147)
      Tests  1657 passed | 3 skipped (1660)
>>> pnpm test:tools
exit 0
ℹ tests 156
ℹ pass 156
ℹ fail 0
>>> pnpm check:strings
exit 0
ok   95 components have no hard-coded text
>>> pnpm check:tokens
exit 0
ok   97 files use no raw colors
>>> pnpm check:contrast
exit 0
>>> pnpm check:workflows
exit 0
ok   6 workflows follow the guard rails
>>> pnpm build
exit 0
>>> pnpm size
exit 0
ok   initial JS index.html: 83.4 KB gzip (limit 170 KB)
ok   initial JS panduan/berakhiran-x.html: 89.1 KB gzip (limit 170 KB)
ok   initial JS panduan.html: 82.6 KB gzip (limit 170 KB)
ok   initial JS sandbox.html: 124.6 KB gzip (limit 170 KB)
ok   initial JS soal/berakhiran-10.html: 123.6 KB gzip (limit 170 KB)
ok   initial JS soal/jumlah-a-genap.html: 123.6 KB gzip (limit 170 KB)
ok   initial JS soal/mengandung-101.html: 123.6 KB gzip (limit 170 KB)
ok   initial JS soal.html: 84.1 KB gzip (limit 170 KB)
ok   initial JS tentang.html: 81.9 KB gzip (limit 170 KB)
ok   layout worker _app/immutable/workers/layout.worker-DvXNapDG.js: 15.6 KB gzip (limit 40 KB)
ok   wasm _app/immutable/workers/assets/engine_tm_wasm_bg-DoOmisnS.wasm: 113.2 KB gzip (limit 250 KB)
ok   wasm _app/immutable/workers/assets/engine_wasm_bg-D3A_FvKX.wasm: 238.4 KB gzip (limit 250 KB)
>>> pnpm smoke
exit 0
ok   http://127.0.0.1:40247/ shows engine version 0.0.0
```

Browser tests, `--project=desktop --project=phone`, on the same code:

- Area: `e2e/tm- e2e/switcher e2e/editor e2e/pda- e2e/open-file e2e/shell e2e/share-link`: 137 skipped, 535 passed (8.0m).
- New spec `e2e/tm-tapes --repeat-each=5`: 30 passed (1.1m).

`pnpm lighthouse`: exit 0, no FAIL line.

```text
ok   / CLS: 0.006 (max 0.1)
ok   / LCP: 2287 ms (max 2500)
ok   / TBT: 18 ms (max 200)
ok   / accessibility: 100 (min 95)
ok   / best-practices: 100 (min 95)
ok   / performance: 97 (min 90)
ok   / seo: 100 (min 90)
ok   /sandbox CLS: 0.000 (max 0.1)
ok   /sandbox LCP: 2428 ms (max 2500)
ok   /sandbox TBT: 31 ms (max 200)
ok   /sandbox accessibility: 100 (min 95)
ok   /sandbox best-practices: 100 (min 95)
ok   /sandbox performance: 97 (min 90)
ok   /sandbox seo: 100 (min 90)
```

Differential fixtures: `tools/gen_fixtures.py` run in `.venv-fixtures` added `fixtures/tm2.json` (50 two-tape machines against the pinned `automata-lib` `MNTM`); no other fixture file changed.

## Deliberate breaks (each made, seen failing, restored)

| Break | Failing check |
| --- | --- |
| `MAX_TM_TAPES = 4` | `tests/tm.rs` `one_to_five_tapes_are_accepted_and_each_transition_needs_one_action_per_tape` |
| A new tape moves R | `tm-multitape.wasm.test.ts` "adds blank staying actions" |
| Equal transitions are not merged | same file, "merges transitions that become identical": `expected { merged: +0, competing: 3 } to deeply equal { merged: 1, competing: 2 }` |
| `setTapes` accepts any count | same file, "refuses 0 and 6 tapes": `expected '' to be 'tm.unsupported_tapes'` |
| Long labels from nine tapes only | same file: `expected '❑,❑,❑ / ❑,❑,❑ / R,S,S' to be '❑,❑,❑ / …'` |
| Tape 2 starts where tape 1 does | same file: `expected [ -1, -1 ] to deeply equal [ -1, +0 ]` |
| The label form keeps tape 1 only | same file: `expected [ 1, 1 ] to deeply equal [ 2, 2 ]` |
| The definition writes tape 1 only | `tm-table.test.ts` "writes the tuples with every tape" |

Tests first: the engine's `.jff` expectations were run red before the change. The web tests were written in the same step as their code and shown to bite by the breaks above.

## Deepening pass

- New exports: `isTapeCount` (`tm-document.ts`), `tapeRemovalEffect` (`tm-commands.ts`), `tmFullLabel` (`tm-diagram.ts`), `TmTapeFields`, `emptyTmRow` (`tm-label.ts`), `TmCompPart` (`tm-run.ts`). `MAX_TM_TAPES` now has a caller. Each function has a caller outside its test.
- `TmRow` and `TmRowFields` share `TmTapeFields`; the table builds a blank draft with `emptyTmRow`. `tapeRemovalEffect` and the command share one `resized` function.
- No new casts, no `any`, no `@ts-ignore`.

## Acceptance criteria

- **AC1:** met (`tests/tm.rs`, `tm-multitape.wasm.test.ts`).
- **AC2:** met: `the_copy_machine_leaves_the_input_on_the_second_tape`, and in the app (`tm-tapes.spec.ts`).
- **AC3:** met: the replay property runs 1 to 5 tapes; `two_tape_simulation_matches_automata_lib`.
- **AC4:** met: five tapes at 360 px, table, label form and tape rows, no horizontal page scroll, axe clean.

## Not run

- Firefox and WebKit (CI), a physical phone, the live site.
