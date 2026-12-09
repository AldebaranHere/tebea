/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';
import {
	buildPrecacheList,
	extractWorkerAssetPaths,
	isImmutableAssetPath,
	matchCachePath,
	shouldHandleFetch
} from './lib/offline/sw-helpers';

declare const self: ServiceWorkerGlobalScope;

// Manifest paths are relative to the base (no leading slash); the cache keys are pathnames.
const toPathname = ({ path }: { path: string }) => (path.startsWith('/') ? path : `/${path}`);

const CACHE = `tebea-cache-${version}`;
const ASSETS = buildPrecacheList(
	immutable.map(toPathname),
	assets.map(toPathname),
	prerendered.map(toPathname)
);
const PRECACHED = new Set(ASSETS);
// Small concurrency keeps HTTP/1.1 connection slots free for active page/worker loads.
const PRECACHE_BATCH_SIZE = 3;

async function precacheAll(): Promise<void> {
	const cache = await caches.open(CACHE);
	const workerWasmAssets = new Set<string>();

	for (let i = 0; i < ASSETS.length; i += PRECACHE_BATCH_SIZE) {
		const batch = ASSETS.slice(i, i + PRECACHE_BATCH_SIZE);
		await Promise.all(
			batch.map(async (path) => {
				const res = await fetch(path);
				if (!res.ok) throw new Error(`Precache failed (${res.status}) for ${path}`);
				if (path.includes('/workers/') && path.endsWith('.js')) {
					const text = await res.clone().text();
					for (const wasmPath of extractWorkerAssetPaths(path, text)) {
						workerWasmAssets.add(wasmPath);
					}
				}
				await cache.put(path, res);
			})
		);
	}

	// Precache nested worker `.wasm` assets omitted from SvelteKit's `$app/manifest`.
	const extras = [...workerWasmAssets].filter((p) => !PRECACHED.has(p));
	for (let i = 0; i < extras.length; i += PRECACHE_BATCH_SIZE) {
		const batch = extras.slice(i, i + PRECACHE_BATCH_SIZE);
		await Promise.all(
			batch.map(async (path) => {
				const res = await fetch(path);
				if (!res.ok) throw new Error(`Precache failed (${res.status}) for ${path}`);
				await cache.put(path, res);
			})
		);
	}
}

self.addEventListener('install', (event) => {
	// No skipWaiting(): a new build waits until old tabs close, so an open tab never
	// lazy-loads a chunk from a mismatched build.
	event.waitUntil(precacheAll());
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
	);
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (
		!shouldHandleFetch({
			method: req.method,
			url: req.url,
			origin: self.location.origin,
			hasRangeHeader: req.headers.has('range')
		})
	)
		return;
	const url = new URL(req.url);
	const matched = matchCachePath(url.pathname, PRECACHED);
	const cacheKey = matched ?? (isImmutableAssetPath(url.pathname) ? url.pathname : null);
	if (cacheKey === null) return; // not ours: let the network handle it
	event.respondWith(
		caches.open(CACHE).then(async (cache) => {
			const hit = await cache.match(cacheKey);
			if (hit) return hit;
			const res = await fetch(req);
			if (res.ok && isImmutableAssetPath(cacheKey)) {
				await cache.put(cacheKey, res.clone());
			}
			return res;
		})
	);
});
