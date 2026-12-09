import { describe, expect, it } from 'vitest';
import {
	buildPrecacheList,
	extractWorkerAssetPaths,
	isImmutableAssetPath,
	isDesktopApp,
	matchCachePath,
	shouldHandleFetch
} from './sw-helpers.ts';

describe('buildPrecacheList', () => {
	it('combines build, prerendered, and public static files without duplicates', () => {
		const list = buildPrecacheList(
			['/_app/immutable/entry/app.js', '/_app/immutable/assets/engine.wasm'],
			['/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png'],
			['/', '/sandbox', '/soal/berakhiran-10/jawaban.json', '/_app/immutable/entry/app.js']
		);

		expect(list).toEqual([
			'/_app/immutable/entry/app.js',
			'/_app/immutable/assets/engine.wasm',
			'/favicon.svg',
			'/manifest.webmanifest',
			'/icons/icon-192.png',
			'/',
			'/sandbox',
			'/soal/berakhiran-10/jawaban.json'
		]);
	});

	it('excludes Cloudflare _headers and dotfiles like .gitkeep from static files', () => {
		const list = buildPrecacheList(
			[],
			['/_headers', '/.gitkeep', '/icons/.gitkeep', '/favicon.svg'],
			['/']
		);

		expect(list).toEqual(['/favicon.svg', '/']);
	});
});

describe('shouldHandleFetch', () => {
	const origin = 'https://tebea.example';

	it('accepts same-origin GET requests without a Range header', () => {
		expect(
			shouldHandleFetch({
				method: 'GET',
				url: 'https://tebea.example/sandbox?mode=tm',
				origin,
				hasRangeHeader: false
			})
		).toBe(true);
	});

	it('rejects non-GET methods, cross-origin requests, invalid URLs, and Range requests', () => {
		expect(
			shouldHandleFetch({
				method: 'POST',
				url: 'https://tebea.example/sandbox',
				origin,
				hasRangeHeader: false
			})
		).toBe(false);
		expect(
			shouldHandleFetch({
				method: 'GET',
				url: 'https://github.com/AldebaranHere/tebea',
				origin,
				hasRangeHeader: false
			})
		).toBe(false);
		expect(
			shouldHandleFetch({
				method: 'GET',
				url: 'https://tebea.example/sandbox',
				origin,
				hasRangeHeader: true
			})
		).toBe(false);
		expect(
			shouldHandleFetch({
				method: 'GET',
				url: 'not a valid url',
				origin,
				hasRangeHeader: false
			})
		).toBe(false);
	});
});

describe('matchCachePath', () => {
	const precached = new Set([
		'/',
		'/sandbox',
		'/soal',
		'/soal/berakhiran-10',
		'/soal/berakhiran-10/jawaban.json',
		'/panduan/berakhiran-x',
		'/_app/immutable/assets/engine.wasm'
	]);

	it('returns the exact pathname when precached, ignoring search queries', () => {
		expect(matchCachePath('/sandbox?mode=tm', precached)).toBe('/sandbox');
		expect(matchCachePath('/sandbox?contoh=berakhiran-01', precached)).toBe('/sandbox');
		expect(matchCachePath('/soal?minggu=1&jenis=build-dfsm', precached)).toBe('/soal');
		expect(matchCachePath('/soal/berakhiran-10/jawaban.json', precached)).toBe(
			'/soal/berakhiran-10/jawaban.json'
		);
	});

	it('strips a trailing slash on non-root routes when the unslashed route is precached', () => {
		expect(matchCachePath('/sandbox/', precached)).toBe('/sandbox');
		expect(matchCachePath('/soal/berakhiran-10/?foo=1', precached)).toBe('/soal/berakhiran-10');
		expect(matchCachePath('/', precached)).toBe('/');
	});

	it('returns null for uncached paths', () => {
		expect(matchCachePath('/unknown-route', precached)).toBeNull();
		expect(matchCachePath('/soal/missing/jawaban.json', precached)).toBeNull();
	});
});

describe('isDesktopApp', () => {
	it('is true for the Tauri origins on Windows and macOS', () => {
		expect(isDesktopApp({ protocol: 'http:', hostname: 'tauri.localhost' })).toBe(true);
		expect(isDesktopApp({ protocol: 'https:', hostname: 'tauri.localhost' })).toBe(true);
		expect(isDesktopApp({ protocol: 'tauri:', hostname: 'localhost' })).toBe(true);
	});

	it('is false for the website and the dev server', () => {
		expect(isDesktopApp({ protocol: 'https:', hostname: 'tebea.pages.dev' })).toBe(false);
		expect(isDesktopApp({ protocol: 'http:', hostname: 'localhost' })).toBe(false);
		expect(isDesktopApp({ protocol: 'https:', hostname: 'tauri.localhost.example.com' })).toBe(
			false
		);
	});
});

describe('extractWorkerAssetPaths', () => {
	it('resolves worker-relative wasm assets against the worker directory', () => {
		const source =
			'const u = new URL(`assets/engine_wasm_bg-D3A_FvKX.wasm`, self.location); const v = "assets/engine_wasm_bg-D3A_FvKX.wasm";';
		expect(extractWorkerAssetPaths('/_app/immutable/workers/worker-BrUS_2oL.js', source)).toEqual([
			'/_app/immutable/workers/assets/engine_wasm_bg-D3A_FvKX.wasm'
		]);
	});

	it('returns an empty list when no wasm asset is referenced', () => {
		expect(
			extractWorkerAssetPaths('/_app/immutable/workers/layout.worker-DvXNapDG.js', 'export {}')
		).toEqual([]);
	});
});

describe('isImmutableAssetPath', () => {
	it('matches only content-hashed immutable build paths', () => {
		expect(isImmutableAssetPath('/_app/immutable/workers/assets/engine_wasm_bg-123.wasm')).toBe(
			true
		);
		expect(isImmutableAssetPath('/sandbox')).toBe(false);
		expect(isImmutableAssetPath('/service-worker.js')).toBe(false);
	});
});
