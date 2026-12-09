# Plan — Turing machines

> Owner: planner. Approved by the human before execution. The human approves each task, or its design, before it becomes `todo`.
> `todo` means ready: every field is written and the human approved it. The worker does one task at a time: the one that the human names in the start prompt ("Do task T-xxx"). The worker sets it to `in-progress` in the first commit of its own PR and to `done` in the last. The planner does not open a pull request only to change a status.
> The blank task template is in `PLAN-TEMPLATE.md`.

Status legend: `proposed` | `todo` | `in-progress` | `blocked` | `done` | `rejected`

**Order:** TM-M1, TM-M2a, TM-M2b, TM-M3. TM-M4 is dropped. Each is useful alone. After each, the worker stops for the planner's review. A task may start from the branch of the one before it once the planner has accepted that one, even if it is not merged yet.

**Verification (every task), from the repository root:** `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `pnpm test:wasm`, `pnpm build:wasm`, then `pnpm lint`, `format:check`, `check`, `test:web`, `test:tools`, `check:strings`, `check:tokens`, `check:contrast`, `check:workflows`, `build`, `size`, `smoke`. Tasks with UI also run the Playwright specs of the area on `desktop` and `phone`, new specs five times, and `pnpm lighthouse`. All pass. **Rollback (every task):** revert the pull request; saved data of other modes is unchanged.

---

## Task TM-M1 — One-tape engine, second WASM module, `.jff`

**Status:** done
**Owner:** worker
**Branch:** `task/TM-M1-engine`
**Goal:** a tested one-tape Turing engine, served by its own WASM module and worker, reading and writing `.jff`.
**Scope (in):** ADR 0073 in full for one tape.
**Non-goals (out):** any screen; multi-tape; macros; fuzz target; share links.
**Files expected to touch:** `crates/engine-core/src/` (new `tm.rs`, `tm_simulate.rs`, `tm_jff.rs`, `tm_api.rs`; `lib.rs`, `ts.rs`; `pub(crate)` on existing helpers), `crates/engine-core/tests/tm*.rs`, `crates/engine-tm-wasm/`, `Cargo.toml`, `Cargo.lock`, `package.json`, `.gitignore`, `web/.prettierignore`, `web/eslint.config.js`, `web/src/lib/engine/tm-*.ts`, `tools/gen_fixtures.py`, `docs/ARCHITECTURE.md`.
**Design reference:** ADR 0073.
**Acceptance criteria:**
- AC1: every refusal and validation key of ADR 0073 has a test; a property test shows no panic on any input; canonical JSON round-trips.
- AC2: the "a to b" machine (examples below) on `ab`: accepted after 7 steps, head -1, output `bb`, clean. On the empty input: accepted after 3 steps, empty output.
- AC3: both budgets are tested one below, at and one above; clamping and the input limit too.
- AC4: replaying a trace gives the final tapes (property test); differential fixtures against the pinned `automata-lib`.
- AC5: `.jff` import and export per ADR 0073; an exported `blankBefore` machine, imported again, gives the same verdict and tape on every input up to length 4.
- AC6: `engine_wasm_bg.wasm` has the same byte size as on `staging`; both files are under 250 KB gzip; raw and gzip sizes, and the time and answer size of a 20,000-step run, are in the report.
- AC7: a trap in the Turing worker restarts only that worker; no page requests the Turing module.
**Depends on:** none

## Task TM-M2a — One-tape editor and simulation, hidden

**Status:** done
**Owner:** worker
**Branch:** `task/TM-M2a-editor`
**Goal:** at `/sandbox?mode=tm` a student draws a one-tape machine, it is saved on the device, and they run strings on it.
**Scope (in):** `TmDocument`, commands and history on the shared editor core; canvas, label form (popover and sheet), kind of start switch, checks, autosave of the open record, Simulasi tab with tape, computation, verdict, reading switch and test list.
**Non-goals (out):** table editing, "Mesin saya", files, examples, any link to the mode, a change to the switcher item.
**Files expected to touch:** `crates/engine-core/src/tm_jff.rs`, `crates/engine-core/tests/tm_jff.rs`, `web/src/lib/editor/tm-*`, `web/src/lib/editor/Tm*.svelte`, `web/src/lib/editor/EditorCanvas.svelte`, `web/src/lib/editor/diagram/DiagramDrawing.svelte`, `web/src/lib/editor/interaction/editor.ts`, `interaction/tm-editor.ts`, `diagram/tm-diagram.ts`, `web/src/lib/components/WorkstationSwitcher.svelte`, `web/src/lib/components/SiteHeader.svelte`, `web/src/lib/i18n/translate.ts`, `storage/tm-work.ts`, `storage/store.ts`, `storage/autosave.ts`, `storage/library.ts`, `storage/library.svelte.ts`, `workstation-mode.ts`, `routes/sandbox/+page.svelte`, `i18n/tm-messages.ts`, `first-load.test.ts`, `web/e2e/tm-*.spec.ts`, `docs/agent/DECISIONS.md`.
**Design reference:** `design/screens/tm-editor.md` A, B, D.
**Acceptance criteria:**
- AC1: the mode is reachable only by `?mode=tm`; it is never remembered; no other screen shows a Turing record or word that it did not show before.
- AC2: build the "a to b" machine on desktop and on a phone, reload, and run `ab`: Diterima, `bb`.
- AC3: every edit undoes and redoes; the head never causes horizontal page scroll at 360 px; targets 44 px; axe clean.
- AC4: first-load JS of every route stays within 170 KB and grows by at most 0.6 KB on `sandbox` and `index`.
**Depends on:** TM-M1

## Task TM-M2b — Table, definition, "Mesin saya", files, examples

**Status:** done
**Owner:** worker
**Branch:** `task/TM-M2b-files`
**Goal:** the Turing mode is complete enough to reveal.
**Scope (in):** Tabel (editable) and Definisi tabs; "Mesin saya" in the Turing mode; `.jff` and JSON open and download; the three examples; in the Turing test list, a stop by the shared step total does not claim the per-string limit, and the head cell of the tape stays visible in a narrow panel.
**Non-goals (out):** share links, reveal.
**Files expected to touch:** `web/src/lib/editor/tm-*`, `Tm*.svelte`, `LibraryDialog.svelte`, `storage/library*.ts`, `storage/tm-work*.ts`, `share/open-from-file.ts`, `share/tm-files*.ts`, `share/TmFileDialog.svelte`, `i18n/tm-messages.ts`, `components/SiteHeader.svelte`, `routes/sandbox/+page.svelte`, `first-load.test.ts`, `web/e2e/tm-*.spec.ts`, `docs/agent/reports/TM-M2b.md`.
**Design reference:** `design/screens/tm-editor.md` C, D.
**Acceptance criteria:**
- AC1: the table does everything the canvas does, by keyboard.
- AC2: Turing records are listed only in the Turing mode; Turing files open only there, and elsewhere are refused as today.
- AC3: download then open gives the same machine (JSON), and the same verdicts (`.jff`).
- AC4: each example gives its listed verdicts.
**Depends on:** TM-M2a

## Task TM-M3 — Multi-tape, 2 to 5

**Status:** done
**Owner:** worker
**Branch:** `task/TM-M3-multitape`
**Goal:** the same engine and screens for up to five tapes.
**Scope (in):** `tapes` 1 to 5 in model, validation, simulation and document; tape count control; one tape row each; label and table per `tm-editor.md` E.
**Non-goals (out):** multi-tape `.jff` (refused until the owner gives a sample).
**Files expected to touch:** the files of TM-M1 and TM-M2, and `crates/engine-core/tests/fixtures/tm2.json`, `tools/gen_fixtures.py`, `web/src/lib/editor/tm-*`, `Tm*.svelte`, `diagram/tm-diagram.ts`, `i18n/tm-messages.ts`, `web/e2e/tm-*.spec.ts`, `docs/agent/reports/TM-M3.md`.
**Design reference:** ADR 0073, `design/screens/tm-editor.md` E.
**Acceptance criteria:**
- AC1: counts 0 and 6 refused, 1 and 5 accepted; a wrong action count refused.
- AC2: the two-tape copy machine on `ab`: accepted, tape 2 holds `ab`, `clean` false.
- AC3: replay property and differential fixtures with 2 tapes.
- AC4: five tapes at 360 px without horizontal page scroll.
**Depends on:** TM-M2b

## Task TM-M4 — Macro notation without variables

**Status:** rejected (dropped by the owner, 2026-12-02)
**Owner:** worker
**Branch:** `task/TM-M4-macro`
**Goal:** a student writes a macro diagram as a list and turns it into a standard Turing machine.
**Scope (in):** ADR 0074; list editor at `?mode=tm-macro`; autosave; "Ubah ke mesin Turing".
**Non-goals (out):** variables, nesting, canvas, files, multi-tape macros.
**Files expected to touch:** `crates/engine-core/src/tm_macro.rs`, `tm_api.rs`, the Turing web files, `workstation-mode.ts`.
**Design reference:** ADR 0074, `design/screens/tm-editor.md` F.
**Acceptance criteria:**
- AC1: the tests of ADR 0074, including the independent interpreter.
- AC2: "scan right to the end" on `ab` (head on the blank before): halts with the head on the blank after, tape unchanged.
- AC3: each error key tested; limits tested at the boundary.
**Depends on:** TM-M2b

## Examples (original, `blankBefore`, `❑` is the blank)

1. **Ubah a menjadi b** (function): `s0: ❑/❑/R q1; q1: a/b/R q1, b/b/R q1, ❑/❑/L q2; q2: b/b/L q2, ❑/❑/S h`. Halting `h`. `ab` gives `bb` (7 steps); empty gives empty (3 steps).
2. **Awal sama dengan akhir** (recognizer): `s0: ❑/❑/R q; q: a/a/R A, b/b/R B, ❑/❑/S y; A: a/a/R A, b/b/R Ax, ❑/❑/S y; Ax: a/a/R A, b/b/R Ax, ❑/❑/S n; B: b/b/R B, a/a/R Bx, ❑/❑/S y; Bx: b/b/R B, a/a/R Bx, ❑/❑/S n`. Halting `y`, `n`; rejecting `n`. Accepted: empty, `a`, `aba`, `bab`. Rejected: `ab`, `abb`, `baa`.
3. **Tambah satu** (unary function, Σ = {1}): `s0: ❑/❑/R q; q: 1/1/R q, ❑/1/L r; r: 1/1/L r, ❑/❑/S h`. `11` gives `111` (7 steps); empty gives `1`.
4. **Salin ke pita 2** (two tapes, TM-M3): `s0: (❑,❑)/(❑,❑)/(R,S) q; q: (a,❑)/(a,a)/(R,R) q, (b,❑)/(b,b)/(R,R) q, (❑,❑)/(❑,❑)/(S,S) h`.

## Task DESK-1 — Desktop app with Tauri

**Status:** in-progress
**Owner:** planner (the owner asked for it directly on 2026-12-09)
**Branch:** `dev-becca`
**Goal:** a Windows setup `.exe` and a macOS `.dmg` that open Tebea in its own window, offline, with no browser.
**Scope (in):** ADR 0080.
**Non-goals (out):** code signing, auto-update, Linux, app stores.
**Files expected to touch:** `desktop/`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, `web/vite.config.ts`, `web/src/routes/+layout.svelte`, `web/src/lib/offline/sw-helpers*.ts`, `.github/workflows/desktop.yml`, `tools/check-workflows.mjs`, `CLAUDE.md`, `docs/`.
**Design reference:** ADR 0080.
**Acceptance criteria:**
- AC1: `desktop.yml` is green on Windows and macOS and uploads both installers.
- AC2: on Windows 11 the installer needs no administrator rights, and the app opens the home page, the Sandbox (simulate a DFSM), a question and a guide with Wi-Fi off.
- AC3: the GitHub link in the footer opens in the default browser; the window stays on Tebea.
- AC4: the website still registers its service worker (`e2e/offline.spec.ts` passes); the desktop app registers none.
- AC5: `desktop/src-tauri/Cargo.lock` is committed after the first build.
**Progress (2026-12-10):** built from `staging` on Windows 11 (setup `.exe`, 3.18 MiB). AC2 and AC3 checked by the owner on the installed app; AC4 `offline.spec.ts` passes on `desktop`; AC5 done. **Left to do:** AC1, the `desktop.yml` run, after the branch is pushed.
**Depends on:** none

## Later (`proposed`)

Reveal after the one-tape work (enable the switcher item), share links, macro variables, building-block `.jff`, multi-tape `.jff`, fuzz target for `tm_jff`, folding.
