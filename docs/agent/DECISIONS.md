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
- Decision: Tauri v2 wraps the static build in `desktop/`; the site calls no Rust; external links open in the browser; no service worker in the app; unsigned installers built in CI (ADR 0080). The owner asked the planner to implement it directly, outside the worker flow.
- Alternatives considered: Electron (installer about 90 MB), a PWABuilder MSIX for the Microsoft Store, only the browser's PWA install.
- Reversible? yes
- Affects: `CLAUDE.md` sections 3 and 4, `desktop/`, `pnpm-workspace.yaml`, `web/vite.config.ts`, `web/src/routes/+layout.svelte`, `.github/workflows/desktop.yml`

## 2026-12-08 — Engine-grounded Socratic tutor with offline 3T fallback (`dev-aldebaran`)

- Decider: owner
- Context: the owner asked to add an interactive Socratic tutor inside `/soal/[id]` feedback that discusses engine-detected mistakes with the student, while staying usable offline in daerah 3T without bloating the app or hallucinating.
- Decision: supersede the `CLAUDE.md` §1 AI out-of-scope note for an optional, lazy-loaded Socratic tutor per ADR 0076: same-origin Cloudflare Worker `POST /api/tutor` (OpenAI-compatible DeepSeek default, swappable to Gemini Flash via env vars, strictly grounded in the Rust engine's trace) with automatic graceful degradation to a deterministic offline Socratic engine (`tutor-offline.ts`) when offline or unavailable.
- Alternatives considered: direct browser API calls (leaks key), in-browser WebLLM weights (350 MB–1.1 GB bloat, OOM on 3T phones).
- Reversible? yes
- Affects: `docs/decisions/0076-socratic-tutor-architecture.md`, `web/wrangler.jsonc`, `web/worker/`, `web/src/lib/questions/tutor-*.ts`, `web/src/lib/questions/TutorChat.svelte`, `web/src/lib/questions/FeedbackPanel.svelte`

## 2026-12-08 — Allow 3200 ms LCP ceiling on `/` while keeping 2500 ms on all other routes

- Decider: owner
- Context: `/` passed Lighthouse locally at 1819 ms LCP (Perf 99, CLS 0.000) but hit 2787–2852 ms on GitHub Actions' virtualized `ubuntu-24.04` runner while all 6 other routes (`/sandbox`, `/soal`, `/soal/berakhiran-10`, `/panduan`, `/panduan/berakhiran-x`, `/tentang`) passed `<= 2500 ms`.
- Decision: Add `content-visibility: auto` with `contain-intrinsic-size` to the below-the-fold sections (`.why`, `.proof`, `.outro`) of `/` (per `modern-web-guidance`), and allow a per-route `lcpMs: 3200` override ONLY on `/` in `tools/budgets.mjs` while keeping `METRICS.lcpMs = 2500` strict on every other route.
- Alternatives considered: dropping the landing page's brand fonts or raising the global LCP budget for all routes.
- Reversible? yes
- Affects: `web/src/routes/+page.svelte`, `tools/budgets.mjs`, `tools/check-lighthouse.mjs`

## 2026-12-08 — PR #9 landing page, `/mulai`, 97-question bank, and Lighthouse optimizations

- Decider: owner (PR #9 and CI fix plan approval)
- Context: PR #9 reworked the landing page, added `/mulai`, expanded the question bank to 97 questions, and introduced the wide editor layout, superseding parts of the earlier 2026-12-08 header/home decisions and triggering Lighthouse, contrast, a11y, and E2E failures.
- Decision: (1) Supersede `nav.open_sandbox` with the `/mulai` CTA (`home.cta_start` / "Mulai belajar") and supersede the home heading `"Bangun mesin. Jalankan."` with `"Teman Eksplorasi Bahasa dan Eksperimen Automata"`. (2) Record the narrow approved-past-homework exception in ADR 0075 (`docs/decisions/0075-approved-past-homework-questions.md`). (3) Keep the brand fonts on `/` with metric-matched fallback `@font-face` rules, font preloads in `hooks.server.ts`, on-demand `en.ts` via `web/src/lib/i18n/core.ts`, lazy-loaded editor/footer subcomponents, and Rolldown chunk groups in `web/vite.config.ts` so all 7 Lighthouse routes pass. (4) Defer `pnpm-audit` (`minimatch` GHSA-3924-r96c-gp9w) and `cargo-audit` (`serde_json` RUSTSEC-2026-0649/0650/0659) to a separate dependency-audit PR under the 14-day release-age rule.
- Alternatives considered: dropping the brand fonts or keeping all editor/i18n modules eagerly bundled (fails Lighthouse LCP/CLS budgets).
- Reversible? yes
- Affects: `docs/decisions/0075-approved-past-homework-questions.md`, `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `content/questions/README.md`, `content/questions/_template.yaml`, `docs/glossary.md`, `web/src/hooks.server.ts`, `web/vite.config.ts`, `web/src/lib/i18n/core.ts`, `web/src/lib/components/SiteFooterHills.svelte`, `web/src/lib/editor/Editor.svelte`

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

## 2026-12-08 — The home page becomes a landing page with its own type and tokens

- Decider: owner
- Context: the owner asked for a landing page at the root of the site, in the brand type specimens (Space Grotesk for display, Inter for body, IBM Plex Mono for notation), with gradients, an ASCII texture and a live product demo.
- Decision: `web/src/routes/+page.svelte` is the landing page (hero with a runnable DFSM demo, the feedback panel, a closing call to action) and keeps the engine version line and notice that the smoke test and the browser tests read. The three fonts come from `@fontsource/space-grotesk`, `@fontsource/inter` and `@fontsource/ibm-plex-mono` (dev dependencies, two weights each, Latin, woff2), declared in `base.css`; a browser downloads a face only where a page uses it, so the other routes load only Space Grotesk 500 for the wordmark. New tokens in `tokens.css`: `--font-display`, `--font-body`, `--font-notation`, `--color-quiet` (large text only, a 3:1 pair), the `--color-stage*` colors of the demo panel (decorative, except the caption pair), `--stage-vignette`, `--shadow-stage-card`, `--shadow-feedback` and `--radius-stage`. The e2e tests now expect the heading "Bangun mesin. Jalankan.".
- Alternatives considered: switching the whole app to the new fonts (larger change, not asked); Google Fonts (breaks the self-hosting rule).
- Reversible? yes
- Affects: `web/src/routes/+page.svelte`, `web/src/lib/styles/tokens.css`, `web/src/lib/i18n/id.ts`, `web/src/lib/i18n/en.ts`, `tools/contrast-pairs.mjs`, `web/e2e/home.spec.ts`, `web/e2e/shell.spec.ts`, `web/package.json`

## 2026-12-08 — A new site header and the logo

- Decider: owner
- Context: the owner asked for a better navigation bar and gave the logo (a monogram with a teal transition arc).
- Decision: `SiteHeader.svelte` is a three-part bar (logo and wordmark, centered links, actions). On content pages it sticks with a light glass background and lifts with a shadow after scrolling; on the Sandbox and the page of a question it spans the full width, does not stick and has no call to action. The current section is underlined in the accent (`aria-current="page"`, and `"true"` on a page below it). On a phone the links drop as a sheet under the bar; Escape and a click outside close it, and Escape returns focus to the Menu button. The language switch is a pill with 44 px buttons. The logo is inline SVG in ink with its arc in the new token `--color-brand` (#17625f, a graphic pair at 7.1:1), and `web/static/favicon.svg` replaces the empty icon. New tokens: `--color-brand`, `--header-height`, `--color-header-glass`, `--shadow-header`; new message `nav.open_sandbox`.
- Alternatives considered: a full-width bar on every page (the content pages are 72rem wide, so the bar now lines up with them).
- Reversible? yes
- Affects: `SiteHeader.svelte`, `LanguageSwitch.svelte`, `tokens.css`, `base.css`, `app.html`, `web/static/favicon.svg`, `id.ts`, `en.ts`, `tools/contrast-pairs.mjs`
