# Plan: Engine-Grounded Socratic Tutor Chatbot for `/soal/[id]`

- **Branch:** `dev-aldebaran` (cut from `dev-zhillan` @ `84ff036`)
- **Goal:** Add an optional, lazy-loaded Socratic tutor chat inside `/soal/[id]`'s `Umpan balik` (`FeedbackPanel.svelte`) whenever a student's submission fails (`wrong` or `structure`). The tutor receives the Rust→WASM engine's exact structured feedback (verdict, shortest counterexample witness string, simulation trace, constraints, and student machine) and coaches the student using Jane Street `socratic-tutor`-style productive friction (1 guiding question per turn, no answer spoilers) — with **automatic graceful degradation to a zero-bloat, 0%-hallucination offline Socratic mode for daerah 3T / offline devices**.
- **Non-goals:**
  - Never let the LLM grade a machine or invent counterexamples (the Rust→WASM engine remains the sole formal oracle).
  - Never ship a 350 MB–1.5 GB in-browser LLM weight bundle (unviable for 3T mobile data and low-RAM Android phones).
  - Never expose an API key in client-side JS or weaken CSP (`connect-src 'self'` stays intact via same-origin `/api/tutor`).
  - Never add bytes to the initial route load of `/`, `/sandbox`, or `/soal/[id]` (`TutorChat.svelte` is lazy-loaded only when the student opens the chat).

---

## Phase 1 — Decisions, Types, and i18n Contract

1. **Create ADR 0076** at `docs/decisions/0076-socratic-tutor-architecture.md` documenting the two-tier design (same-origin Cloudflare Worker `/api/tutor` for online LLM + deterministic offline Socratic fallback for 3T/offline users), rate-limit bounds, and privacy posture (no student accounts, no server-side storage of chats).
2. **Append a decision entry** to `docs/agent/DECISIONS.md` recording the owner's opt-in to the AI tutor feature (superseding the `CLAUDE.md` §1 out-of-scope note for AI features while preserving offline-first core grading).
3. **Define the shared TypeScript contract** in `web/src/lib/questions/tutor-types.ts` (`TutorContext`, `TutorMessage`, `TutorReply`, `TutorQuickAction`, `TutorMode = 'online' | 'offline'`) with strict payload size constants (`MAX_TURNS = 6`, `MAX_USER_CHARS = 500`, `MAX_PAYLOAD_BYTES = 8192`).
4. **Write a pure context serializer** in `web/src/lib/questions/tutor-context.ts` that converts `{ question, doc, grade }` from `FeedbackPanel.svelte` into a compact, deterministic `TutorContext` object (stripping pixel coordinates and UI-only fields).
5. **Write unit tests** in `web/src/lib/questions/tutor-context.test.ts` verifying serialization for `structure` errors, `wrong` (false-accept and false-reject with shortest witness trace), and payload-size boundary enforcement.
6. **Add Indonesian (`id`) message keys** for the tutor UI and offline dialogue templates in `web/src/lib/i18n/id.ts` under the `tutor.*` namespace.
7. **Add matching English (`en`) message keys** in `web/src/lib/i18n/en.ts` so `id` and `en` stay in 1:1 key parity.
8. **Log new Indonesian UI terms** marked `TODO(review)` in `docs/glossary.md`.

---

## Phase 2 — Offline-First (Daerah 3T) Deterministic Socratic Engine

> Guarantees 0 KB model bloat, 0% hallucination, and full interactive coaching on low-end phones with zero internet.

9. **Create `web/src/lib/questions/tutor-offline.ts`** implementing a pure deterministic Socratic responder that inspects `TutorContext` and generates an opening diagnostic prompt + structured quick-reply actions (`why_failed`, `trace_step`, `next_hint`, `try_in_sim`) for each failure class (`structure`, `false_reject`, `false_accept`, `not_minimal`, `max_states`).
10. **Add keyword/intent matching** inside `web/src/lib/questions/tutor-offline.ts` so free-text Indonesian/English questions typed offline (e.g. asking about a specific state name, symbol, `dead state`, `minimal`, or `petunjuk`) receive grounded, non-hallucinated responses citing the exact engine trace and progressive question hints.
11. **Write unit tests** in `web/src/lib/questions/tutor-offline.test.ts` covering every failure class, progressive hint exhaustion, state/symbol lookup, and confirming it never leaks the solution's transition table.
12. **Run `pnpm --filter web exec vitest run src/lib/questions/tutor-*.test.ts`** and confirm all Phase 1–2 unit tests pass.

---

## Phase 3 — Same-Origin Cloudflare Worker `/api/tutor` (DeepSeek / Gemini Flash)

13. **Create the Socratic system prompt module** in `web/worker/socratic-prompt.ts` encoding Jane Street `socratic-tutor` principles in Indonesian/English (strict 1-question turns, max 3 short sentences, Tebea glossary terms, never reveal the answer or contradict the Rust engine's trace).
14. **Create request validation and rate-limit helpers** in `web/worker/guard.ts` enforcing JSON schema validation, `MAX_PAYLOAD_BYTES`, `MAX_TURNS`, `MAX_USER_CHARS`, same-origin `Origin` check, and per-IP sliding-window rate limiting.
15. **Create the OpenAI-compatible LLM client** in `web/worker/llm-client.ts` reading `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` (defaulting to DeepSeek `deepseek-chat`, swappable to Gemini 2.5 Flash with zero code changes via env vars) with a hard request timeout (e.g. 12 s) and `max_tokens: 240`.
16. **Create the Worker entrypoint** in `web/worker/index.ts` handling `POST /api/tutor` (returning structured JSON or SSE stream + clean `429` / `503` error codes for graceful degradation) and delegating all other requests to `env.ASSETS.fetch(request)`.
17. **Update `web/wrangler.jsonc`** to set `"main": "./worker/index.ts"` and `"assets": { "directory": "./build", "binding": "ASSETS", "run_worker_first": ["/api/tutor"] }` so static routes incur zero Worker overhead.
18. **Write unit tests** in `web/worker/tutor.test.ts` testing payload rejection (oversized, missing fields, > `MAX_TURNS`), rate-limit `429` response, upstream timeout `503` fallback, and valid mocked LLM response forwarding.
19. **Run `pnpm --filter web exec vitest run worker/tutor.test.ts`** and confirm all Worker tests pass.

---

## Phase 4 — Lazy-Loaded `TutorChat.svelte` UI & `FeedbackPanel.svelte` Integration

20. **Create `web/src/lib/questions/tutor-client.ts`** implementing the browser client that sends `{ context, messages }` to `POST /api/tutor` when `navigator.onLine` is true and transparently falls back to `tutor-offline.ts` on network error, `429`, `503`, or offline state.
21. **Write unit tests** in `web/src/lib/questions/tutor-client.test.ts` verifying online success, offline bypass (`navigator.onLine === false`), `429`/`503` graceful degradation to offline mode, and turn-limit enforcement.
22. **Create `web/src/lib/questions/TutorChat.svelte`** using existing design tokens (`tokens.css`, no raw colors), ≥ 44 × 44 px buttons, keyboard focus management, `aria-live="polite"` transcript region, quick-reply chips, a clear mode badge (`Tutor AI` vs `Mode offline`), and a *"Coba di Simulasi"* button when citing a witness string.
23. **Wire lazy loading in `web/src/lib/questions/FeedbackPanel.svelte`**: render a single *"Diskusikan kesalahan ini"* button whenever `result.grade.kind === 'wrong' || result.grade.kind === 'structure'`, and dynamically `import('./TutorChat.svelte')` only when clicked (resetting or refreshing context when the student runs *"Periksa lagi"*).
24. **Run `pnpm format && pnpm lint && pnpm check && pnpm check:tokens && pnpm check:strings`** to verify zero TypeScript, lint, token, or hard-coded string issues.

---

## Phase 5 — Verification, Accessibility, Budget & E2E Gates

25. **Write Playwright E2E spec** in `web/e2e/soal-tutor.spec.ts` covering:
    - Chat button appears only after a failed check (`wrong` / `structure`) and is absent on `correct`.
    - Online flow (with `page.route('**/api/tutor', ...)` mocked): opening chat lazy-loads `TutorChat`, sends initial context, displays Socratic reply, and accepts a follow-up message.
    - Offline / 3T flow (`context.setOffline(true)` or `503` from `/api/tutor`): switches seamlessly to `Mode offline`, responds immediately using the Rust trace + quick-reply chips, and triggers *"Coba di Simulasi"*.
    - Accessibility: `expectNoAxeViolations`, keyboard navigation, and ≥ 44 × 44 px touch targets on both desktop and 360 px phone.
26. **Run `pnpm --filter web build && pnpm size && pnpm smoke`** and verify initial JS on `/soal/*.html` does not grow (confirming `TutorChat.svelte` is strictly code-split).
27. **Run `pnpm lighthouse`** and verify all 7 routes remain within their performance, accessibility, best-practices, SEO, LCP, CLS, and TBT budgets.
28. **Run `pnpm --filter web exec playwright test --project=desktop --project=phone e2e/soal-tutor.spec.ts e2e/soal-feedback.spec.ts`** (repeated 5× on `soal-tutor.spec.ts` to rule out timing flakes).
29. **Run `pnpm test:tools && pnpm test:web && pnpm check:contrast && pnpm check:workflows`** to verify all repository guard rails pass before opening a PR to `staging`.
