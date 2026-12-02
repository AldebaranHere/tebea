// TM-M2a end-to-end tests: hidden /sandbox?mode=tm editor, Machine A build + reload + simulate
// on desktop and 360px phone, rejecting state checkbox, undo/redo, targets >= 44px, no horizontal
// page scroll at 360px, isolation from FSM/PDA, and axe accessibility scans.
import { expect, expectNoAxeViolations, test } from './fixtures.ts';
import type { Locator, Page } from '@playwright/test';

const press = (target: Locator, mobile: boolean) => (mobile ? target.tap() : target.click());
const panel = (page: Page) => page.getByRole('complementary', { name: 'Panel' });
const stateButton = (page: Page, name: string) =>
	page.getByRole('button', { name: new RegExp(`^State ${name}(,|$)`) });
const labelDialog = (page: Page) => page.locator('.tm-label-form[role="dialog"]');

async function openTm(page: Page): Promise<void> {
	await page.goto('/sandbox?mode=tm');
	await page.locator('.editor[data-ready]').waitFor();
	// An empty machine shows "Coba contoh" (TM-M2b); these tests start from an empty canvas.
	const card = page.getByRole('region', { name: 'Coba contoh' });
	const blank = card.getByRole('button', { name: 'Mulai dari kanvas kosong' });
	await expect(blank.or(page.getByRole('button', { name: /^State / }).first())).toBeVisible();
	if (await blank.isVisible()) await blank.click();
	await expect(panel(page)).toBeVisible();
}

async function addStateAt(page: Page, x: number, y: number, mobile: boolean): Promise<void> {
	const stage = page.locator('.stage svg');
	if (mobile) await stage.tap({ position: { x, y } });
	else await stage.click({ position: { x, y } });
}

async function addEdgeTransitions(
	page: Page,
	from: string,
	to: string,
	rows: { read: string; write: string; move: 'L' | 'R' | 'S' }[],
	mobile: boolean
): Promise<void> {
	await press(page.getByRole('button', { name: /^Tambah transisi/ }), mobile);
	await press(stateButton(page, from), mobile);
	await press(stateButton(page, to), mobile);
	const form = labelDialog(page);
	await expect(form).toBeVisible();

	for (let i = 0; i < rows.length; i++) {
		if (i > 0) {
			await press(form.getByRole('button', { name: '+ Transisi lain' }), mobile);
		}
		const row = rows[i]!;
		const readField = form.getByRole('textbox', { name: `Baris ${i + 1}, Baca` });
		const writeField = form.getByRole('textbox', { name: `Baris ${i + 1}, Tulis` });
		if (row.read === '❑') {
			await press(readField, mobile);
			await press(form.getByRole('button', { name: 'Ketik ❑' }), mobile);
		} else {
			await readField.fill(row.read);
		}
		if (row.write === '❑') {
			await press(writeField, mobile);
			await press(form.getByRole('button', { name: 'Ketik ❑' }), mobile);
		} else {
			await writeField.fill(row.write);
		}
		const moveNames = { L: 'Gerak kiri (L)', R: 'Gerak kanan (R)', S: 'Diam (S)' } as const;
		const moveGroup = form.getByRole('group', { name: `Baris ${i + 1}, Gerak` });
		await press(moveGroup.getByRole('button', { name: moveNames[row.move] }), mobile);
	}

	await press(form.getByRole('button', { name: 'Simpan' }), mobile);
	await expect(form).toHaveCount(0);
}

test.describe('TM-M2a: hidden Turing editor and simulation', () => {
	test('AC1: reachable only via ?mode=tm, never remembered, switcher item disabled, no Mesin saya leak', async ({
		page,
		isMobile
	}) => {
		if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
		await openTm(page);

		// Switcher displays Mesin Turing (TM), item stays disabled in popover.
		const trigger = page.locator('.switcher-trigger');
		await expect(trigger).toContainText('Mesin Turing (TM)');
		await press(trigger, isMobile);
		const popover = page.locator('.switcher-popover[role="listbox"]');
		await expect(popover).toBeVisible();
		await expect(popover.locator('.switcher-item.disabled')).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		await page.keyboard.press('Escape');

		// Only Simulasi tab is shown; no Tabel, Definisi, or Mesin saya button.
		await expect(panel(page).getByRole('tab')).toHaveCount(1);
		await expect(panel(page).getByRole('tab', { name: 'Simulasi' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(page.getByRole('button', { name: /^Mesin saya/ })).toHaveCount(0);

		// Navigating to /sandbox without ?mode=tm never restores 'tm'.
		await page.goto('/sandbox');
		await page.locator('.editor[data-ready]').waitFor();
		await expect(page.locator('.switcher-trigger')).toContainText('Mesin FSM');
		const savedMode = await page.evaluate(() => localStorage.getItem('tebea_sandbox_mode'));
		expect(savedMode).not.toBe('tm');
	});

	test('AC2 & AC3: build Machine A, reload, run ab (Diterima, bb), halting/rejecting, undo/redo, 44px targets, no 360px scroll, axe clean', async ({
		page,
		isMobile
	}) => {
		if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
		else await page.setViewportSize({ width: 1280, height: 800 });

		await openTm(page);
		await expectNoAxeViolations(page);

		// Build 4 states: q0, q1, q2, q3
		await press(page.getByRole('button', { name: /^Tambah state/ }), isMobile);
		if (isMobile) {
			await addStateAt(page, 60, 110, true);
			await addStateAt(page, 145, 110, true);
			await addStateAt(page, 230, 110, true);
			await addStateAt(page, 310, 110, true);
		} else {
			await addStateAt(page, 150, 200, false);
			await addStateAt(page, 300, 200, false);
			await addStateAt(page, 450, 200, false);
			await addStateAt(page, 600, 200, false);
		}
		await expect(page.locator('svg.world g.node')).toHaveCount(4);

		// Switch to Pilih, mark q0 as start (M) and q3 as halting (A)
		await press(page.getByRole('button', { name: /^Pilih/ }), isMobile);
		await press(stateButton(page, 'q0'), isMobile);
		await page.keyboard.press('m');
		await expect(stateButton(page, 'q0')).toHaveAttribute('aria-label', /start state/);

		await press(stateButton(page, 'q3'), isMobile);
		await page.keyboard.press('a');
		await expect(stateButton(page, 'q3')).toHaveAttribute('aria-label', /, state henti/);

		// Desktop context menu shows "State henti" (not "Accepting state")
		if (!isMobile) {
			await stateButton(page, 'q3').click({ button: 'right' });
			await expect(page.getByRole('menuitemcheckbox', { name: 'State henti' })).toBeVisible();
			await page.keyboard.press('Escape');
		}

		// Head block lists halting state q3 with rejecting checkbox "tolak (n)", undoable
		const rejectBox = panel(page).getByRole('checkbox', { name: 'tolak (n)' });
		await expect(rejectBox).toBeVisible();
		await expect(rejectBox).not.toBeChecked();
		await press(rejectBox, isMobile);
		await expect(rejectBox).toBeChecked();
		await expect(stateButton(page, 'q3')).toHaveAttribute('aria-label', /, state henti, menolak/);

		// Undo rejecting toggle -> unchecked, redo -> checked, undo -> back to accepting halting state
		await press(page.getByRole('button', { name: /^Urungkan/ }), isMobile);
		await expect(rejectBox).not.toBeChecked();
		await press(page.getByRole('button', { name: /^Ulangi/ }), isMobile);
		await expect(rejectBox).toBeChecked();
		await press(page.getByRole('button', { name: /^Urungkan/ }), isMobile);
		await expect(rejectBox).not.toBeChecked();

		// Add the 6 transitions of Machine A ("Ubah a menjadi b")
		await addEdgeTransitions(page, 'q0', 'q1', [{ read: '❑', write: '❑', move: 'R' }], isMobile);
		await addEdgeTransitions(
			page,
			'q1',
			'q1',
			[
				{ read: 'a', write: 'b', move: 'R' },
				{ read: 'b', write: 'b', move: 'R' }
			],
			isMobile
		);
		await addEdgeTransitions(page, 'q1', 'q2', [{ read: '❑', write: '❑', move: 'L' }], isMobile);
		await addEdgeTransitions(page, 'q2', 'q2', [{ read: 'b', write: 'b', move: 'L' }], isMobile);
		await addEdgeTransitions(page, 'q2', 'q3', [{ read: '❑', write: '❑', move: 'S' }], isMobile);

		// Wait for autosave, then reload and verify machine persisted
		await expect(page.getByText('Tersimpan')).toBeVisible();
		await page.reload();
		await page.locator('.editor[data-ready]').waitFor();
		await expect(page.locator('svg.world g.node')).toHaveCount(4);
		await expect(page.locator('svg.world g.edge')).toHaveCount(5);

		// Run "ab" in Simulasi
		const runPanel = panel(page).locator('.run');
		const inputField = runPanel.getByLabel('String masukan');
		await inputField.fill('ab');
		await press(runPanel.getByRole('button', { name: 'Jalankan' }), isMobile);

		// Wait for the 7-step playback to reach the accepting verdict
		const verdictBox = runPanel.locator('.verdict');
		await expect(verdictBox).toBeVisible({ timeout: 10_000 });
		await expect(verdictBox).toHaveAttribute('data-verdict', 'accepted');
		await expect(verdictBox).toContainText('Diterima');

		// Switch reading to function computer -> shows Keluaran: bb and no warning notes
		const funcRadio = runPanel.getByRole('radio', { name: 'mesin penghitung fungsi' });
		await press(funcRadio, isMobile);
		await expect(verdictBox).toContainText('Keluaran: bb');
		await expect(verdictBox).not.toContainText('Masih ada simbol lain');
		await expect(verdictBox).not.toContainText('Kepala tidak berhenti');

		// Tape strip and computation rows are visible
		await expect(runPanel.locator('.tape-block')).toBeVisible();
		await expect(runPanel.locator('.computation .head-char').first()).toBeVisible();

		// Add "ab" to test list -> shows Diterima and bb
		const testSection = panel(page).locator('.tests');
		await testSection.getByLabel('Tambah string').fill('ab');
		await press(testSection.getByRole('button', { name: 'Tambah' }), isMobile);
		await expect(testSection.locator('.rows li').first()).toContainText('Diterima');
		await expect(testSection.locator('.rows li').first()).toContainText('bb');

		// At 360px phone: verify zero horizontal page scroll and >= 44px touch targets
		if (isMobile) {
			const noOverflow = await page.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth
			);
			expect(noOverflow).toBe(true);

			const targets = [
				runPanel.getByRole('button', { name: 'Jalankan' }),
				runPanel.getByRole('button', { name: 'Kembali ke awal' }),
				runPanel.getByRole('button', { name: 'Langkah sebelumnya' }),
				runPanel.getByRole('button', { name: 'Langkah berikutnya' }),
				testSection.getByRole('button', { name: 'Tambah' })
			];
			for (const target of targets) {
				const box = (await target.boundingBox())!;
				expect(box.height).toBeGreaterThanOrEqual(44);
				expect(box.width).toBeGreaterThanOrEqual(44);
			}
		}

		// Final axe scan with tape, verdict, computation, and test list all visible
		await expectNoAxeViolations(page);
	});
});
