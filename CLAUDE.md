# Claude / Planner

You are the PLANNER on a two-agent team. Read `AGENTS.md` first, in full.

Then read, in order:

1. `docs/agent/HANDOFF.md`
2. `docs/agent/HANDOFF-SNAPSHOT/` (pull only what you need)
3. `docs/agent/DECISIONS.md`
4. `docs/agent/PLAN.md`
5. `design/` for the current scope

Then restate the current state of the repo in your own words to the human and wait for confirmation before writing a plan.

Your outputs are `docs/agent/PLAN.md`, `design/`, and additions to `docs/agent/DECISIONS.md`. You do not implement features.

Full role contract: see "Planner in detail" in `AGENTS.md`.

## How the team rules and the project rules fit together

The project rules start below the line. They are the rules of the whole repository, and they bind every agent.

- Sections 1 to 9 and 11 apply to the planner and to the worker.
- Section 10 ("How to work in this repo") is the procedure of the worker. In the team setup, the human names a task, the planner writes it into `docs/agent/PLAN.md`, the worker does it, and the planner reviews it.
- `REFERENCES/`, when the owner provides it, is private and git-ignored. Read it, but never copy its text into a commit.
- Where `AGENTS.md` and the project rules differ, the project rules win, and the planner logs the difference in `docs/agent/DECISIONS.md`.

---

# CLAUDE.md

Instructions for Claude Code in this repository. Read this file and `docs/agent/PLAN.md` at the start of every session.

## 1. What we are building

**Tebea** is a free, open-source, **Indonesian-first** web platform for learning Theory of Computation (starting with finite state machines), built for Computer Science / Informatics students and lecturers across Indonesia.

**Competition target (SEVENT X — Website Category):**
Tebea is engineered to win SEVENT X under the theme *"Tech for Society: Building Smart, Scalable and Intuitive Solutions"* / *"Developing Sustainable Tech Solutions for Society"*, directly addressing **SDG 4: Quality Education**.

- **Problem urgency (15%):** Theory of Computation is a core, high-failure CS course across Indonesian universities, yet existing tools (such as JFLAP) are legacy desktop Java apps: English-only, unusable on phones, hard to install, and opaque (pass/fail without showing *why* a machine is wrong).
- **Smart (20% Innovation + 25% Theme):** A real formal-methods engine in the browser—step-by-step simulation traces, NDFSM → DFSM, minimization, regex ↔ FSM conversions, and automated **equivalence checking with counterexample witness strings**—not a static quiz app.
- **Scalable & Sustainable (25% Theme):** 100% client-side Rust → WebAssembly engine inside a static, offline-first PWA. Zero backend and zero running cost mean Tebea scales from 10 to 100,000+ Indonesian students with no server bills and continues operating sustainably after the competition.
- **Intuitive & Accessible (10% UI/UX + Website core):** Zero-login entry with instant examples ("Coba contoh"), three synchronized views (diagram, transition table, formal definition), mobile-first touch controls, and full keyboard/screen-reader accessibility.

**MVP scope:** DFSM and NDFSM (with ε), step-by-step simulation with traces, NDFSM → DFSM, minimization, equivalence checking with witness strings, regex → NDFSM, FSM → regex (state elimination), interactive practice questions with diagnostic feedback, and Indonesian guides. Course methods follow standard Indonesian ToC curricula (Elaine Rich, *Automata, Computability and Complexity*, and Michael Sipser as secondary reference).

The site has three sections sharing one editor and one engine:

- **Sandbox** — free building, step-by-step simulation, conversions, and "compare with" a regex or another machine.
- **Soal** (questions) — build a machine to spec; receive structural checks, a verdict, and concrete counterexample strings.
- **Panduan** (guides) — Indonesian guides on automata design patterns with runnable examples that open directly in the editor.

**Priorities:** **Ship a rock-solid, live-deployed MVP early.** SEVENT X uses submission time as a tiebreaker and weights working functionality, clean code, architecture, and live deployment at 30% (plus 15% live simulation in the Final). Every milestone must leave the production site working end-to-end. Topics beyond the finite-state MVP (regular/context-free grammars, pushdown automata, Turing machines, pumping tools, decidability) remain strictly post-MVP unless explicitly scheduled by the owner, though data formats and engine boundaries stay extensible for them.

**Out of scope until the human says otherwise:** AI features, user accounts, a backend server, classrooms, payments, or any analytics that track individuals.

**Keep the door open for future growth (post-competition / v2):** do not build a lecturer mode or extra automata families yet, but keep machine and question formats versioned plain data, edits as command objects, and `engine-core` free of browser code.

## 2. Non-negotiable principles

1. **Always deployable, always demo-ready.** The main/live URL must stay active, fast, and crash-free at all times. Every core flow must work in a 5-minute live demo with zero setup, zero login walls, and preloaded examples ready in one click.
2. **Correctness first, backed by evidence.** A wrong answer destroys educational trust and fails technical Q&A. Every engine algorithm requires textbook unit tests, property tests (`proptest`), and differential checks—giving the team concrete verification data to defend in the Final Q&A.
3. **Clean, judge-readable public code.** The GitHub repository is public and evaluated directly. Code is a cost: every line, module, and dependency must earn its place. Prefer deleting, fixing, and simplifying over adding speculative abstractions.
4. **Responsive and accessible by default.** Assume a mid-range Android phone on mobile data as well as a desktop judge. Meet the Lighthouse and bundle budgets in section 7, enforce 44 × 44 px touch targets, keyboard navigation, and axe-clean accessibility (the transition table serves as the accessible counterpart to the SVG diagram).
5. **Strict originality and clean licensing.** Open source under **AGPL-3.0**. All code, questions, guides, and examples must be 100% original work created for this project—never copy code from JFLAP (reading/writing `.jff` files is allowed) and never copy or paraphrase active university homework or exams (past course problems are permitted only with explicit owner/lecturer approval; see `docs/decisions/0075-approved-past-homework-questions.md`).
6. **Indonesian first (SDG 4 accessibility).** Every user-facing string goes through i18n with default locale `id` (clear, proper Indonesian) and second locale `en`. Terminology follows `docs/glossary.md`.
7. **The engine never produces sentences.** `engine-core` returns structured data and message keys with parameters; the UI renders localized, calm, pedagogical copy.
8. **Zero running cost, zero tracking, offline-first.** Everything runs locally in the browser and persists to IndexedDB; sharing uses compressed URL fragments (`#`). No backend, no database, no paid API, no cookies, no user tracking—guaranteeing long-term sustainability on free static hosting.
9. **Small, swappable pieces.** Prefer focused, audited libraries over heavy all-in-one frameworks. Keep the core simple and cohesive; split only when measurements prove a need.

These principles follow the Lichess philosophy: free forever with no ads or tracking, open source with a share-alike license, extreme client-side efficiency, and plain-file community contributions (questions and guides via pull request) so the platform stays sustainable long after SEVENT X.

## 3. Decided stack

Change these only when the human approves it in this file first.

| Area | Choice |
| --- | --- |
| Engine | Rust (exact version in `rust-toolchain.toml`), Cargo workspace, no `unsafe` |
| Engine → browser | `wasm-bindgen` + `wasm-pack`, `serde` / `serde-wasm-bindgen`; generate TypeScript types from Rust types (for example with `tsify`) so both sides stay in sync |
| Frontend | TypeScript (strict) + Svelte 5 + SvelteKit with `adapter-static` (prerender guide and question pages for SEO) |
| Engine execution | Inside a dedicated Web Worker, never on the main thread |
| Diagram rendering | SVG (no canvas library) |
| Auto layout | `@dagrejs/dagre` (MIT), lazy-loaded, run in a worker (see ADR 0026; it replaced `elkjs`, owner's decision of 2026-10-26) |
| Local storage | IndexedDB through a small wrapper (for example `idb`) |
| i18n | Compile-time, tree-shaken messages (for example Paraglide JS) or a small typed dictionary; no heavy runtime i18n library |
| Guides | Markdown compiled at build time (for example `mdsvex`) |
| Offline | PWA with a service worker (for example `@vite-pwa/sveltekit`) |
| Tests | Rust: `cargo test`, `proptest`, `wasm-bindgen-test`. Web: Vitest, Playwright, axe-core |
| Quality | `rustfmt`, `clippy -D warnings`, ESLint, Prettier, `svelte-check` |
| CI | GitHub Actions |
| Hosting | Cloudflare static assets (Workers or Pages), free tier. Not Vercel Hobby. |
| Desktop app | Tauri v2 in `desktop/`, wrapping the same static build; unsigned NSIS (Windows) and `.dmg` (macOS) installers built in CI (ADR 0080, owner's decision of 2026-12-09) |

## 4. Repository layout

```
/
├── CLAUDE.md, README.md, LICENSE (AGPL-3.0), CONTRIBUTING.md
├── REFERENCES/      private textbooks and course files, if any; git-ignored, never public
├── docs/            ARCHITECTURE.md, glossary.md, notation.md, decisions/ (ADRs)
├── crates/
│   ├── engine-core/ pure Rust: model, algorithms, traces, tests, benches
│   ├── engine-wasm/ thin wasm-bindgen layer over engine-core
│   └── engine-tm-wasm/ the same for Turing machines: a second WASM module, loaded only in the Turing mode
├── web/             SvelteKit app
│   ├── src/lib/engine/   worker + typed client for the WASM engine
│   ├── src/lib/editor/   diagram, table and formal-definition views
│   ├── src/lib/i18n/     messages (id, en)
│   ├── src/routes/       sandbox, soal, panduan
│   └── static/
├── desktop/         Tauri desktop app: wraps web/build, its own Cargo workspace (src-tauri/)
├── content/
│   ├── questions/   one YAML file per question
│   └── guides/      one Markdown file per guide (id, optional en)
└── tools/           dev-only scripts (for example differential-test fixture generation)
```

Keep `engine-core` free of browser and OS code so it can compile to native without changes (for CI, differential tests, and a possible grader in a later version).

## 5. Engine rules

- **Data model:** symbols are interned into small integers (a symbol can be multi-character, e.g. `num`); states are integer IDs. Names and canvas positions belong to the UI document, not the engine.
- **One serialized format:** machines are versioned JSON (`"schemaVersion": 1`). Never break old files; write migrations instead.
- **Validation returns a list of errors**, each with a message key and parameters (e.g. `dfsm.missing_transition { state, symbol }`). Never panic on user input.
- **Every run has a budget:** max steps, max configurations, max branches. On overflow return `Stopped { reason, partial_trace }`. Never loop forever.
- **Every algorithm returns a step trace,** not only a result. A step names what changed (states, transitions, table cells) and a message key with parameters.
- **Coarse API:** one WASM call per user action (e.g. `simulate(machine, input, budget)`), never per state or per step.
- **Determinism:** same input, same output, same order. Sort collections where order is visible.
- **Notation:** the engine is notation-neutral. Rich vs Sipser labels live only in the UI and message files (see `docs/notation.md`).
- **Algorithm choice:** when the textbook uses a specific method (for example a table-filling minimization), the step trace must follow that method so students recognize it. If unsure which method the course uses, ask the human.

## 6. Frontend rules

**UX sources of truth:** `docs/ux/` (wireframes, design system, editor interactions, feedback copy). Build screens to match them. If a spec is missing or unclear, ask the human; do not invent a new layout. Use only the design tokens in `web/src/lib/styles/tokens.css`, never raw color or size values in components.

- First run: an empty canvas shows a short "Coba contoh" list and an optional one-minute tour, never a long tutorial.
- Feedback tone: calm and specific, per `docs/ux/feedback-copy.md`. Never show a bare "SALAH" or red error wall.
- Touch targets are at least 44 × 44 px.

- The UI never imports the WASM module directly; it talks to the engine worker through `src/lib/engine/`.
- One machine document, three synced views (diagram, transition table, formal definition).
- Every edit is a command object, so undo/redo works for everything.
- Autosave to IndexedDB after edits (debounced). Show a clear "Tersimpan di perangkat ini" status.
- Share links hold the compressed machine in the URL fragment (`#`). The server never stores user machines.
- Touch support is required: tap to add a state, drag between states to add a transition, long-press for a menu. Desktop gets keyboard shortcuts.
- Accessibility: every control is keyboard reachable with a visible focus ring and an accessible name. The table view is the accessible alternative to the diagram.
- No user-facing string in components. Use message keys. Every new key needs `id` and `en` values.
- **Do not invent Indonesian terminology.** Use `docs/glossary.md`. If a term is missing, add it with the marker `TODO(review)` and tell the human.

## 7. Performance budgets (CI must enforce these)

Measured with Lighthouse CI, mobile preset, on the production build.

| Page | Performance | Accessibility | Best Practices | SEO |
| --- | --- | --- | --- | --- |
| Guide and question list pages | ≥ 95 | ≥ 95 | ≥ 95 | ≥ 95 |
| Sandbox / editor page | ≥ 90 | ≥ 95 | ≥ 95 | ≥ 90 |

Lab metrics targets: LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms.

Size budgets (gzip): initial JS for any route ≤ 170 KB; engine `.wasm` ≤ 250 KB; the layout library (`dagre`, about 16 KB gzip, in its own worker file) ≤ 40 KB and loaded only when auto layout is used. Build with `opt-level = "z"`, LTO, and `wasm-opt -Oz`.

Rules that keep the budgets:
- Guide pages ship close to zero JavaScript unless they embed an editor.
- Load the engine worker after first render, not before.
- Self-host fonts with `font-display: swap`, subset to Latin, at most two weights; system fonts are fine.
- No layout shift: reserve space for the editor canvas and images.
- If a change makes a budget fail, fix the change. Do not raise the budget without the human's approval.

## 8. Security and privacy

- No secrets in the repo. No API keys are needed in v1.
- Serve a strict Content Security Policy through a `_headers` file. WebAssembly needs `'wasm-unsafe-eval'` in `script-src`; allow nothing else beyond `'self'`.
- Never log or transmit machine contents or any user data. If analytics are added later, they must be cookie-less and aggregate only, and the human must approve.
- Treat imported files (`.jff`, JSON, share links) as untrusted: validate size and structure before use; fuzz the parsers.

## 9. Testing standards

- **Engine:** tests first. Every algorithm has unit tests for textbook examples and `proptest` properties, for example:
  - `minimize(d)` is equivalent to `d` and has no more states;
  - `determinize(n)` is equivalent to `n`;
  - `regex → NDFSM → regex` gives an equivalent regex;
  - a witness string returned by `equivalent(a, b)` is really accepted by exactly one machine.
- **Differential tests:** compare results against fixtures generated by the Python `automata` package (`tools/`, dev-only).
- Run engine tests on both the native target and WASM (`wasm-bindgen-test`).
- **Web:** Vitest for logic; Playwright for user flows (build a DFSM, simulate, solve a question, share link round-trip); axe checks in Playwright.
- A bug fix starts with a failing test that reproduces it.

## 10. How to work in this repo

1. The human names one task from `docs/agent/PLAN.md`. Work only on that task.
2. **Plan first.** Read the relevant code, then state the plan, the files you will touch and the tests you will write. Wait for approval on anything that changes a decision in this file. For low-risk tasks (docs only, tests only, small refactors with no behavior change) the plan may be five lines, and no risk analysis is needed unless the human asks for one.
3. Write tests first, then code. Keep the change small.
4. Run all checks before you finish:
   - `cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`
   - `wasm-pack test --node crates/engine-wasm` (or the repo's equivalent script)
   - in `web/`: `pnpm lint && pnpm check && pnpm test && pnpm build`
   - Lighthouse CI and Playwright when UI changes
5. One task = one branch = one pull request, with Conventional Commit messages (`feat(engine): …`, `fix(editor): …`). Write the title, the description and the commit messages by Google's guide for change descriptions (https://google.github.io/eng-practices/review/developer/cl-descriptions.html): the first line is a short imperative sentence that stands alone (`feat(editor): add a conversion tab`), and the body says the problem, why this approach, what is left out, and the context that a reader needs without following a link.
6. In the same PR, update the task status in `docs/agent/PLAN.md` and update docs if behavior changed.
7. Record any significant decision as a short ADR in `docs/decisions/`.

**Ask the human instead of guessing** when: a textbook method or notation is unclear; an Indonesian term is missing; a task needs a new dependency; a budget would be raised; scope seems to grow beyond the task.

**Never:** add dependencies without saying why and what they cost; disable a test or lint rule to make CI pass; commit generated build output; add features not in the current task.

## 11. Definition of done

- Acceptance criteria in `docs/agent/PLAN.md` are met.
- Tests cover the change; all checks and CI pass.
- Budgets hold.
- New strings exist in `id` and `en`.
- Docs and `docs/agent/PLAN.md` are updated.
- The diff is small enough for the human to review in one sitting.