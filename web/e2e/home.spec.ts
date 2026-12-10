// The home page, on the production build. It is a landing page with a demo of its own: it never
// starts the engine, so it loads no worker and no WASM file. The engine is checked on /tentang
// (engine.spec.ts and the smoke test).
import { expectNoAxeViolations, expect, test } from './fixtures.ts';

test('the home page runs its demo without starting the engine', async ({ page }) => {
	const wasm: string[] = [];
	page.on('request', (request) => {
		if (request.url().endsWith('.wasm')) wasm.push(request.url());
	});
	await page.goto('/');
	await expect(
		page.getByRole('heading', {
			level: 1,
			name: 'Teman Eksplorasi Bahasa dan Eksperimen Automata'
		})
	).toBeVisible();
	await page.getByRole('button', { name: '101', exact: true }).click();
	await expect(page.locator('.verdict')).toContainText('Ditolak');
	await expect(page.locator('.rows li')).toHaveText(['q0 –1→ q1', 'q1 –0→ q2', 'q2 –1→ q1']);
	await page.waitForLoadState('networkidle');
	expect(page.workers()).toHaveLength(0);
	expect(wasm).toEqual([]);
	await expect(page.getByText('Engine berhenti.')).toHaveCount(0);
});

test('the home page has no accessibility violations', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await expectNoAxeViolations(page);
});
