# 0076. Offline use through SvelteKit 3's built-in manifest (`$app/manifest`)

Status: accepted when the owner merges the pull request that adds it (2026-12-08).

## Decision

`web/src/service-worker.ts` uses SvelteKit's `$app/manifest` and `$app/env` module. No new npm dependency (so no `@vite-pwa/sveltekit`).

- On install it precaches `build` (JS, CSS, both `.wasm`, fonts), `files` (static, minus `/_headers` and dotfiles, which are not served publicly and would make `addAll` fail) and `prerendered` (every page, `jawaban.json`, `__data.json`). Lazy chunks, the layout worker, the Turing WASM and the Greek font subset are only fetched on use, so they must be cached up front.
- The cache is named `tebea-cache-<version>`; activation deletes older caches. There is no `skipWaiting()`, so an open tab keeps one consistent build until it is closed.
- Fetch: only same-origin GET requests without `Range`. The pathname decides the match, so `/sandbox?mode=tm` and `/soal?minggu=1` resolve to their prerendered page. Anything not precached goes to the network untouched.
- `web/static/manifest.webmanifest` and icons make Tebea installable (desktop Chromium, Android). `/service-worker.js` is served `Cache-Control: no-cache` so updates are found. The CSP is unchanged: the worker is a same-origin script.
- IndexedDB and localStorage are never touched.

## Not done

No update banner, no Tauri/Electron package. A zero-internet distribution would need Tauri because `file://` blocks modules, workers and WASM.

## Rollback

Revert the pull request. Browsers drop the worker on the next visit.

Test: unit tests for the pure helpers; an e2e test that goes offline after the first visit.
