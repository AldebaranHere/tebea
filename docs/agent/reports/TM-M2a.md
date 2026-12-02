# Report: TM-M2a — One-tape editor and simulation, hidden

- **Task:** TM-M2a
- **Branch:** `task/TM-M2a-editor` (cut from `origin/staging` at `b55b931`)
- **Design reference:** `design/screens/tm-editor.md` (sections A, B, D)
- **Status:** `done`

## Summary of changes

1. **First commit (`d9e7780`):** Made `to_tm_jff` refuse tape symbol `"~"` with `tm.jff_wildcard` (test-first in `crates/engine-core/tests/tm_jff.rs`), marked TM-M2a `in-progress` with the widened file list in `docs/agent/PLAN.md`, and logged the pre-flight rulings plus acceptance of `engine-core`'s default `"tm"` feature in `docs/agent/DECISIONS.md`.
2. **Shared rulings & core foundation:**
   - **Ruling 1 (accepting vs halting labels):** Added optional props `acceptingFlag?`, `rejecting?: ReadonlySet<number>`, `rejectingFlag?` to `EditorCanvas.svelte` and `DiagramDrawing.svelte`, and optional `acceptingKeys?: { on, off, changed }` to `EditorKind` in `document-view.ts` (consumed in `editor.ts` with FSM/PDA defaults preserved). Context menu uses existing `menuLabels`. Rejecting states are drawn like other halting states; their accessible name adds `tm_editor.flag_rejecting` and the state list marks them. No other shared component renders "accepting" text in the `tm` mode (no Table/Definition/Library/File/Example dialogs are mounted in M2a).
   - **Ruling 2 (switcher label):** Extended `WorkstationSwitcher.svelte` `activeLabel` so `'tm'` returns `t('sandbox.mode_tm')` while keeping the Turing switcher item disabled with no link.
   - **Ruling 3 (lazy i18n keys):** Exported `hasMessage(key: string): boolean` from `web/src/lib/i18n/translate.ts` (own properties of `MESSAGES.id` or `extra.id`) and used it in `editor.ts` `refusal`. Registered all TM engine and UI keys (`id` and `en`) lazily via `web/src/lib/i18n/tm-messages.ts` (imported only inside `TmWorkstation.svelte` and TM tests; type-only `import type { tmId }` in `id.ts`).
   - **Ruling 4 (storage records):** Fixed `isFsmRecord` in `store.ts` to `record.type === undefined || record.type === 'fsm'`, added `SavedTmMachine` and `isTmRecord`, extended `AnySavedMachine`, guarded FSM-only autosave fields with `isFsmRecord` and added `TmAutosave` / `TmAutosaveOptions` in `autosave.ts`, restricted `listEntries` in `library.ts` to FSM and PDA records only (leaving TM and unknown records untouched), updated `library.svelte.ts` (`e.type === 'fsm'`, plus `hideTrigger` for `SiteHeader.svelte` so TM mode hides `"Mesin saya"` on desktop), and updated `sandbox/+page.svelte` (`entry.type === 'fsm'`, dynamic `import('#lib/editor/TmWorkstation.svelte')` only when `activeMode === 'tm'`, never saving `'tm'` to `localStorage`).
   - **Hidden route & bundle isolation:** `workstation-mode.ts` accepts `'tm'` from `?mode=tm` query only and never restores `'tm'` from storage. Added TM modules to `FORBIDDEN` in `web/src/lib/first-load.test.ts`.
3. **Turing editor & simulation UI (`/sandbox?mode=tm`):**
   - Document, commands, history, checks, labels, diagram adapter, editor core binding, runner, and autosave work loader (`tm-document.ts`, `tm-commands.ts`, `tm-history.ts`, `tm-checks.ts`, `tm-label.ts`, `tm-run.ts`, `diagram/tm-diagram.ts`, `interaction/tm-editor.ts`, `storage/tm-work.ts`).
   - Svelte components: `TmLabelForm.svelte`, `TmLabelPopover.svelte`, `TmTapeStrip.svelte`, `TmRunPanel.svelte`, `TmTestList.svelte`, `TmEditor.svelte`, `TmWorkstation.svelte`.
   - Only the `Simulasi` tab and head block (`Kepala mulai` radios, `State henti` list with `"tolak (n)"` checkboxes, `ChecksList`) are shown; no Table, Definition, "Mesin saya", files, examples, or links.
   - Note: Because M2a has no alphabet chip editor (Table tab is M2b), `tmRowCommands` in `tm-label.ts` emits `addInputSymbol` (adding to both Σ and Γ) for any newly typed non-blank symbol not yet in `doc.tapeAlphabet`, while leaving symbols already in `doc.tapeAlphabet` untouched.

### Files touched

- **Rust engine (Commit 1 `d9e7780`):**
  - `crates/engine-core/src/tm_jff.rs`
  - `crates/engine-core/tests/tm_jff.rs`
- **Shared web modules (Rulings 1–4 & routing):**
  - `web/src/lib/components/SiteHeader.svelte` *(added to `PLAN.md` file list so desktop TM mode hides `"Mesin saya"`)*
  - `web/src/lib/components/WorkstationSwitcher.svelte`
  - `web/src/lib/editor/EditorCanvas.svelte`
  - `web/src/lib/editor/diagram/DiagramDrawing.svelte`
  - `web/src/lib/editor/interaction/document-view.ts`
  - `web/src/lib/editor/interaction/editor.ts`
  - `web/src/lib/first-load.test.ts`
  - `web/src/lib/i18n/id.ts`
  - `web/src/lib/i18n/translate.ts`
  - `web/src/lib/storage/autosave.ts`
  - `web/src/lib/storage/library.svelte.ts`
  - `web/src/lib/storage/library.ts`
  - `web/src/lib/storage/store.ts`
  - `web/src/lib/workstation-mode.ts`
  - `web/src/lib/workstation-mode.test.ts`
  - `web/src/routes/sandbox/+page.svelte`
- **New Turing web modules & tests:**
  - `web/src/lib/i18n/tm-messages.ts`, `web/src/lib/i18n/tm-messages.test.ts`
  - `web/src/lib/editor/tm-document.ts`, `tm-commands.ts`, `tm-history.ts`, `tm-checks.ts`, `tm-label.ts`, `tm-run.ts`, `tm-document.wasm.test.ts`
  - `web/src/lib/editor/diagram/tm-diagram.ts`
  - `web/src/lib/editor/interaction/tm-editor.ts`
  - `web/src/lib/storage/tm-work.ts`, `tm-work.test.ts`
  - `web/src/lib/editor/TmLabelForm.svelte`, `TmLabelPopover.svelte`, `TmTapeStrip.svelte`, `TmRunPanel.svelte`, `TmTestList.svelte`, `TmEditor.svelte`, `TmWorkstation.svelte`
  - `web/e2e/tm-editor.spec.ts`
- **Docs:**
  - `docs/agent/DECISIONS.md`
  - `docs/agent/PLAN.md`
  - `docs/agent/reports/TM-M2a.md`

## Acceptance criteria check

- **AC1:** `/sandbox?mode=tm` is the only entry point (`readMode` ignores saved `'tm'`, `sandbox/+page.svelte` never writes `'tm'` to `localStorage`); the switcher shows `Mesin Turing` as the active label while its item stays `aria-disabled="true"` with no link; `"Mesin saya"` is hidden in TM mode and never lists TM records in FSM/PDA modes (`workstation-mode.test.ts`, `tm-work.test.ts`, `e2e/tm-editor.spec.ts` AC1, `e2e/switcher.spec.ts`).
- **AC2:** `e2e/tm-editor.spec.ts` builds "Ubah a menjadi b" (`s0`, `q1`, `q2`, `h`) on both `desktop` and `phone` (5 repeats each = 20/20 passed), reloads `/sandbox?mode=tm`, runs `ab`, and verifies `Diterima`, `Keluaran: bb`, `7` steps, and halting/rejecting behavior.
- **AC3:** Every edit undoes and redoes (verified in `tm-document.wasm.test.ts` and `e2e/tm-editor.spec.ts`); head strip scrolls internally with zero horizontal page scroll at `360 px` (`scrollWidth <= clientWidth`); interactive targets meet `>= 44 px` on touch; axe-core reports 0 violations on both desktop and phone.
- **AC4:** First-load JS of every route stays well below `170 KB` gzip (`index.html`: `83.2 KB` = `+0.2 KB` vs `83.0 KB` staging baseline; `sandbox.html`: `124.0 KB` = `+0.3 KB` vs `123.7 KB` staging baseline — both within `+0.6 KB`); `engine_wasm_bg.wasm` is byte-identical to `staging`.

## Bundle sizes and WASM byte-identity

| Artifact | Staging baseline | TM-M2a | Delta | Budget |
| --- | --- | --- | --- | --- |
| `index.html` initial JS (gzip) | 83.0 KB | 83.2 KB | +0.2 KB | <= +0.6 KB & <= 170 KB |
| `sandbox.html` initial JS (gzip) | 123.7 KB | 124.0 KB | +0.3 KB | <= +0.6 KB & <= 170 KB |
| `engine_wasm_bg.wasm` (raw / gzip) | 592,483 B / 243,427 B | 592,483 B / 243,427 B | **0 B / 0 B** | 250 KB gzip |
| `engine_tm_wasm_bg.wasm` (raw / gzip) | 253,055 B / 115,811 B | 253,152 B / 115,862 B | +97 B / +51 B | 250 KB gzip |

(`engine_tm_wasm_bg.wasm` grew by +97 raw bytes from the `to_tm_jff` `"~"` wildcard refusal in Commit 1.)

## New UI strings added in `tm-messages.ts` (for review)

All engine keys and ruling keys match the prompt/addendum verbatim. The following additional UI/accessibility keys were added to `web/src/lib/i18n/tm-messages.ts` (`id` / `en`) to keep every component free of hard-coded text (`pnpm check:strings`):

- `tm_editor.menu_edit`: `"Ubah transisi"` / `"Edit transitions"`
- `tm_editor.edge_more`: `"+ {count} lagi"` / `"+ {count} more"`
- `tm_editor.form_title`: `"Transisi {from} → {to}"` / `"Transitions {from} → {to}"`
- `tm_editor.row_delete`: `"Hapus baris {n}"` / `"Delete row {n}"`
- `tm_editor.field_label`: `"Baris {n}, {field}"` / `"Row {n}, {field}"`
- `tm_editor.one_symbol`: `"Satu kolom berisi satu simbol (kosong atau ❑ untuk blank)."` / `"Each field takes one symbol (empty or ❑ for blank)."`
- `tm_editor.head_start_changed`: `"Posisi kepala mulai diubah."` / `"Head start position updated."`
- `tm_editor.rejecting_on`: `"{name} sekarang state tolak."` / `"{name} is now a rejecting state."`
- `tm_editor.rejecting_off`: `"{name} bukan state tolak lagi."` / `"{name} is no longer a rejecting state."`
- `tm_editor.duplicate_transition`: `"Transisi itu sudah ada."` / `"That transition already exists."`
- `tm_editor.unsupported_version`: `"Mesin Turing ini dibuat oleh Tebea versi yang lebih baru (versi {version})."` / `"This Turing machine was made by a newer version of Tebea (version {version})."`
- `tm_sim.head_label`: `"kepala ({state})"` / `"head ({state})"`
- `tm_sim.output_empty`: `"Keluaran: ε (kosong)"` / `"Output: ε (empty)"`
- `tm_sim.step_announce`: `"Langkah {position} dari {total}: state {state}, kepala di sel {head}."` / `"Step {position} of {total}: state {state}, head at cell {head}."`
- `tm_sim.column_string`: `"String"` / `"String"`
- `tm_sim.column_result`: `"Hasil"` / `"Result"`
- `tm_sim.column_output`: `"Keluaran"` / `"Output"`
- `tm_sim.run_row`: `"Jalankan {input}"` / `"Run {input}"`
- `tm_sim.move_left`: `"Gerak kiri (L)"` / `"Move left (L)"`
- `tm_sim.move_right`: `"Gerak kanan (R)"` / `"Move right (R)"`
- `tm_sim.move_stay`: `"Diam (S)"` / `"Stay (S)"`
- `tm_sim.blank_name`: `"blank"` / `"blank"`
- `tm_sim.cell_aria`: `"Sel {index}: {symbol}"` / `"Cell {index}: {symbol}"`
- `tm_sim.cell_head_aria`: `"Sel {index}: {symbol}, kepala di sel ini"` / `"Cell {index}: {symbol}, head on this cell"`

No new domain terminology was invented beyond `design/screens/tm-editor.md` and the prompt/addendum, so `docs/glossary.md` was left unchanged.

## Deepening pass

### Public exports and interface members

| Location | New public export / interface member | Can be private? / Duplicate? | Decision & rationale |
| --- | --- | --- | --- |
| `web/src/lib/i18n/translate.ts` | `hasMessage(key: string): boolean` | No — required by Ruling 3; called by `editor.ts`, `tm-label.ts`, and `tm-messages.test.ts` (and `open-from-file.ts` in M2b). | Kept public. Uses `Object.hasOwn` on `MESSAGES.id` and `extra.id`. |
| `web/src/lib/i18n/tm-messages.ts` | `tmId`, `tmEn` | No — `tmId` is imported type-only by `id.ts` for `MessageKey`, and both are verified for key parity in `tm-messages.test.ts`. | Kept public. Registers itself via `addMessages` on lazy module load. |
| `web/src/lib/editor/interaction/document-view.ts` | `EditorKind.acceptingKeys?` | No — required by Ruling 1 so `createEditorCore` announces halting vs accepting without branching on mode. | Kept optional with FSM/PDA defaults in `editor.ts`. |
| `web/src/lib/editor/EditorCanvas.svelte` & `DiagramDrawing.svelte` | `acceptingFlag?`, `rejecting?`, `rejectingFlag?` | No — required by Ruling 1 so TM halting/rejecting states render and announce accurately without altering FSM/PDA defaults. | Kept optional with FSM/PDA defaults. |
| `web/src/lib/storage/store.ts` | `SavedTmMachine`, `isTmRecord`, updated `AnySavedMachine` | No — required by Ruling 4; consumed by `autosave.ts`, `tm-work.ts`, `tm-work.test.ts`. | Kept public. Fixed root `isFsmRecord` check (`undefined \|\| 'fsm'`). |
| `web/src/lib/storage/autosave.ts` | `TmAutosave`, `TmAutosaveOptions`, `createAutosave` TM overload | No — required by Ruling 4; consumed by `TmWorkstation.svelte` and `tm-work.test.ts`. | Kept public. Reuses shared `createAutosaveCore` without duplicating debounce/flush logic. |
| `web/src/lib/storage/library.svelte.ts` | `hideTrigger` state property | No — read by `SiteHeader.svelte` and set by `sandbox/+page.svelte` so TM mode hides `"Mesin saya"` without leaking TM knowledge into `SiteHeader`. | Kept public. |
| `web/src/lib/workstation-mode.ts` | `'tm'` in `WorkstationMode` | No — required for `?mode=tm` routing; intentionally excluded from `WORKSTATION_MODES` so storage never restores it. | Kept public. |
| `web/src/lib/editor/tm-document.ts` | `HeadStart`, `TmMove`, `TM_BLANK`, `MAX_TM_TAPES`, `TmActionEntry`, `TmTransitionEntry`, `TmDocument`, `tmActionEntry`, `tmTransitionEntry`, `freezeTmDocument`, `createTmDocument`, `compareTmTransitions`, `toEngineTm`, `fromEngineTm`, `tmDocumentsEqual`, `serializeTmDocument`, `parseTmDocument`, `parseTmDocumentText` | Mirrors `pda-document.ts` surface. `fromEngineTm`, `parseTmDocumentText`, `tmDocumentsEqual`, `MAX_TM_TAPES` are also tested directly and serve M2b/M3 file/table/multi-tape flows. | Kept public. Reuses `LIMITS`, `checkName`, `checkSymbol`, `checkTitle`, `isCoordinate`, `message`, `stateEntry` from `document.ts` (zero duplicated validation rules). |
| `web/src/lib/editor/tm-commands.ts` | `TmCommand`, `TmApplyResult`, `applyTmCommand` | No — command union and pure reducer for `tm-history.ts`, `tm-editor.ts`, `tm-label.ts`, `TmEditor.svelte`. | Kept public. |
| `web/src/lib/editor/tm-history.ts` | `TmHistory`, `createTmHistory` | No — thin wrapper over `createGenericHistory` (`history.ts`). | Kept public. |
| `web/src/lib/editor/tm-checks.ts` | `TM_CHECK_KEYS`, `tmCheckItems` | `tmCheckItems` is used by `TmEditor.svelte`; `TM_CHECK_KEYS` mirrors `PDA_CHECK_KEYS` and is the single key map for TM validation issues. | Kept public. |
| `web/src/lib/editor/tm-label.ts` | `TmRow`, `tmMenuLabels`, `tmRowsOf`, `parseTmRows`, `tmRowCommands` | No — consumed by `TmLabelForm.svelte`, `TmLabelPopover.svelte`, `TmEditor.svelte`, `tm-document.wasm.test.ts`. | Kept public. |
| `web/src/lib/editor/tm-run.ts` | `TmRunStatus`, `TmReadingMode`, `TmText`, `TapeCell`, `TapeWindow`, `TmCompRow`, `TmVerdictView`, `TmRunView`, `TmRunner`, `shownTmRows`, `formatTmSymbols`, `tmRefusalText`, `tmOutcomeDetail`, `isHeadUnconventional`, `tmAnnouncement`, `createTmRunner` | Used by `TmRunPanel.svelte`, `TmTapeStrip.svelte`, `TmTestList.svelte`, `TmEditor.svelte`, `tm-document.wasm.test.ts`. Reuses `formatTapeCell` / `toEngineTm` and `tmEngine` without duplicating engine stepping logic. | Kept public. |
| `web/src/lib/editor/diagram/tm-diagram.ts` | `tmTransitionLabel`, `tmEdgeText`, `tmDiagram`, `tmTakenLines` | Used by `TmEditor.svelte`, `tm-editor.ts`, `tm-run.ts`. Reuses shared `layoutDiagram` and `DiagramDrawing`. | Kept public. |
| `web/src/lib/editor/interaction/tm-editor.ts` | `TmEditorCore`, `TmEditorState`, `tmKind`, `createTmEditor` | Used by `TmEditor.svelte` and `tm-document.wasm.test.ts`. Reuses shared `createEditorCore`. | Kept public. |
| `web/src/lib/storage/tm-work.ts` | `CURRENT_TM_VERSION`, `Unreadable`, `TmReadResult`, `SkippedTm`, `OpenedTm`, `tmDocumentCodec`, `readStoredTm`, `createTmMachine`, `openLatestTm` | Mirrors `pda-work.ts`; used by `TmWorkstation.svelte` and `tm-work.test.ts`. | Kept public. |

### Cast count

- **Production files touched/added in TM-M2a:** **4 casts total** (down from 9 before the deepening pass: eliminated 2 casts in `autosave.ts` via `isTmOptions` type predicate and 3 casts in `TmLabelForm.svelte` via `instanceof Node` and typed `Refusal.key`):
  1. `toMessageKey` in `web/src/lib/editor/tm-label.ts` (`hasMessage(key) ? (key as MessageKey) : 'editor.refused'` — guarded by `hasMessage`).
  2. Three runtime-guard narrowing casts in `wellFormed` and `typeName` in `web/src/lib/editor/tm-commands.ts` (`value as Record<string, unknown>`, `command as Record<string, unknown>`, `command as { type?: unknown } | null` — each guarded by `typeof ... === 'object' && ... !== null`, mirroring `pda-commands.ts`).
- `0` uses of `any`, `0` `@ts-ignore`, `0` `as unknown as`.

## Deliberate breaks (all run on final code, then restored)

1. **`crates/engine-core/src/tm_jff.rs` (`~` wildcard export refusal):** Disabled the `sym == "~"` check in `to_tm_jff`.
   - Failing line: `thread 'export_notes_comment_free_and_blank_before_roundtrip' panicked at crates/engine-core/tests/tm_jff.rs:202:39: called Result::unwrap_err() on an Ok value: TmJffExport { ... }`
2. **`web/src/lib/workstation-mode.ts` (never remember `'tm'`):** Added `'tm'` to `WORKSTATION_MODES`.
   - Failing line: `FAIL src/lib/workstation-mode.test.ts:22:30 — AssertionError: expected 'tm' to be 'fsm'`
3. **`web/src/lib/storage/store.ts` (root `isFsmRecord` guard):** Reverted `isFsmRecord` to `record.type !== 'pda'`.
   - Failing line: `FAIL src/lib/storage/tm-work.test.ts:70:33 — AssertionError: expected true to be false`
4. **`web/src/lib/i18n/translate.ts` (`hasMessage` checking registered lazy keys):** Removed `|| Object.hasOwn(extra.id, key)` from `hasMessage`.
   - Failing lines: `FAIL src/lib/i18n/tm-messages.test.ts:30:48 — AssertionError: expected false to be true` and `FAIL src/lib/editor/tm-document.wasm.test.ts:222:15 — AssertionError: expected { key: 'editor.refused' } to deeply equal { key: 'tm.reserved_symbol', params: { symbol: '❑' } }`
5. **`web/src/lib/editor/tm-commands.ts` (clearing `rejecting` when halting is unset):** Skipped filtering `doc.rejecting` when `setAccepting(..., false)` runs.
   - Failing line: `FAIL src/lib/editor/tm-document.wasm.test.ts:118:25 — AssertionError: expected [ +0 ] to deeply equal []`
6. **`web/src/lib/editor/tm-commands.ts` (reserving `TM_BLANK`):** Disabled the `sym === TM_BLANK` guard in `addTapeSymbol`.
   - Failing lines: `FAIL src/lib/editor/tm-document.wasm.test.ts:125:76` (`expected true to be false`) and `222:15` (`expected undefined to deeply equal { key: 'tm.reserved_symbol', ... }`)
7. **`web/src/lib/editor/interaction/editor.ts` (`kind.acceptingKeys` wiring):** Ignored `kind.acceptingKeys` and hardcoded `'editor.accepting_on'`.
   - Failing line: `FAIL src/lib/editor/tm-document.wasm.test.ts:213:43 — AssertionError: expected 'editor.accepting_on' to be 'tm_editor.halting_on'`

## What was not run locally

- **Firefox E2E (`--project=firefox`):** Per `AGENTS.md`, Firefox does not start on the owner's laptop and runs in CI.
- **Full Playwright suites (`pnpm test:e2e`, `pnpm test:e2e:cross`):** Per verification tiers in `AGENTS.md`, ran `e2e/tm-editor.spec.ts` (5 repeats on `desktop` and `phone`) plus area specs (`e2e/switcher.spec.ts`, `e2e/editor.spec.ts`, `e2e/pda-editor.spec.ts`, `e2e/pda-simulation.spec.ts` on `desktop` and `phone`). Full cross-browser suites run in CI.
- **Physical phone / live site:** Owner verification.

## Verification output (final run after all breaks restored)

```text
>>> df -h / /home
Filesystem      Size  Used Avail Use% Mounted on
/dev/sdd       1007G   50G  907G   6% /
/dev/sdd       1007G   50G  907G   6% /

>>> cargo fmt --check
(exit 0, no output)

>>> cargo clippy --all-targets -- -D warnings
    Checking engine-core v0.0.0 (/home/Aldebaran64/tebea/crates/engine-core)
    Checking engine-tm-wasm v0.0.0 (/home/Aldebaran64/tebea/crates/engine-tm-wasm)
    Checking engine-wasm v0.0.0 (/home/Aldebaran64/tebea/crates/engine-wasm)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2.37s

>>> cargo test
(all test targets passed, 0 failed; TM suites:)
     Running tests/tm.rs: 6 passed; 0 failed
     Running tests/tm_differential.rs: 1 passed; 0 failed
     Running tests/tm_jff.rs: 3 passed; 0 failed
     Running tests/tm_simulate.rs: 9 passed; 0 failed
     Running unittests engine-tm-wasm: 3 passed; 0 failed
     Running unittests engine-wasm: 14 passed; 0 failed

>>> pnpm test:wasm && pnpm build:wasm
(both engine-wasm and engine-tm-wasm built cleanly)
$ cargo test -p engine-core --features ts --test ts_export
running 1 test
test the_types_match_the_json ... ok
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

>>> pnpm lint
$ pnpm --filter web lint
$ eslint .
(exit 0, no output)

>>> pnpm format:check
$ pnpm --filter web format:check && cargo fmt --check
$ prettier --check .
Checking formatting...
All matched files use Prettier code style!

>>> pnpm check
$ pnpm --filter web check
$ svelte-kit sync && svelte-check --tsconfig ./tsconfig.json --fail-on-warnings
svelte-check found 0 errors and 0 warnings

>>> pnpm test:web
 RUN  v5.0.3 /home/Aldebaran64/tebea/web
 ✓ src/lib/workstation-mode.test.ts (2 tests) 98ms
 ✓ src/lib/i18n/tm-messages.test.ts (4 tests) 26ms
 ✓ src/lib/storage/tm-work.test.ts (2 tests) 109ms
 ✓ src/lib/editor/tm-document.wasm.test.ts (5 tests) 221ms
 ✓ src/lib/first-load.test.ts (3 tests) 43ms
 ...
 Test Files  142 passed (142)
      Tests  1624 passed | 3 skipped (1627)
   Duration  12.30s

>>> pnpm test:tools
ℹ tests 156
ℹ suites 3
ℹ pass 156
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 9242.259448

>>> pnpm check:strings
ok   89 components have no hard-coded text

>>> pnpm check:tokens
ok   91 files use no raw colors

>>> pnpm check:contrast
(all 32 contrast pairs ok)

>>> pnpm check:workflows
ok   6 workflows follow the guard rails

>>> pnpm build
✓ built in 1.71s
> Using @sveltejs/adapter-static
Wrote site to "build"
✔ done

>>> pnpm size
ok   initial JS index.html: 83.2 KB gzip (limit 170 KB)
ok   initial JS panduan/berakhiran-x.html: 88.8 KB gzip (limit 170 KB)
ok   initial JS panduan.html: 82.3 KB gzip (limit 170 KB)
ok   initial JS sandbox.html: 124.0 KB gzip (limit 170 KB)
ok   initial JS soal/berakhiran-10.html: 123.1 KB gzip (limit 170 KB)
ok   initial JS soal/jumlah-a-genap.html: 123.1 KB gzip (limit 170 KB)
ok   initial JS soal/mengandung-101.html: 123.1 KB gzip (limit 170 KB)
ok   initial JS soal.html: 83.8 KB gzip (limit 170 KB)
ok   initial JS tentang.html: 81.6 KB gzip (limit 170 KB)
ok   layout worker _app/immutable/workers/layout.worker-DvXNapDG.js: 15.6 KB gzip (limit 40 KB)
ok   wasm _app/immutable/workers/assets/engine_tm_wasm_bg-DlkB2S_a.wasm: 113.2 KB gzip (limit 250 KB)
ok   wasm _app/immutable/workers/assets/engine_wasm_bg-D3A_FvKX.wasm: 238.4 KB gzip (limit 250 KB)

>>> pnpm smoke
ok   http://127.0.0.1:37373/ shows engine version 0.0.0

>>> WASM byte-identity check
engine_wasm_bg.wasm: raw=592483 bytes, gzip=243427 bytes (staging baseline: 592483 raw, 243427 gzip)
engine_tm_wasm_bg.wasm: raw=253152 bytes, gzip=115862 bytes

>>> pnpm --filter web exec playwright test e2e/tm-editor.spec.ts --project=desktop --project=phone --repeat-each=5
Running 20 tests using 6 workers
  20 passed (50.3s)

>>> pnpm --filter web exec playwright test e2e/switcher.spec.ts e2e/editor.spec.ts e2e/pda-editor.spec.ts e2e/pda-simulation.spec.ts --project=desktop --project=phone
Running 76 tests using 6 workers
  22 skipped
  54 passed (54.7s)

>>> pnpm lighthouse
ok   / performance: 97 (min 90) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2274 ms | CLS: 0.006 | TBT: 6 ms
ok   /sandbox performance: 97 (min 90) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2423 ms | CLS: 0.000 | TBT: 23 ms
ok   /soal performance: 98 (min 95) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2123 ms | CLS: 0.000 | TBT: 14 ms
ok   /soal/berakhiran-10 performance: 98 (min 90) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2126 ms | CLS: 0.000 | TBT: 56 ms
ok   /panduan performance: 99 (min 95) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2125 ms | CLS: 0.000 | TBT: 5 ms
ok   /panduan/berakhiran-x performance: 97 (min 95) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2277 ms | CLS: 0.000 | TBT: 0 ms
ok   /tentang performance: 98 (min 95) | accessibility: 100 | best-practices: 100 | seo: 100 | LCP: 2116 ms | CLS: 0.035 | TBT: 5 ms
```
