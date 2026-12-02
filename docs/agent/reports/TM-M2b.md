# TM-M2b report: table, definition, "Mesin saya", files, examples

- **Task:** TM-M2b
- **Branch:** `task/TM-M2b-files`, cut from `origin/staging` at `a323806` (TM-M2a is merged there)
- **Design reference:** `design/screens/tm-editor.md` C and D
- **Status:** `done`. Please check how AC3 is read for `.jff` files (below).

## What changed

1. **Tabel and Definisi.** Chips for Σ and Γ (the blank is never a chip), a symbol can leave Σ only, state rows with mulai, henti, tolak, rename and delete, and transition rows Dari, Baca, Tulis, Gerak, Ke with a fixed first column. Definisi shows `M = (K, Σ, Γ, δ, s, H)`, the sets and the tuples; rejecting states get one extra line.
2. **Examples.** The first-run card with the three machines of the task and "Mulai dari kanvas kosong".
3. **"Mesin saya".** Turing records are listed only in the Turing mode. Open, duplicate, rename, delete and new handle them. Share stays on finite automaton rows. The header button is no longer hidden.
4. **Files.** `.jff` and JSON download with the notes of the export; open only in the Turing mode, with the notes of the import.
5. **Two fixes.** The test list no longer blames the per-string limit for a stop that the shared total may have caused; the tape strip scrolls itself so the head cell stays visible.

The pushdown blocks and dialogs were copied, not generalized. The engine and the WASM files are not changed.

## Choices the planner should check

- **Shared step total.** The engine's answer does not say which limit stopped a string. Only from the 21st string of one call can the shared total be the cause (100,000 / 5,000), so those rows say "Dihentikan: batas langkah tercapai (5000 untuk satu string, 100000 untuk semua string sekaligus)." A string after the 20th that did hit its own limit gets the same two-limit sentence. An exact answer needs a new stop reason in the engine.
- **`.jff` verdicts.** Opening a downloaded `.jff` again gives the same accepted strings and the same output. A string that a rejecting state refused comes back as "Macet", not "Ditolak", because the format writes such a state as an ordinary state (ADR 0073). AC3 is read as accept or not accept.
- **Library hooks.** The Turing workstation registers one object, `library.tm`, instead of one field for each action as the pushdown does, to keep the first load small.
- **Table symbols.** Baca and Tulis are lists of Γ plus the blank. A new symbol is added with the chips first.
- **Panel head.** The head-start choice and the checks stay above Tabel and Definisi; the halting list shows on Simulasi only, since the table has its own columns.
- **No "?" button** in the Turing mode (`tm-editor.md` A draws one): there is no Turing tour, and it was not in the task.

## Casts

- `shown` in `share/TmFileDialog.svelte`: `as MessageKey`, guarded by `hasMessage`.
- `asMessageKey` in `share/open-from-file.ts` (existed; now guarded by `hasMessage`).
- `renameTmStored` in `storage/tm-work.ts`: `params as Problem['params']`, as `renamePdaStored`.
- No `any`, no `@ts-ignore`.

## New Indonesian strings (for the owner's review)

All are in the "TM-M2b" block of `web/src/lib/i18n/tm-messages.ts`, with `en`, plus `tm_sim.max_total_steps`. The column words "mulai", "henti" and "tolak" come from the design; the example titles come from the task; the example descriptions and sentences are new. `docs/glossary.md` is unchanged.

## Sizes

| First-load JS (gzip bytes) | `origin/staging` | branch | growth | limit |
| --- | --- | --- | --- | --- |
| `index.html` | 85,160 | 85,438 | +278 | +0.6 KB |
| `sandbox.html` | 127,026 | 127,563 | +537 | +0.6 KB |

`engine_wasm_bg.wasm` in the build has the same SHA-256 on the base and on the branch (`cb22621a…fe333d`).

## Verification

Final run of the chain on the last code commit (22:25 to 22:26 WIB):

```text
>>> cargo fmt --check
exit 0
>>> cargo clippy
exit 0
>>> cargo test (sum of the "test result" lines)
exit 0
passed 533 failed 0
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
 Test Files  146 passed (146)
      Tests  1646 passed | 3 skipped (1649)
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
✔ done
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
ok   wasm _app/immutable/workers/assets/engine_tm_wasm_bg-DlkB2S_a.wasm: 113.2 KB gzip (limit 250 KB)
ok   wasm _app/immutable/workers/assets/engine_wasm_bg-D3A_FvKX.wasm: 238.4 KB gzip (limit 250 KB)
>>> pnpm smoke
exit 0
ok   http://127.0.0.1:40829/ shows engine version 0.0.0
```

Browser tests (`--project=desktop --project=phone`):

- Area run, `e2e/tm- e2e/switcher e2e/editor e2e/pda- e2e/open-file e2e/shell e2e/share-link`, at commit `283f42b`: 137 skipped, 529 passed (7.8m). After it, only the cast removal and test changes were committed.
- `e2e/tm-complete --repeat-each=5` on the final code: 40 passed (1.3m).
- `e2e/tm-editor` on the final code: 4 passed (14.3s).

`pnpm lighthouse` (after the cast removal; exit 0, 0 FAIL lines; home and sandbox shown):

```text
ok   / performance: 97 (min 90)
ok   / accessibility: 100 (min 95)
ok   / best-practices: 100 (min 95)
ok   / seo: 100 (min 90)
ok   / LCP: 2280 ms (max 2500)
ok   / CLS: 0.006 (max 0.1)
ok   / TBT: 10 ms (max 200)
ok   /sandbox performance: 97 (min 90)
ok   /sandbox accessibility: 100 (min 95)
ok   /sandbox best-practices: 100 (min 95)
ok   /sandbox seo: 100 (min 90)
ok   /sandbox LCP: 2424 ms (max 2500)
ok   /sandbox CLS: 0.000 (max 0.1)
ok   /sandbox TBT: 20 ms (max 200)
```

`pnpm smoke` and `pnpm lighthouse` leave an untracked Chrome profile folder named `C:\Users\...\lighthouse.*` in the repository root in this WSL clone. I removed it each time; it was never committed.

## Deliberate breaks (each made, seen failing, restored)

| Break | Failing check |
| --- | --- |
| `editRowCommand` no longer returns null for an unchanged row | `tm-table.test.ts` "changes nothing when the fields are the row itself" |
| Γ of the definition without the blank | `tm-table.test.ts` "writes the sets and the tuples with the blank" |
| One transition of "Awal sama dengan akhir" goes to `y` instead of `n` | `tm-samples.wasm.test.ts`: `expected [ 'baa', 'accepted' ] to deeply equal [ 'baa', 'rejected' ]` |
| `markSharedStops` marks from row 1000 | `tm-samples.wasm.test.ts` "marks a step stop that the shared total ... may have caused" |
| `visibleEntries` shows every row | `tm-library.test.ts` "lists a Turing record only in the Turing mode" |
| `placeTmExample` never reuses the empty record | `tm-library.test.ts` "puts an example in the empty untouched record" |
| `openFromFile` without the `tm` mode gate | `open-from-file.test.ts` "in another mode is refused as before": `expected null not to be null` |
| `.jff` import without the file title | `tm-files.wasm.test.ts`: `expected '' to be 'Mesin'` |
| Tape strip without its scroll line | `tm-complete.spec.ts` "the head cell stays in view": `Expected: true, Received: false` |

The mode gate and tape breaks first stayed green; both tests were strengthened (last commit) and the breaks run again. The other breaks ran before that commit, which changed only those two test files.

**Head cell:** I did not reproduce a hidden head cell with the old component between 640 and 1280 px in headless Chrome (the strip measured 319 px wide with 319 px of content). The strip now scrolls itself, and the test makes it narrower than the tape to check that.

## Deepening pass

- New exports: `tm-table.ts` (`TmRowFields`, `rowFields`, `draftCommand`, `editRowCommand`, `symbolUseCount`, `stateUseCount`); `tm-definition.ts` (`TmDefinition`, `tmDefinitionOf`); `tm-table-props.ts` (`TmTableApply`, `TmTableProps`); `tm-samples.ts` (the three samples); `tm-run.ts` (`TmTestOutcome`, `markSharedStops`); `tm-work.ts` (`placeTmExample`, `duplicateTmMachine`, `renameTmStored`, `readTmDocument`); `tm-files.ts` (`isTmFile`, `openTmFile`, `tmJffFile`, `tmJsonFile`, `OpenedTmFile`, `ImportTmEngine`, `TmJffEngine`); `library.svelte.ts` (`TmLibraryHooks`, members `tm`, `tmCurrentId`).
- Each function has a caller outside its test. The interfaces in `tm-files.ts` and `TmDefinition` name the types of exported signatures, as in the pushdown files.
- Duplication kept on purpose, as the task asked to copy the pushdown patterns: the three table blocks and their CSS, the file dialog, the storage functions of `tm-work.ts`, `stateUseCount`, and the style of the bar buttons in `TmEditor.svelte`.
- `checkStoredPda` in `library.ts` is renamed `checkStoredShape`, since PDA and Turing rows both use it.
- Casts: see above.

## Not run

- Firefox and WebKit (CI), a physical phone, the live site.

## Acceptance criteria

- **AC1:** met. The table and the panel head cover states (add, rename, delete, start, halting, rejecting), transitions (add, edit, delete), both alphabets and the head start, all with native buttons, fields, radios, checkboxes and lists. `tm-complete.spec.ts` (desktop and phone) presses the buttons, radios and checkboxes by key and sets the lists with `selectOption`; it does not change the head start, whose radios are from TM-M2a. Moving a state on the canvas is layout only and has no table control, as for the pushdown.
- **AC2:** met (`tm-library.test.ts`, `open-from-file.test.ts`, `tm-complete.spec.ts`).
- **AC3:** met as read above: the same machine from JSON; the same accepted strings and output from `.jff`. A rejected string of a machine with rejecting states shows as "Macet" after a `.jff` round trip.
- **AC4:** met (`tm-samples.wasm.test.ts`, every listed string and step count against the real engine).
