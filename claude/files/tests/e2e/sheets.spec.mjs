import { test, expect } from '@playwright/test';
import { addPdf, closeEditor, makePdfBytes, openApp } from './helpers.mjs';

// Phones and tablets: 加工 and 輸出 open as sheets from the bar, so the pages get the whole width.
test.use({ viewport: { width: 390, height: 844 } });

test('加工 and 輸出 open as sheets from the bar on narrow screens', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 2 });
  const ops = page.locator('#sheetOps'), out = page.locator('#sheetOut'), sheet = page.locator('#sheet');
  await expect(page.locator('.ws-panel')).toBeHidden();
  await expect(ops).toHaveText('加工');
  await expect(out).toHaveText('輸出：PDF');
  await expect(page.locator('#export')).toHaveAccessibleName('下載');
  await expect(page.locator('#exportLabel')).toHaveText('下載 PDF');

  await ops.click();
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('aria-labelledby', 'opsTitle');
  await expect(sheet.locator('#opsPanel')).toBeVisible();
  // Esc closes the 新增加工 menu first, not the sheet.
  await page.locator('#addOp').click();
  await expect(page.locator('#opMenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#opMenu')).toBeHidden();
  await expect(sheet).toBeVisible();
  // The editor opens over the sheet; afterwards the sheet is still there with the new step.
  await page.locator('#addOp').click();
  await page.locator('[data-add="pagenum"]').click();
  await expect(page.locator('#pvCanvas[data-page]')).toBeAttached();
  await closeEditor(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.op-row[data-op="pagenum"]')).toBeVisible();
  await expect(sheet.locator('#statusText')).toContainText('已加入「頁碼」');
  await expect(page.locator('#sheetOpsCount')).toHaveText('1');
  await expect(ops).toHaveAttribute('aria-label', '加工（1 項開啟）');
  await sheet.locator('.sheet-done').click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('.ws-panel-inner > #opsPanel')).toBeAttached();
  await expect(ops).toBeFocused();

  await out.click();
  await expect(sheet).toHaveAttribute('aria-labelledby', 'outTitle');
  await sheet.locator('label:has(> input[name="fmt"][value="image"])').click();
  await expect(out).toHaveText('輸出：圖片');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('.ws-panel-inner > #outPanel')).toBeAttached();

  // Tapping outside the sheet closes it.
  await out.click();
  await expect(sheet).toBeVisible();
  await page.mouse.click(195, 12);
  await expect(sheet).toBeHidden();

  // On a wide screen the panel is beside the pages again and an open sheet closes.
  await ops.click();
  await expect(sheet).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(sheet).toBeHidden();
  await expect(page.locator('.ws-panel-inner > #opsPanel')).toBeVisible();
  await expect(ops).toBeHidden();
  await expect(page.locator('#export')).toHaveAccessibleName('下載 2 張圖片（ZIP）');
});

test('the 加頁碼或浮水印 shortcut opens the 加工 sheet with its menu', async ({ page }) => {
  await openApp(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-task="stamp"]').click()]);
  await chooser.setFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await makePdfBytes({ pages: 1 })) });
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#sheet #opMenu')).toBeVisible();
  await expect(page.locator('[data-add="pagenum"]')).toBeFocused();
});
