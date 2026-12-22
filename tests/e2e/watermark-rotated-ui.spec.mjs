import { test, expect } from '@playwright/test';
import { dropFile, openTool, makePngBytes } from './helpers.mjs';

// Acceptance round 1 (#19/#21): through the real UI, a watermark on a PDF whose pages carry
// /Rotate 90/180/270/0 must land at each page's visual centre, and an image must not shrink to an icon.

async function rotatedPdf(page) {
  return page.evaluate(async () => {
    const doc = await window.PDFLib.PDFDocument.create();
    for (const r of [90, 180, 270, 0]) doc.addPage([595.28, 841.89]).setRotation(window.PDFLib.degrees(r));
    return Array.from(await doc.save());
  });
}

// Bounding box of non-white pixels on each page, as fractions of the rendered page.
async function inkBoxes(page, bytes) {
  return page.evaluate(async data => {
    const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) });
    const pdf = await task.promise, out = [];
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 0.5 });
        const c = document.createElement('canvas');
        c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        const g = c.getContext('2d', { willReadFrequently: true });
        await pg.render({ canvasContext: g, viewport: vp }).promise;
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
          const k = (y * c.width + x) * 4;
          if (px[k] < 245 || px[k + 1] < 245 || px[k + 2] < 245) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        }
        out.push({ landscape: c.width > c.height, cx: (x0 + x1) / 2 / c.width, cy: (y0 + y1) / 2 / c.height, w: (x1 - x0) / c.width });
      }
    } finally { await task.destroy(); }
    return out;
  }, Array.from(bytes));
}

async function applyAndRead(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#wmGo').click()]);
  const chunks = await (await download.createReadStream()).toArray();
  return Buffer.concat(chunks);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
  await openTool(page, 'watermark', '#wmDrop');
  await dropFile(page, '#wmDrop', { name: 'rotated.pdf', bytes: await rotatedPdf(page) });
  await expect(page.locator('#wmFile')).toContainText('4 頁');
});

test('text watermark sits at the visual centre of every rotated page', async ({ page }) => {
  // First page is shown landscape (/Rotate 90): the default position follows it.
  await expect(page.locator('#wmX')).toHaveValue('421');
  await expect(page.locator('#wmY')).toHaveValue('298');
  const boxes = await inkBoxes(page, await applyAndRead(page));
  expect(boxes.map(b => b.landscape)).toEqual([true, false, true, false]);
  for (const b of boxes) {
    expect(Math.abs(b.cx - 0.5)).toBeLessThan(0.02);
    expect(Math.abs(b.cy - 0.5)).toBeLessThan(0.02);
  }
});

test('image watermark defaults to a visible size and is centred on rotated pages', async ({ page }) => {
  await page.locator('#wmType').selectOption('image');
  expect(Number(await page.locator('#wmSize').inputValue())).toBeGreaterThan(200);
  await page.locator('#wmI').setInputFiles({ name: 'stamp.png', mimeType: 'image/png', buffer: makePngBytes(60, 20) });
  await expect(page.locator('#wmImageStatus')).toContainText('圖片已就緒');
  await page.locator('#wmRotate').fill('0');
  const boxes = await inkBoxes(page, await applyAndRead(page));
  for (const b of boxes) {
    expect(Math.abs(b.cx - 0.5)).toBeLessThan(0.02);
    expect(Math.abs(b.cy - 0.5)).toBeLessThan(0.02);
    expect(b.w).toBeGreaterThan(0.25);
  }
});
