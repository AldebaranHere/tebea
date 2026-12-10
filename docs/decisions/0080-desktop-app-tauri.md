# 0080. Desktop app with Tauri

Status: accepted when the owner merges the pull request that adds it (2026-12-09).

## Context

The team wants Tebea as an installable desktop program (a Windows setup `.exe`, and a macOS `.dmg`), not only as a website. The website can already be installed from Chrome or Edge as a PWA and works offline after one visit (ADR 0076), but that needs a browser and a first visit online. The owner chose Tauri over Electron: Tauri uses the web view of the system (WebView2 on Windows, WebKit on macOS), so the installer is a few MB instead of about 90 MB.

## Decision

- `desktop/` is a pnpm workspace package with `@tauri-apps/cli` (dev only). `desktop/src-tauri/` is a Rust crate in its own Cargo workspace, so the engine workspace and CI's `cargo clippy --all-targets` on Linux never build it.
- The app bundles `web/build` (the same static build as the website; `beforeBuildCommand` is `pnpm -w build`). The engine stays WASM in a Web Worker. The site calls no Rust: no commands, no capability files, `withGlobalTauri` off.
- One window, made in `main.rs`. Navigation stays on the bundled origin (`http://tauri.localhost` on Windows, `tauri://localhost` on macOS). Links to other sites (`http`, `https`, `mailto`) open in the default browser through `tauri-plugin-opener` (used only from Rust); other schemes are dropped.
- `app.security.csp` is `null`: Tauri adds nothing, and the CSP `<meta>` tag of every prerendered page (`vite.config.ts`) applies as on the website.
- The service worker is not registered in the desktop app (`isDesktopApp` in `sw-helpers.ts`): the files are already on disk, and a cached old build would show for one launch after an update. To do that, the root layout registers the worker, and SvelteKit's automatic registration is off.
- Windows: an NSIS installer per user (no administrator rights), Indonesian and English. macOS: a `.dmg`.
- Icons are made from `web/static/icons/icon-512.png` by `tauri icon` before each build, and are not committed.
- `.github/workflows/desktop.yml` builds both installers on a pull request that changes `desktop/`, and by hand. The installers are run artifacts; nothing is published.
- Versions are the newest that were two weeks old on 2026-12-09: `tauri` 2.12.7, `tauri-build` 2.7.6, `tauri-plugin-opener` 2.7.3, `@tauri-apps/cli` 2.12.6.

## Not done

- No code signing. Windows SmartScreen warns about an unknown publisher ("More info → Run anyway"); macOS Gatekeeper blocks the app until it is allowed in System Settings. Signing needs paid certificates.
- No auto-update. A new version is a new installer.
- No Linux package, no app store.
- `desktop/src-tauri/Cargo.lock` is not committed yet: the first local build makes it, and it is committed then.

## Consequences

- A second release artifact to test before a demo. The website stays the main product and is unchanged, apart from where the service worker is registered.
- Rust and the Microsoft C++ Build Tools are needed to build the Windows installer locally (`pnpm --filter desktop build`).

## Rollback

Revert the pull request. The website keeps working; SvelteKit registers the service worker again.
