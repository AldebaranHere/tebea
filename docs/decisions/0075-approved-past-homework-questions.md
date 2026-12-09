# 0075. Approved past course homework in `content/questions/`

- **Status:** Accepted (2026-12-08, PR #9)
- **Context:** `CLAUDE.md` principle 5, `AGENTS.md`, `CONTRIBUTING.md`, and `content/questions/README.md` state that every question in `content/questions/` must be original and never copied or paraphrased from current or past course homework or exams. PR #9 expands the question bank from 3 sample questions to 97 questions covering the finite-state syllabus, including practice problems adapted from past course homework with explicit permission from the project owner and course context.

## Decision

1. **Default rule unchanged for general contributions.** Questions, guides, and examples contributed to Tebea remain original work by default. Active or current graded homework, quizzes, and exams are **never** allowed in `content/questions/`, because `solution` is published statically as `/soal/<id>/jawaban.json`.
2. **Narrow exception for explicitly approved past problems.** Past course homework or exam problems (no longer used for active grading) may be included in `content/questions/` when **all** of the following hold:
   - The project owner (and, where applicable, the course lecturer) explicitly approves inclusion and public release under the repository's `content/` license (CC BY-SA 4.0).
   - The question YAML (`statement`, `hints`, `examples`, `solution`, `constraints`) is authored in Tebea's format, passes `pnpm check:questions` and `grade.wasm.test.ts`, and never commits raw private files from `REFERENCES/`.
3. **Reference from project rules.** `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `content/questions/README.md`, and `content/questions/_template.yaml` point to this ADR for the approved-past-homework exception.

## Consequences

- Students can practice a full 97-question finite-state bank aligned with the Indonesian ToC syllabus, with automated equivalence grading and shortest counterexample witness strings.
- Contributors and agents still have a bright-line boundary: never copy active assessments, and never add past course problems without explicit owner/lecturer approval recorded in a PR or ADR.

## Alternatives considered

- **Keep the zero-exception rule and rewrite all 97 questions from scratch:** rejected for the PR #9 milestone because the owner explicitly approved including the vetted past-homework problem set to provide full syllabus coverage immediately.
- **Keep the questions private behind a server:** rejected (breaks principle 8: zero backend, offline-first static site).
