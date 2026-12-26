import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addOp, addPdf, closeEditor, closePanel, dropFiles, openApp, openPanel } from './helpers.mjs';
import { ROT6_JPG } from '../photo-fixtures.mjs';

// Automatic accessibility check (axe, WCAG 2.1 A and AA rules) of every screen, light and dark.
// axe finds about a third of real problems; keyboard use and screen readers are checked by hand
// (see test-plan.html).

// With less motion asked for, nothing slides or fades, so axe measures colours as they end up
// (in the middle of a fade, a button can look too pale).
test.use({ reducedMotion: 'reduce' });

async function problems(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.map(v => `${v.id}: ${v.help} → ${v.nodes.slice(0, 4).map(n => n.target.join(' ')).join(' | ')}`);
}

for (const theme of ['light', 'dark']) {
  test(`no problems axe can find on any screen (${theme})`, async ({ page }) => {
    await page.addInitScript(t => { try { localStorage.setItem('qpdf-theme', t); } catch {} }, theme);
    await openApp(page);
    expect(await problems(page), 'home').toEqual([]);

    await page.locator('#help').click();
    await expect(page.locator('dialog[open]')).toBeVisible();
    expect(await problems(page), '說明').toEqual([]);
    await page.locator('dialog[open]').getByRole('button', { name: '知道了' }).click();

    await addPdf(page, { pages: 2 });
    // An error message (a file without embedded images): a bar that stays until closed.
    await openPanel(page, 'out');
    await page.locator('label:has(> input[name="fmt"][value="embed"])').click();
    await closePanel(page);
    await page.locator('#export').click();
    await expect(page.locator('#status.toast-error.show')).toBeVisible();
    await expect(page.locator('#export')).toBeEnabled();
    expect(await problems(page), 'error message').toEqual([]);
    await page.locator('#status').getByRole('button', { name: '關閉訊息' }).click();

    await dropFiles(page, [{ name: 'phone.jpg', type: 'image/jpeg', bytes: ROT6_JPG }]);
    await expect(page.locator('.page')).toHaveCount(3);
    await closePanel(page);
    await page.locator('.page').first().click();
    await expect(page.locator('#selbar')).toBeVisible();
    expect(await problems(page), 'workspace with a page selected').toEqual([]);

    await addOp(page, 'watermark');
    expect(await problems(page), 'watermark editor').toEqual([]);
    await closeEditor(page);
    await addOp(page, 'crop');
    expect(await problems(page), 'crop editor').toEqual([]);
    await closeEditor(page);
    expect(await problems(page), '加工 panel').toEqual([]);

    await openPanel(page, 'out');
    await page.locator('label:has(> input[name="fmt"][value="split"])').click();
    expect(await problems(page), '輸出 panel with photo options').toEqual([]);

    await closePanel(page);
    await page.locator('#modes [data-view="view"]').click();
    await expect(page.locator('.vw-page canvas').first()).toBeVisible();
    await expect(page.locator('#vwNote')).toContainText('加工後的樣子');
    expect(await problems(page), '檢視').toEqual([]);
    if (!(await page.locator('#vwSide').isVisible())) await page.locator('#vwSideBtn').click();
    await expect(page.locator('#vwSide canvas').first()).toBeVisible();
    expect(await problems(page), '檢視 with thumbnails').toEqual([]);
    await page.locator('.vw-tabs [data-tab="outline"]').click();
    await expect(page.locator('#vwOutline')).toContainText('沒有目錄');
    expect(await problems(page), '檢視 with the outline').toEqual([]);
    await page.locator('.vw-tabs [data-tab="find"]').click();
    await page.locator('#vwQuery').fill('page');
    await expect(page.locator('#vwFound')).toContainText('共 2 個');
    expect(await problems(page), '檢視 while searching').toEqual([]);
  });
}

test('the 加工 and 輸出 sheets have no problems axe can find', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await addPdf(page, { pages: 1 });
  expect(await problems(page), 'phone workspace').toEqual([]);
  await openPanel(page, 'ops');
  expect(await problems(page), '加工 sheet').toEqual([]);
  await openPanel(page, 'out');
  expect(await problems(page), '輸出 sheet').toEqual([]);
});
