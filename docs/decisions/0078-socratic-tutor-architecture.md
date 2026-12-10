# 0076. Engine-grounded Socratic tutor with offline 3T fallback

- **Status:** Accepted (2026-12-08, branch `dev-aldebaran`)
- **Context:** Students solving questions in `/soal/[id]` receive formal structural checks, a verdict, and the shortest counterexample witness string from the Rust→WASM engine (`FeedbackPanel.svelte`). Sometimes a student still struggles to connect the counterexample trace back to which transition or state invariant needs fixing. Meanwhile, `CLAUDE.md` requires zero API keys in browser JS, strict CSP (`connect-src 'self'`), fast initial bundles, and offline-first accessibility for Indonesian students including daerah 3T (low-bandwidth / offline Android phones).

## Decision

1. **Formal engine remains the sole oracle.** The tutor never grades a machine or invents counterexamples. It only opens after `grade()` returns `wrong` or `structure`, and receives the engine's exact structured output (`TutorContext`: question statement, alphabet, constraints, stripped student machine transitions, structural issues or shortest witness string + simulation trace, and the question's hints).
2. **Two-tier graceful degradation (Online LLM + Offline 3T deterministic coach):**
   - **Online tier:** A same-origin Cloudflare Worker endpoint (`POST /api/tutor`, routed via `wrangler.jsonc` `run_worker_first: ["/api/tutor"]`) holds the API secret (`AI_API_KEY`) and proxies an OpenAI-compatible LLM (`deepseek-chat` by default; swappable to Gemini 2.5 Flash via `AI_BASE_URL` / `AI_MODEL` env vars). The system prompt enforces Jane Street `socratic-tutor`-style productive friction: at most 3 short sentences, strictly 1 guiding question per turn, Tebea glossary terms, and never revealing the solution transitions.
   - **Offline / 3T tier:** When `navigator.onLine === false`, or `/api/tutor` is unreachable, rate-limited (`429`), or unconfigured (`503`), the client transparently switches to `tutor-offline.ts` — a tiny (~4 KB) deterministic Socratic dialogue engine driven directly by `TutorContext` and progressive `hints[]` with quick-reply chips. Zero model weight download, zero hallucination, works on any low-end phone without internet.
3. **Zero impact on initial load or CSP.** `TutorChat.svelte` is dynamically imported only when the student clicks the discussion button inside `FeedbackPanel.svelte`. Same-origin `/api/tutor` keeps `connect-src 'self'` unchanged.
4. **Abuse & cost guardrails.** The Worker enforces `MAX_PAYLOAD_BYTES = 8192`, `MAX_TURNS = 6`, `MAX_USER_CHARS = 500`, same-origin `Origin` check, `max_tokens = 240`, upstream timeout, and per-IP sliding-window rate limiting. No student accounts and no server-side chat storage.

## Consequences

- Online students get a grounded, Socratic Indonesian/English tutor that cannot hallucinate verdicts.
- Offline / daerah 3T students get an interactive, zero-hallucination guided dialogue in the exact same UI with 0 MB extra download.
- Initial JS size and Lighthouse budgets on `/`, `/sandbox`, and `/soal/[id]` remain unaffected.

## Alternatives considered

- **Calling an LLM API directly from static browser JS:** rejected (leaks API key immediately and requires relaxing CSP `connect-src`).
- **In-browser WebLLM / quantized 0.5B–1.5B weights:** rejected (350 MB–1.1 GB download is unviable for 3T mobile data, crashes low-RAM phones, and small models hallucinate formal automata logic).
- **Chrome Built-in AI (`LanguageModel`) as the only offline backend:** rejected as sole offline tier because it is unavailable on mobile browsers (Android Chrome / iOS Safari).
