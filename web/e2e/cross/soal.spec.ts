// The list of questions in every engine (Q3a). The filters are native dropdowns (radio buttons in the
// sheet of a phone), and the address is changed with the History API, which the engines do in their
// own ways; the details are in e2e/soal-list.spec.ts (Chrome).
import { expect, test } from '../fixtures.ts';

// WebKit's native <select> UA shadow DOM triggers a spurious style-src-attr CSP error when
// style-src-attr is restricted without 'unsafe-inline'. Allow only that exact message in WebKit.
test.use({
	allowedProblem: async ({ browserName }, use) => {
		await use(
			browserName === 'webkit'
				? /^console error: Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy\.$/
				: undefined
		);
	}
});

test('lists the questions, filters them, and keeps the filter in the address', async ({
	page,
	isMobile
}) => {
	await page.goto('/soal');
	await expect(page.getByRole('heading', { level: 1, name: 'Soal' })).toBeVisible();
	const card = (title: string) =>
		page.getByRole('article').filter({ has: page.getByRole('heading', { name: title }) });
	await expect(card('String yang diakhiri 10')).toBeVisible();
	if (isMobile) {
		await page.getByRole('button', { name: /^Filter \(\d+\)$/ }).tap();
		const sheet = page.getByRole('dialog', { name: 'Filter soal' });
		await sheet
			.getByRole('group', { name: 'Jenis' })
			.getByRole('radio', { name: 'Buat NDFSM', exact: true })
			.check({ force: true });
		await sheet.getByRole('button', { name: 'Terapkan' }).tap();
	} else {
		await page.locator('.filters').getByLabel('Jenis').selectOption({ label: 'Buat NDFSM' });
	}
	await expect(card('String yang mengandung 101')).toBeVisible();
	await expect(card('Jumlah a genap')).toHaveCount(0);
	await expect(page).toHaveURL(/\/soal\?jenis=build-ndfsm$/);
	await page.reload();
	await expect(card('Jumlah a genap')).toHaveCount(0);
	await expect(card('String yang mengandung 101')).toBeVisible();
});
