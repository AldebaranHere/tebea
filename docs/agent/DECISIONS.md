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
