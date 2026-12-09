# 0077. Same-origin PostHog research analytics & TEBEA branding

Status: accepted by the owner on 2026-12-09 (branch `dev-aldebaran`).

## Context

To validate TEBEA (*Teman Eksplorasi Bahasa dan Eksperimen Automata*) with Theory of Computation students (SDG 4 Quality Education research and hackathon evidence), the owner approved adding anonymous web analytics via PostHog and updating the privacy copy on `/tentang` to a transparent **Terms of Use & Research Analytics** notice (removing the "tanpa pelacakan" / "no tracking" claim while preserving "tanpa akun" / no account required).

## Decision

1. **Same-origin Cloudflare Worker proxy (`POST /api/analytics`):**
   - `web/worker/analytics.ts` validates same-origin requests, enforces a 4 KB payload ceiling, allowlists only research events (`$pageview`, `question_checked`, `tutor_opened`, `tutor_message`, `workstation_mode`), strips non-primitive properties, and forwards to PostHog's official `/capture/` HTTP API using Worker secret `POSTHOG_API_KEY` (and optional `POSTHOG_HOST`, defaulting to `https://us.i.posthog.com`).
   - Returns `204 No Content` silently when `POSTHOG_API_KEY` is unset or upstream fails.
   - Keeps strict CSP (`connect-src 'self'`, `script-src 'self'`) unchanged and adds zero npm dependencies.
2. **Ultra-lightweight browser client (`web/src/lib/analytics/posthog.ts`):**
   - No `posthog-js` SDK (~55 KB gzip saved; zero Lighthouse regression).
   - Uses a cookie-less random anonymous `distinct_id` in `localStorage`, skips loopback hosts (`localhost`, `127.0.0.1`) and offline browsers (Daerah 3T safe), and never sends student automata or personal data.
3. **Branding & Terms of Use:**
   - Standardizes user-facing branding to **TEBEA** (*Teman Eksplorasi Bahasa dan Eksperimen Automata*).
   - Replaces "Tanpa akun, tanpa pelacakan" with transparent **Ketentuan penggunaan dan analitik riset** / **Terms of use & research analytics** copy on `/tentang`.

## Rollback

Remove `POSTHOG_API_KEY` from the Cloudflare Worker (instant no-op) or revert the commit.
