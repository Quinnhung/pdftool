import { test, expect } from '@playwright/test';
import { PNG_1X1, addWatermarkPdf, openTool } from './helpers.mjs';

test('watermark image mode processes image and exports a PDF download', async ({ page }) => {
  await page.goto('/');
  await openTool(page, 'watermark', '#wmDrop');
  await addWatermarkPdf(page, 'e2e-image.pdf');

  await page.locator('#wmType').selectOption('image');
  await expect(page.locator('#wmImageStatus')).toContainText('尚未選擇圖片');
  await expect(page.locator('#wmGo')).toBeDisabled();

  await page.locator('#wmI').setInputFiles({ name: 'e2e-watermark.png', mimeType: 'image/png', buffer: PNG_1X1 });

  await expect(page.locator('#wmImageStatus')).toContainText('圖片已就緒');
  await expect(page.locator('#wmImageStatus')).toContainText('e2e-watermark.png');
  await expect(page.locator('#wmGo')).toBeEnabled();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#wmGo').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('e2e-image_watermark.pdf');
  await expect(page.locator('#wmGo')).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
});
