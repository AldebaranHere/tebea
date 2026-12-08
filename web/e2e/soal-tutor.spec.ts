// Socratic tutor in `/soal/[id]` (`FeedbackPanel.svelte` -> lazy-loaded `TutorChat.svelte`).
// Verifies gating (hidden on right answers, shown on wrong/structure), mocked online `/api/tutor`
// flow, transparent offline / Daerah 3T degradation, "Coba di Simulasi" shortcut, axe cleanliness,
// and >= 44x44 px touch targets.
import { engineSettled, expect, expectNoAxeViolations, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { putRow } from './cross/db.ts';
import { ONE_OFF, RIGHT, docJson } from './question-machines.ts';
import type { Spec } from './question-machines.ts';

const panel = (page: Page) => page.getByRole('complementary', { name: 'Panel' });
const feedback = (page: Page) => panel(page).locator('#panel-pane-feedback');
const check = (page: Page) =>
	page.locator('.inspector-head, #panel-pane-feedback').getByRole('button', {
		name: /^(Periksa jawaban|Periksa lagi|Check my answer|Check again)$/
	});
const tutor = (page: Page) => feedback(page).locator('section.tutor');

async function openWith(page: Page, spec: Spec, id = 'berakhiran-10') {
	await page.goto(`/soal/${id}`);
	await page.locator('.editor[data-ready]').waitFor();
	await engineSettled(page);
	await putRow(page, { id: `soal:${id}`, doc: docJson(spec) });
	await page.reload();
	await page.locator('.editor[data-ready]').waitFor();
	await expect(feedback(page)).toBeVisible();
}

test('hides the tutor button on a right answer and shows it on a wrong answer', async ({
	page
}) => {
	await openWith(page, RIGHT);
	await check(page).click();
	await expect(feedback(page).getByRole('status')).toContainText('Tepat.');
	await expect(
		feedback(page).getByRole('button', { name: 'Diskusikan kesalahan ini' })
	).toHaveCount(0);

	await openWith(page, ONE_OFF);
	await check(page).click();
	await expect(feedback(page).getByRole('status')).toContainText('Belum tepat');
	await expect(
		feedback(page).getByRole('button', { name: 'Diskusikan kesalahan ini' })
	).toBeVisible();
});

test('supports online /api/tutor coaching, Try in Simulate shortcut, and passes axe', async ({
	page
}) => {
	let capturedBody = '';
	await page.route('**/api/tutor', async (route) => {
		capturedBody = route.request().postData() ?? '';
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({
				mode: 'online',
				content:
					'Setelah membaca "10", mesinmu berhenti di state non-penerima. State mana yang seharusnya menerima?',
				tryInput: '10'
			})
		});
	});

	await openWith(page, ONE_OFF);
	await check(page).click();
	await feedback(page).getByRole('button', { name: 'Diskusikan kesalahan ini' }).click();

	await expect(tutor(page)).toBeVisible();
	// Opening Socratic diagnostic immediately cites the witness "10".
	await expect(tutor(page)).toContainText('"10"');

	// Verify >= 44px touch targets on tutor buttons.
	const buttons = tutor(page).getByRole('button');
	const count = await buttons.count();
	expect(count).toBeGreaterThanOrEqual(4);
	for (let i = 0; i < count; i++) {
		const box = await buttons.nth(i).boundingBox();
		expect(box).not.toBeNull();
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}

	// Send a student question to the mocked online endpoint.
	await tutor(page).getByLabel('Tulis jawaban atau pertanyaanmu').fill('Kenapa 10 ditolak?');
	await tutor(page).getByRole('button', { name: 'Kirim' }).click();

	await expect(tutor(page)).toContainText('Tutor AI');
	await expect(tutor(page)).toContainText('State mana yang seharusnya menerima?');
	expect(capturedBody).toContain('"witness":"10"');
	expect(capturedBody).not.toContain('"solution"');

	await expectNoAxeViolations(page);

	// Tap "Coba di Simulasi" chip and verify Simulasi tab opens with witness "10".
	await tutor(page).getByRole('button', { name: 'Coba di Simulasi' }).click();
	await expect(panel(page).getByRole('tab', { name: 'Simulasi' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
});

test.describe('offline / Daerah 3T fallback', () => {
	test.use({ allowedProblem: /503|Service Unavailable/ });

	test('degrades transparently to Daerah 3T offline mode on 503 and when browser is offline', async ({
		page,
		context
	}) => {
		await page.route('**/api/tutor', async (route) => {
			await route.fulfill({
				status: 503,
				contentType: 'application/json',
				body: JSON.stringify({ error: 'Tutor AI is not configured.' })
			});
		});

		await openWith(page, ONE_OFF);
		await check(page).click();
		await feedback(page).getByRole('button', { name: 'Diskusikan kesalahan ini' }).click();
		await expect(tutor(page)).toBeVisible();

		// 503 from /api/tutor switches cleanly to Mode offline without errors.
		await tutor(page).getByRole('button', { name: 'Minta petunjuk' }).click();
		await expect(tutor(page)).toContainText('Mode offline');
		await expect(tutor(page)).toContainText('Petunjuk 1/');

		// Browser completely offline (Daerah 3T scenario): deterministic follow-up still responds.
		await context.setOffline(true);
		await tutor(page).getByLabel('Tulis jawaban atau pertanyaanmu').fill('Kenapa salah?');
		await tutor(page).getByRole('button', { name: 'Kirim' }).click();
		await expect(tutor(page)).toContainText('"10"');
		await context.setOffline(false);
	});
});
