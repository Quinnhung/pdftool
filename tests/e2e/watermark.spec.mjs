import { test, expect } from '@playwright/test';
import { addWatermarkPdf, openTool } from './helpers.mjs';

test('watermark text mode exports a PDF download', async ({ page }) => {
  await page.goto('/');
  await openTool(page, 'watermark', '#wmDrop');
  await addWatermarkPdf(page);

  await page.locator('#wmType').selectOption('text');
  await page.locator('#wmText').fill('E2E WATERMARK');
  await page.locator('#wmPos').selectOption('center');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#wmGo').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('e2e_watermark.pdf');
  await expect(page.locator('#wmGo')).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
  await expect(page.locator('#wmDrop')).toContainText('e2e.pdf');
});
