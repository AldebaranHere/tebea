// TM-M2b end-to-end: the examples, the Tabel and Definisi tabs by keyboard, "Mesin saya" in the
// Turing mode, download and open, and a 360 px phone without horizontal page scroll.
import { readFileSync } from 'node:fs';
import { expect, expectNoAxeViolations, openSandbox, test } from './fixtures.ts';
import { records } from './cross/db.ts';
import type { Locator, Page } from '@playwright/test';

const press = (target: Locator, mobile: boolean) => (mobile ? target.tap() : target.click());
const panel = (page: Page) => page.getByRole('complementary', { name: 'Panel' });
const card = (page: Page) => page.getByRole('region', { name: 'Coba contoh' });
const list = (page: Page) => page.getByRole('dialog', { name: 'Mesin saya' });
const openList = (page: Page) => page.getByRole('button', { name: /^Mesin saya \(\d+\)$/ });
const state = (page: Page, name: string) =>
	page.getByRole('button', { name: new RegExp(`^State ${name}(,|$)`) });

async function openTm(page: Page, mobile: boolean): Promise<void> {
	if (mobile) await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/sandbox?mode=tm');
	await page.locator('.editor[data-ready]').waitFor();
}

async function openExample(page: Page, name: RegExp, mobile: boolean): Promise<void> {
	await press(card(page).getByRole('button', { name }), mobile);
	await expect(card(page)).toHaveCount(0);
	await expect(panel(page)).toBeVisible();
}

const noSideScroll = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Presses a control with the keyboard only. */
async function enter(target: Locator): Promise<void> {
	await target.focus();
	await target.press('Enter');
}

async function chooseTab(page: Page, name: string, mobile: boolean): Promise<void> {
	await press(panel(page).getByRole('tab', { name }), mobile);
}

test('each example opens and runs with its verdict, and the head cell stays in view', async ({
	page,
	isMobile
}) => {
	await openTm(page, isMobile);
	if (!isMobile) await page.setViewportSize({ width: 1024, height: 720 });
	await expectNoAxeViolations(page);
	await openExample(page, /^Awal sama dengan akhir/, isMobile);
	await chooseTab(page, 'Simulasi', isMobile);

	const run = panel(page).locator('.run');
	await run.getByLabel('String masukan').fill('abababababababab');
	await press(run.getByRole('button', { name: 'Jalankan' }), isMobile);
	await expect(run.locator('.verdict')).toHaveAttribute('data-verdict', 'rejected', {
		timeout: 30_000
	});
	// A panel narrower than the tape: the strip is made narrower than the nine cells, and only a strip
	// that scrolls itself keeps the head cell in it.
	await run.locator('.tape-scroll').evaluate((box) => (box.style.width = '120px'));
	await expect
		.poll(() =>
			run.locator('.tape-scroll').evaluate((box) => {
				const head = box.querySelector('[data-head]')!.getBoundingClientRect();
				const view = box.getBoundingClientRect();
				return head.left >= view.left - 1 && head.right <= view.right + 1;
			})
		)
		.toBe(true);
	expect(await noSideScroll(page)).toBe(true);
});

test('the table does what the canvas does, by keyboard, and the definition follows', async ({
	page,
	isMobile
}) => {
	await openTm(page, isMobile);
	await press(card(page).getByRole('button', { name: 'Mulai dari kanvas kosong' }), isMobile);
	await chooseTab(page, 'Tabel', isMobile);

	const input = panel(page).getByRole('group', { name: 'Alfabet input Σ' });
	const tape = panel(page).getByRole('group', { name: 'Alfabet pita Γ' });
	await input.getByRole('textbox').fill('a');
	await input.getByRole('textbox').press('Enter');
	await tape.getByRole('textbox').fill('X');
	await tape.getByRole('textbox').press('Enter');
	await expect(tape.getByRole('listitem')).toHaveText(['a', 'X']);

	// Out of the input alphabet only: the tape alphabet keeps the symbol.
	await enter(input.getByRole('button', { name: 'Keluarkan a dari alfabet input' }));
	await expect(input.getByRole('listitem')).toHaveCount(0);
	await expect(tape.getByRole('listitem')).toHaveText(['a', 'X']);

	const states = panel(page).getByRole('group', { name: 'State', exact: true });
	await enter(states.getByRole('button', { name: '+ State' }));
	await enter(states.getByRole('button', { name: '+ State' }));
	await enter(states.getByRole('button', { name: 'q1', exact: true }));
	await states.getByRole('textbox', { name: 'Nama state' }).fill('h');
	await states.getByRole('textbox', { name: 'Nama state' }).press('Enter');
	await states.getByRole('radio', { name: 'q0: start state' }).press('Space');
	await states.getByRole('checkbox', { name: 'h: state tolak' }).press('Space');
	await expect(states.getByRole('checkbox', { name: 'h: state henti' })).toBeChecked();

	await enter(panel(page).getByRole('button', { name: '+ Transisi', exact: true }));
	const field = (name: string) => panel(page).getByRole('combobox', { name: `Baris 1, ${name}` });
	await field('Tulis').selectOption('X');
	await field('Dari').selectOption({ label: 'q0' });
	await field('Ke').selectOption({ label: 'h' });
	await expect(panel(page).getByRole('heading', { name: 'Transisi (1)' })).toBeVisible();
	await field('Gerak').selectOption('L');
	await expect(field('Gerak')).toHaveValue('L');

	if (isMobile) expect(await noSideScroll(page)).toBe(true);
	for (const target of [
		field('Baca'),
		panel(page).getByRole('button', { name: 'Hapus baris 1' }),
		states.getByRole('checkbox', { name: 'h: state henti' })
	]) {
		const box = (await target.boundingBox())!;
		expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
	}
	await expectNoAxeViolations(page);

	await chooseTab(page, 'Definisi', isMobile);
	await expect(panel(page).getByText('M = (K, Σ, Γ, δ, s, H)')).toBeVisible();
	await expect(panel(page).getByText('((q0, ❑), (h, X, L))')).toBeVisible();
	await expectNoAxeViolations(page);

	await chooseTab(page, 'Tabel', isMobile);
	await enter(panel(page).getByRole('button', { name: 'Hapus baris 1' }));
	await expect(panel(page).getByRole('heading', { name: 'Transisi (0)' })).toBeVisible();
	await enter(panel(page).getByRole('button', { name: 'Hapus state h' }));
	await expect(states.getByRole('radio')).toHaveCount(1);
});

test('"Mesin saya" lists Turing machines in the Turing mode only', async ({ page, isMobile }) => {
	await openSandbox(page);
	await openTm(page, isMobile);
	await openExample(page, /^Tambah satu/, isMobile);

	await press(openList(page), isMobile);
	const rows = list(page).getByRole('listitem');
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText('Tambah satu');
	await expect(rows.first()).toContainText('TM');

	await press(list(page).getByRole('button', { name: 'Tindakan untuk Tambah satu' }), isMobile);
	await expect(list(page).getByRole('button', { name: 'Bagikan' })).toHaveCount(0);
	await press(list(page).getByRole('button', { name: 'Duplikat' }), isMobile);
	await expect(rows).toHaveCount(2);

	const copy = 'Tambah satu (salinan)';
	await press(list(page).getByRole('button', { name: `Tindakan untuk ${copy}` }), isMobile);
	await press(list(page).getByRole('button', { name: 'Ubah nama' }), isMobile);
	await list(page).getByRole('textbox').fill('Salinan saya');
	await list(page).getByRole('textbox').press('Enter');
	await expect(list(page).getByText('Salinan saya')).toBeVisible();

	await press(
		list(page)
			.getByRole('button', { name: /^Salinan saya/ })
			.first(),
		isMobile
	);
	await expect(list(page)).toBeHidden();
	await expect(page.getByText('Salinan saya').first()).toBeVisible();

	await press(openList(page), isMobile);
	await press(list(page).getByRole('button', { name: 'Tindakan untuk Salinan saya' }), isMobile);
	await press(list(page).getByRole('button', { name: 'Hapus', exact: true }), isMobile);
	await expect(rows).toHaveCount(1);

	await press(list(page).getByRole('button', { name: 'Mesin baru' }), isMobile);
	await expect(list(page)).toBeHidden();
	await expect(card(page)).toBeVisible();

	// The finite automaton mode lists no Turing machine.
	await page.goto('/sandbox');
	await page.locator('.editor[data-ready]').waitFor();
	await press(openList(page), isMobile);
	await expect(list(page).getByText('Tambah satu')).toHaveCount(0);
	await expect(list(page).getByText('TM', { exact: true })).toHaveCount(0);
});

test('download then open gives the machine back, and only the Turing mode opens it', async ({
	page,
	isMobile
}) => {
	await openTm(page, isMobile);
	await openExample(page, /^Ubah a menjadi b/, isMobile);

	if (isMobile) {
		await openList(page).tap();
		await list(page).getByRole('button', { name: 'Tindakan untuk Ubah a menjadi b' }).tap();
		await list(page).getByRole('button', { name: 'Unduh', exact: true }).tap();
	} else {
		await page.getByRole('button', { name: 'Unduh', exact: true }).click();
	}
	const dialog = page.getByRole('dialog', { name: 'Unduh mesin Turing' });
	await expectNoAxeViolations(page);

	const take = async (name: string) => {
		const waiting = page.waitForEvent('download');
		await press(dialog.getByRole('button', { name }), isMobile);
		const done = await waiting;
		return { name: done.suggestedFilename(), buffer: readFileSync(await done.path()) };
	};
	const json = await take('Unduh JSON');
	const jff = await take('Unduh .jff');
	await expect(dialog).toContainText('Ditambah satu state awal');
	await press(dialog.getByRole('button', { name: 'Tutup' }), isMobile);

	for (const file of [json, jff]) {
		await press(openList(page), isMobile);
		await list(page)
			.locator('input[type="file"]')
			.setInputFiles({ mimeType: 'application/octet-stream', ...file });
		await expect(list(page)).toBeHidden();
		await expect(page.locator('.notice')).toContainText('File dibuka sebagai mesin baru');
		await expect(state(page, 'h')).toBeVisible();
		await chooseTab(page, 'Simulasi', isMobile);
		const run = panel(page).locator('.run');
		await run.getByLabel('String masukan').fill('ab');
		await press(run.getByRole('button', { name: 'Jalankan' }), isMobile);
		await expect(run.locator('.verdict')).toHaveAttribute('data-verdict', 'accepted', {
			timeout: 15_000
		});
	}
	expect((await records(page)).filter((row) => row.type === 'tm')).toHaveLength(3);

	// Elsewhere the same file is refused, and nothing is written.
	await page.goto('/sandbox');
	await page.locator('.editor[data-ready]').waitFor();
	const before = (await records(page)).length;
	await press(openList(page), isMobile);
	await list(page)
		.locator('input[type="file"]')
		.setInputFiles({ mimeType: 'application/octet-stream', ...json });
	await expect(list(page).getByRole('alert')).toBeVisible();
	expect((await records(page)).length).toBe(before);
});
