// Pure helpers for the offline Service Worker: filtering precache paths, deciding which
// requests belong to the cache, and normalizing query-string or trailing-slash routes.

const NON_PUBLIC_STATIC = new Set(['/_headers']);
const DOTFILE_SEGMENT = /(^|\/)\.[^/]+$/;
const WORKER_WASM_REF = /assets\/[A-Za-z0-9._-]+\.wasm/g;

/** Returns true when a static file path is meant to be served publicly and precached. */
function isPublicStaticFile(path: string): boolean {
	return !NON_PUBLIC_STATIC.has(path) && !DOTFILE_SEGMENT.test(path);
}

/**
 * Extracts content-hashed `.wasm` asset pathnames referenced inside a built Web Worker bundle
 * (which Vite emits under `_app/immutable/workers/assets/*.wasm`, outside SvelteKit's `$app/manifest`).
 */
export function extractWorkerAssetPaths(workerPath: string, source: string): string[] {
	const dirEnd = workerPath.lastIndexOf('/');
	const baseDir = dirEnd >= 0 ? workerPath.slice(0, dirEnd + 1) : '/';
	const out = new Set<string>();
	for (const match of source.matchAll(WORKER_WASM_REF)) {
		out.add(`${baseDir}${match[0]}`);
	}
	return [...out];
}

/** True when `pathname` is a content-hashed immutable build asset under `/_app/immutable/`. */
export function isImmutableAssetPath(pathname: string): boolean {
	return pathname.startsWith('/_app/immutable/');
}

/**
 * Builds the deduplicated list of asset paths to precache during Service Worker installation.
 * Excludes non-served static files such as Cloudflare `_headers` and `.gitkeep`.
 */
export function buildPrecacheList(
	build: readonly string[],
	files: readonly string[],
	prerendered: readonly string[]
): string[] {
	const out = new Set<string>();
	for (const path of build) out.add(path);
	for (const path of files) {
		if (isPublicStaticFile(path)) out.add(path);
	}
	for (const path of prerendered) out.add(path);
	return [...out];
}

export interface FetchCheckInput {
	readonly method: string;
	readonly url: string;
	readonly origin: string;
	readonly hasRangeHeader: boolean;
}

/**
 * Returns true when a fetch event should be intercepted by the offline cache:
 * same-origin GET requests without a Range header.
 */
export function shouldHandleFetch(input: FetchCheckInput): boolean {
	if (input.method !== 'GET' || input.hasRangeHeader) return false;
	try {
		return new URL(input.url).origin === input.origin;
	} catch {
		return false;
	}
}

/**
 * Resolves a request path (which may carry query parameters or a trailing slash) to the
 * matching precached pathname, or returns null when the path is not precached.
 */
export function matchCachePath(rawPath: string, precached: ReadonlySet<string>): string | null {
	const queryStart = rawPath.indexOf('?');
	const pathname = queryStart >= 0 ? rawPath.slice(0, queryStart) : rawPath;
	if (precached.has(pathname)) return pathname;
	if (pathname.length > 1 && pathname.endsWith('/')) {
		const trimmed = pathname.slice(0, -1);
		if (precached.has(trimmed)) return trimmed;
	}
	return null;
}

/**
 * Returns true inside the Tauri desktop app (`desktop/`): its files are already on disk there, so
 * it registers no service worker. Windows serves the app from `http://tauri.localhost`, macOS from
 * `tauri://localhost`.
 */
export function isDesktopApp(location: {
	readonly protocol: string;
	readonly hostname: string;
}): boolean {
	return location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
}
