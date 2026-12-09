# Decision log

Append-only. Newest at the top. One entry per decision. If a decision is reversed, add a new entry that supersedes the old one; do not edit the old one.

Format:

## YYYY-MM-DD — <short title>

- Decider: planner | worker
- Context: one sentence
- Decision: one sentence
- Alternatives considered: one line
- Reversible? yes | no
- Affects: files, modules, or plans

---

## 2026-12-09 — Desktop app with Tauri

- Decider: owner
- Context: the team wants an installable desktop program (Windows `.exe`, macOS `.dmg`), not only the installable website.
- Decision: Tauri v2 wraps the static build in `desktop/`; the site calls no Rust; external links open in the browser; no service worker in the app; unsigned installers built in CI (ADR 0077). The owner asked the planner to implement it directly, outside the worker flow.
- Alternatives considered: Electron (installer about 90 MB), a PWABuilder MSIX for the Microsoft Store, only the browser's PWA install.
- Reversible? yes
- Affects: `CLAUDE.md` sections 3 and 4, `desktop/`, `pnpm-workspace.yaml`, `web/vite.config.ts`, `web/src/routes/+layout.svelte`, `.github/workflows/desktop.yml`

## 2026-12-02 — The Turing mode is public

- Decider: owner
- Context: the one-tape and multi-tape editor is built, and the deadline is tonight.
- Decision: the "Mesin Turing" item is enabled, and the mode is remembered like the other modes. The owner asked not to rerun the test suites locally first; CI is the check.
- Alternatives considered: keeping the mode behind `?mode=tm`.
- Reversible? yes
- Affects: `WorkstationSwitcher.svelte`, `workstation-mode.ts`, `routes/sandbox/+page.svelte`, switcher and Turing browser tests

## 2026-12-02 — Macro notation is dropped

- Decider: owner
- Context: TM-M4 does not fit the time that is left.
- Decision: TM-M4 is not built; the Turing work ends with TM-M3. ADR 0074 stays as a record and describes nothing that exists.
- Alternatives considered: keeping it planned.
- Reversible? yes
- Affects: `PLAN.md`, ADR 0074

## 2026-12-02 — What "the same verdicts" means for `.jff`

- Decider: planner (review of TM-M2b)
- Context: `.jff` cannot store rejecting states, so a string that a rejecting state refused is a crash after a round trip.
- Decision: TM-M2b AC3 is met when the same strings are accepted with the same output; the export note says that rejecting states become ordinary states.
- Alternatives considered: refusing to export machines with rejecting states.
- Reversible? yes
- Affects: TM-M2b, ADR 0073

## 2026-12-02 — A new symbol typed on the canvas joins both alphabets

- Decider: planner (review of TM-M2a)
- Context: `tm-editor.md` B says a new symbol joins Γ, but TM-M2a has no alphabet editor, so a machine drawn on the canvas would have an empty Σ and could read no input.
- Decision: a symbol that is not yet in Γ joins Σ and Γ; a symbol already in Γ is left as it is. TM-M2b lets the student take a work symbol out of Σ in the Tabel tab.
- Alternatives considered: asking for the alphabet in the label form.
- Reversible? yes
- Affects: `tm-label.ts`, TM-M2b

## 2026-12-02 — `engine-core` default feature `tm` (off in `engine-wasm`)

- Decider: owner / planner
- Context: compiling the Turing modules inside `engine-core` for `engine-wasm` shifted LLVM pre-LTO inlining and changed `engine_wasm_bg.wasm`'s byte size.
- Decision: `engine-core` gates its Turing modules behind default Cargo feature `tm`, and `engine-wasm` depends on `engine-core` with `default-features = false`, keeping `engine-core` one crate while leaving `engine_wasm_bg.wasm` byte-identical.
- Alternatives considered: splitting `engine-core` into two crates.
- Reversible? yes
- Affects: `crates/engine-core/Cargo.toml`, `crates/engine-wasm/Cargo.toml`

## 2026-12-02 — TM-M2a shared-component, i18n, switcher, and storage rulings

- Decider: owner / planner
- Context: implementing the hidden Turing mode without leaking TM records, labels, or lazy message keys into existing FSM/PDA screens requires small backwards-compatible hooks on shared modules.
- Decision: (1) add optional `acceptingFlag`, `rejecting`, and `rejectingFlag` props on `EditorCanvas` → `DiagramDrawing` and optional `acceptingKeys` on `EditorKind`, defaulting to today's FSM/PDA labels; (2) `WorkstationSwitcher` `activeLabel` returns `t('sandbox.mode_tm')` for `'tm'` (and `'tm-macro'` in M4) while the switcher item stays disabled with no link; (3) export `hasMessage(key)` from `translate.ts` (checking own properties of `MESSAGES.id` and `extra.id`) and use it in `editor.ts` `refusal`; (4) define `isFsmRecord` as `record.type === undefined || record.type === 'fsm'`, add `isTmRecord` and `SavedTmMachine`, guard FSM-only autosave fields with `isFsmRecord`, list only known types in `listEntries` (FSM and PDA in M2a; unknown types are never listed, rewritten, or deleted), and replace `!== 'pda'` with `=== 'fsm'` in `library.svelte.ts` and `routes/sandbox/+page.svelte`.
- Alternatives considered: duplicating `EditorCanvas`/`DiagramDrawing` or adding a hard-coded mode switch inside shared components.
- Reversible? yes
- Affects: `EditorCanvas.svelte`, `DiagramDrawing.svelte`, `editor.ts`, `WorkstationSwitcher.svelte`, `translate.ts`, `store.ts`, `autosave.ts`, `library.ts`, `library.svelte.ts`, `routes/sandbox/+page.svelte`, `PLAN.md`

## 2026-12-02 — Turing machines are scheduled and planned

- Decider: owner (scope and picks), planner (written down)
- Context: the owner scheduled Turing machines with a deadline, and no roadmap file exists.
- Decision: the plan is TM-M1 to TM-M4 in `PLAN.md` with ADRs 0073 and 0074; Turing screens stay hidden behind `?mode=tm` until the owner reveals them after the one-tape work; the "Mesin Turing" switcher item stays disabled until then; share links, macro variables, building-block `.jff`, folding and the fuzz target are deferred (the fuzz target is a known gap against `CLAUDE.md` section 8).
- Alternatives considered: a build-time flag (needs a deploy change).
- Reversible? yes
- Affects: `PLAN.md`, `design/screens/tm-editor.md`

## 2026-12-02 — The worker commits, the planner pushes; no roadmap file

- Decider: owner
- Context: the process files named a pre-push hook, a private roadmap and a worker that pushes; none of this is true.
- Decision: the worker commits locally; the planner reviews, pushes and opens the pull request; `PLAN.md` replaces the roadmap file in `CLAUDE.md`.
- Alternatives considered: adding a hook.
- Reversible? yes
- Affects: `CLAUDE.md`, `AGENTS.md`, `WORKFLOW.md`, `.antigravity/rules.md`
