import { test, expect } from '@playwright/test';

async function installSyntheticPdf(page) {
  await page.evaluate(() => {
    const bytes = new Uint8Array([37,80,68,70,45,49,46,55,10,37,226,227,207,211,10,49,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,67,97,116,97,108,111,103,47,80,97,103,101,115,32,50,32,48,32,82,62,62,101,110,100,111,98,106,10,50,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,80,97,103,101,115,47,67,111,117,110,116,32,49,47,75,105,100,115,91,51,32,48,32,82,93,62,62,101,110,100,111,98,106,10,51,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,80,97,103,101,47,80,97,114,101,110,116,32,50,32,48,32,82,47,77,101,100,105,97,66,111,120,91,48,32,48,32,49,32,49,93,62,62,101,110,100,111,98,106,10,116,114,97,105,108,101,10,60,60,47,82,111,111,116,32,49,32,48,32,82,62,62,10,37,37,69,79,70]);
    window.__syntheticPdf = new File([bytes], 'e2e-image.pdf', { type: 'application/pdf', lastModified: 1 });
  });
}

async function installSyntheticPng(page) {
  await page.evaluate(() => {
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    window.__syntheticPng = new File([bytes], 'e2e-watermark.png', { type: 'image/png', lastModified: 1 });
  });
}

async function addPdf(page) {
  await installSyntheticPdf(page);
  await page.evaluate(() => {
    const drop = document.querySelector('#wmDrop');
    const dt = new DataTransfer();
    dt.items.add(window.__syntheticPdf);
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
}

test('watermark image mode processes image and exports a PDF download', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-tool="watermark"]').click();
  await addPdf(page);

  await page.locator('#wmType').selectOption('image');
  await expect(page.locator('#wmImageStatus')).toContainText('尚未選擇圖片');
  await expect(page.locator('#wmGo')).toBeDisabled();

  await installSyntheticPng(page);
  await page.locator('#wmI').setInputFiles({
    name: 'e2e-watermark.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  });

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
