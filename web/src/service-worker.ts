/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { buildPrecacheList, matchCachePath, shouldHandleFetch } from './lib/offline/sw-helpers';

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

self.addEventListener('install', (event) => {
	// No skipWaiting(): a new build waits until old tabs close, so an open tab never
	// lazy-loads a chunk from a mismatched build.
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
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
	const cached = matchCachePath(url.pathname, PRECACHED);
	if (cached === null) return; // not ours: let the network handle it
	event.respondWith(
		caches.open(CACHE).then(async (cache) => {
			const hit = await cache.match(cached);
			return hit ?? fetch(req);
		})
	);
});
