// The service worker precaches the whole site, so it still works with the network off.
import { expect, test } from './fixtures.ts';

test.use({ serviceWorkers: 'allow' });

test('works offline after one visit', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	// Precaching runs on install; wait until the question page is in the cache.
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const keys = await caches.keys();
				const name = keys[0];
				if (name === undefined) return false;
				return Boolean(await (await caches.open(name)).match('/soal'));
			})
		)
		.toBe(true);
	await page.reload(); // now controlled by the worker
	await context.setOffline(true);

	for (const path of ['/sandbox', '/sandbox?mode=tm', '/sandbox?mode=pda', '/soal', '/panduan']) {
		await page.goto(path);
		await expect(page.locator('h1, [role="application"], main').first()).toBeVisible();
	}

	const res = await page.evaluate(async () => {
		const r = await fetch('/soal/berakhiran-10/jawaban.json');
		return r.ok;
	});
	expect(res).toBe(true);
});
