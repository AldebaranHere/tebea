// TM-M3 end-to-end: the number of tapes, the label form and table of each tape, the two-tape copy
// machine, five tapes on a 360 px phone without horizontal page scroll, and the refused .jff.
import { expect, expectNoAxeViolations, test } from './fixtures.ts';
import type { Locator, Page } from '@playwright/test';

const press = (target: Locator, mobile: boolean) => (mobile ? target.tap() : target.click());
const panel = (page: Page) => page.getByRole('complementary', { name: 'Panel' });
const card = (page: Page) => page.getByRole('region', { name: 'Coba contoh' });
const list = (page: Page) => page.getByRole('dialog', { name: 'Mesin saya' });
const noSideScroll = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const tab = (page: Page, name: string, mobile: boolean) =>
	press(panel(page).getByRole('tab', { name }), mobile);
const tapes = (page: Page) => panel(page).getByRole('combobox', { name: 'Jumlah pita' });

async function openTm(page: Page, mobile: boolean): Promise<void> {
	if (mobile) await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/sandbox?mode=tm');
	await page.locator('.editor[data-ready]').waitFor();
}

/** The two-tape copy machine of the task, as a JSON file. */
function copyFile() {
	const action = (read: string | null, write: string | null, move: string) => ({
		read,
		write,
		move
	});
	const state = (id: number, name: string) => ({ id, name, x: 100 + 160 * id, y: 160 });
	const row = (from: number, to: number, ...actions: ReturnType<typeof action>[]) => ({
		from,
		to,
		actions
	});
	const doc = {
		schemaVersion: 1,
		kind: 'tm',
		title: 'Salin',
		tapes: 2,
		headStart: 'blankBefore',
		inputAlphabet: ['a', 'b'],
		tapeAlphabet: ['a', 'b'],
		states: [state(0, 's0'), state(1, 'q'), state(2, 'h')],
		start: 0,
		accepting: [2],
		rejecting: [],
		transitions: [
			row(0, 1, action(null, null, 'R'), action(null, null, 'S')),
			row(1, 2, action(null, null, 'S'), action(null, null, 'S')),
			row(1, 1, action('a', 'a', 'R'), action(null, 'a', 'R')),
			row(1, 1, action('b', 'b', 'R'), action(null, 'b', 'R'))
		],
		nextStateId: 3
	};
	return {
		name: 'salin.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(doc))
	};
}

async function openCopy(page: Page, mobile: boolean): Promise<void> {
	await openTm(page, mobile);
	await press(card(page).getByRole('button', { name: 'Mulai dari kanvas kosong' }), mobile);
	if (mobile) await press(page.getByRole('button', { name: /^Mesin saya \(\d+\)$/ }), mobile);
	else await page.getByRole('button', { name: /^Mesin saya \(\d+\)$/ }).click();
	await list(page).locator('input[type="file"]').setInputFiles(copyFile());
	await expect(list(page)).toBeHidden();
	await expect(page.getByRole('button', { name: /^State h(,|$)/ })).toBeVisible();
}

test('the two-tape copy machine runs, with one row for each tape', async ({ page, isMobile }) => {
	await openCopy(page, isMobile);
	await tab(page, 'Simulasi', isMobile);
	const run = panel(page).locator('.run');
	await run.getByLabel('String masukan').fill('ab');
	await press(run.getByRole('button', { name: 'Jalankan' }), isMobile);
	await expect(run.locator('.verdict')).toHaveAttribute('data-verdict', 'accepted', {
		timeout: 15_000
	});
	await expect(run.getByRole('region', { name: /^Pita [12]$/ })).toHaveCount(2);
	await press(run.getByRole('radio', { name: 'mesin penghitung fungsi' }), isMobile);
	await expect(run.locator('.verdict')).toContainText('Masih ada simbol lain di pita.');
	expect(await noSideScroll(page)).toBe(true);
	await expectNoAxeViolations(page);

	await tab(page, 'Definisi', isMobile);
	await expect(panel(page).getByText('((s0, (❑, ❑)), (q, (❑, ❑), (R, S)))')).toBeVisible();
});

test('five tapes: table, label form, tape rows and undo, without horizontal page scroll', async ({
	page,
	isMobile
}) => {
	await openCopy(page, isMobile);
	await tab(page, 'Tabel', isMobile);
	await tapes(page).selectOption('5');
	const cell = (name: string) => panel(page).getByRole('combobox', { name });
	await cell('Baris 1, Tulis pita 5').selectOption('a');
	await expect(cell('Baris 1, Tulis pita 5')).toHaveValue('a');
	expect(await noSideScroll(page)).toBe(true);
	await expectNoAxeViolations(page);

	await tab(page, 'Simulasi', isMobile);
	const run = panel(page).locator('.run');
	await run.getByLabel('String masukan').fill('ab');
	await press(run.getByRole('button', { name: 'Jalankan' }), isMobile);
	await expect(run.getByRole('region', { name: /^Pita [1-5]$/ })).toHaveCount(5);
	await expect(run.locator('.verdict')).toBeVisible({ timeout: 15_000 });
	expect(await noSideScroll(page)).toBe(true);
	await expectNoAxeViolations(page);

	// The label form has one block for each tape.
	await press(page.getByRole('button', { name: /^Tambah transisi/ }), isMobile);
	const state = (name: string) =>
		page.getByRole('button', { name: new RegExp(`^State ${name}(,|$)`) });
	await press(state('s0'), isMobile);
	await press(state('h'), isMobile);
	const form = page.locator('.tm-label-form[role="dialog"]');
	await expect(form.getByRole('textbox')).toHaveCount(10);
	await form.getByRole('textbox', { name: 'Baris 1, Baca pita 4' }).fill('b');
	const move = form.getByRole('group', { name: 'Baris 1, Gerak pita 4' });
	await press(move.getByRole('button', { name: 'Gerak kiri (L)' }), isMobile);
	expect(await noSideScroll(page)).toBe(true);
	await expectNoAxeViolations(page);
	await press(form.getByRole('button', { name: 'Simpan' }), isMobile);
	await expect(form).toHaveCount(0);
	await tab(page, 'Definisi', isMobile);
	await expect(panel(page).getByText('(❑, ❑, ❑, b, ❑)')).toBeVisible();

	// Fewer tapes drops the last ones in one step, and one Urungkan brings them back.
	await tapes(page).selectOption('1');
	await expect(page.getByText(/Jumlah pita sekarang 1/).first()).toBeVisible();
	await press(page.getByRole('button', { name: /^Urungkan/ }).first(), isMobile);
	await expect(tapes(page)).toHaveValue('5');
});

test('a machine with two tapes is not written as .jff, and says why', async ({
	page,
	isMobile
}) => {
	await openCopy(page, isMobile);
	if (isMobile) {
		await page.getByRole('button', { name: /^Mesin saya \(\d+\)$/ }).tap();
		await list(page).getByRole('button', { name: 'Tindakan untuk Salin' }).tap();
		await list(page).getByRole('button', { name: 'Unduh', exact: true }).tap();
	} else {
		await page.getByRole('button', { name: 'Unduh', exact: true }).click();
	}
	const dialog = page.getByRole('dialog', { name: 'Unduh mesin Turing' });
	await press(dialog.getByRole('button', { name: 'Unduh .jff' }), isMobile);
	await expect(dialog).toContainText('lebih dari satu pita belum didukung');
});
