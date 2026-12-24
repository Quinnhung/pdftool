import { test, expect } from '@playwright/test';
import pdfLib from 'pdf-lib';
import { addPdf, choose, closePanel, dropFiles, exportFile, installHelpers, makePdfBytes, makePngBytes, makeSolidPng, openApp, openPanel, pdfInfo, zipFiles } from './helpers.mjs';

// 輸出: one format at a time, with the few options it needs.

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.evaluate(installHelpers);
});

test('PDF keeps text and page size; a JPG becomes a page of its own', async ({ page }) => {
  await addPdf(page, { pages: 2, name: 'doc.pdf' });
  await dropFiles(page, [{ name: 'photo.png', type: 'image/png', bytes: makePngBytes(64, 48) }]);
  await expect(page.locator('.page')).toHaveCount(3);
  const { name, bytes } = await exportFile(page);
  expect(name).toBe('merged.pdf');
  const info = await pdfInfo(bytes);
  expect(info.sizes).toEqual([[595, 842], [595, 842], [64, 48]]);
  const texts = await page.evaluate(data => window.__t.texts(data), Array.from(bytes));
  expect(texts.slice(0, 2)).toEqual([['E2E page 1'], ['E2E page 2']]);
});

test('檔案大小: a file that does not get smaller keeps its text and says so', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await choose(page, 'size', 'min');
  await expect(page.locator('#sizeHint')).toContainText('文字無法再搜尋');
  const { bytes } = await exportFile(page);
  await expect(page.locator('#statusText')).toContainText('壓縮後沒有變小');
  expect((await page.evaluate(data => window.__t.texts(data), Array.from(bytes)))[0]).toEqual(['E2E page 1']);
});

test('檔案大小: a scanned-looking page gets smaller', async ({ page }) => {
  const original = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 700; c.height = 990;
    const g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
    for (let i = 0; i < img.data.length; i += 65536) crypto.getRandomValues(img.data.subarray(i, Math.min(img.data.length, i + 65536)));
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    const png = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
    const doc = await window.PDFLib.PDFDocument.create(), image = await doc.embedPng(png);
    doc.addPage([595.28, 841.89]).drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
    const bytes = await doc.save(), dt = new DataTransfer();
    dt.items.add(new File([bytes], 'scan.pdf', { type: 'application/pdf', lastModified: 1 }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return bytes.length;
  });
  await expect(page.locator('.page')).toHaveCount(1);
  await choose(page, 'size', 'mid');
  const { bytes } = await exportFile(page);
  expect(bytes.length).toBeLessThan(original * 0.8);
  await expect(page.locator('#statusText')).not.toContainText('沒有變小');
  expect((await pdfInfo(bytes)).sizes).toEqual([[595, 842]]);
});

test('拆成多個 PDF: every N pages, custom ranges and the 第 N 份 labels', async ({ page }) => {
  await addPdf(page, { pages: 5, name: 'report.pdf' });
  await choose(page, 'fmt', 'split');
  await page.locator('#splitN').fill('2');
  await page.locator('#splitN').dispatchEvent('change');
  await expect(page.locator('#export')).toContainText('下載 3 個 PDF（ZIP）');
  await expect(page.locator('.page-group')).toHaveText(['第 1 份', '第 1 份', '第 2 份', '第 2 份', '第 3 份']);
  let out = await exportFile(page);
  expect(out.name).toBe('report_split.zip');
  let files = await zipFiles(out.bytes);
  expect(Object.keys(files).sort()).toEqual(['report_part01.pdf', 'report_part02.pdf', 'report_part03.pdf']);
  expect((await pdfInfo(files['report_part03.pdf'])).pages).toBe(1);

  await openPanel(page, 'out');
  await page.locator('#splitMethod').selectOption('ranges');
  await page.locator('#splitRanges').fill('1-2; 4');
  await expect(page.locator('#splitHint')).toContainText('會產生 2 個 PDF');
  await expect(page.locator('.page-group').nth(2)).toHaveText('不輸出');
  out = await exportFile(page);
  files = await zipFiles(out.bytes);
  expect(Object.keys(files).sort()).toEqual(['report_part01.pdf', 'report_part02.pdf']);
  const second = await page.evaluate(data => window.__t.texts(data), Array.from(files['report_part02.pdf']));
  expect(second).toEqual([['E2E page 4']]);

  await openPanel(page, 'out');
  await page.locator('#splitRanges').fill('1-9');
  await expect(page.locator('#splitHint')).toContainText('超出範圍');
  await expect(page.locator('#export')).toBeDisabled();
  await page.locator('#splitMethod').selectOption('oddEven');
  await expect(page.locator('#export')).toBeEnabled();
  await expect(page.locator('#export')).toContainText('下載 2 個 PDF');
});

test('圖片: one image per page in a ZIP, or a single file for one page', async ({ page }) => {
  await addPdf(page, { pages: 2, name: 'slides.pdf' });
  await choose(page, 'fmt', 'image');
  await expect(page.locator('#export')).toContainText('下載 2 張圖片（ZIP）');
  let out = await exportFile(page);
  expect(out.name).toBe('slides_images.zip');
  const files = await zipFiles(out.bytes);
  expect(Object.keys(files).sort()).toEqual(['slides_p001.jpg', 'slides_p002.jpg']);
  expect([...files['slides_p001.jpg'].subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);

  await choose(page, 'imgFmt', 'png');
  await closePanel(page);
  await page.locator('.page').nth(1).click();
  await page.locator('#exc').click();
  await expect(page.locator('#export')).toHaveText(/下載圖片/);
  out = await exportFile(page);
  expect(out.name).toBe('slides.png');
  expect([...out.bytes.subarray(1, 4)].map(c => String.fromCharCode(c)).join('')).toBe('PNG');
});

test('文字: plain text and Markdown, page by page', async ({ page }) => {
  await addPdf(page, { pages: 2, name: 'notes.pdf' });
  await choose(page, 'fmt', 'text');
  let out = await exportFile(page);
  expect(out.name).toBe('notes.txt');
  expect(out.bytes.toString('utf8')).toBe('--- 第 1 頁 ---\nE2E page 1\n\n--- 第 2 頁 ---\nE2E page 2\n');
  await choose(page, 'textFmt', 'md');
  await expect(page.locator('#export')).toContainText('下載 Markdown');
  out = await exportFile(page);
  expect(out.name).toBe('notes.md');
  expect(out.bytes.toString('utf8')).toBe('# notes\n\n## 第 1 頁\n\nE2E page 1\n\n## 第 2 頁\n\nE2E page 2\n');
});

// A page that is only a picture, like a scan.
async function scanPdf() {
  const doc = await pdfLib.PDFDocument.create(), png = await doc.embedPng(makeSolidPng(40, 30, [0, 120, 0]));
  doc.addPage([200, 200]).drawImage(png, { x: 20, y: 20, width: 160, height: 120 });
  return Buffer.from(await doc.save());
}

test('文字: a scan without any text says so instead of downloading an empty file', async ({ page }) => {
  let downloads = 0;
  page.on('download', () => downloads++);
  await dropFiles(page, [{ name: 'scan.pdf', bytes: await scanPdf() }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await choose(page, 'fmt', 'text');
  await closePanel(page);
  await page.locator('#export').click();
  await expect(page.locator('#status.toast-error')).toContainText('沒有抓到任何文字');
  expect(downloads).toBe(0);

  // With some text, the file is made and the pages without text are counted.
  await page.locator('#status').getByRole('button', { name: '關閉訊息' }).click();
  await addPdf(page, { pages: 1, name: 'notes.pdf' });
  await expect(page.locator('.page')).toHaveCount(2);
  const out = await exportFile(page);
  expect(out.bytes.toString('utf8')).toContain('E2E page 1');
  await expect(page.locator('#statusText')).toContainText('有 1 頁沒有抓到文字');
});

test('內嵌圖片: images come out in a ZIP; a file without images says so', async ({ page }) => {
  await addPdf(page, { pages: 1, name: 'plain.pdf' });
  await choose(page, 'fmt', 'embed');
  await closePanel(page);
  await page.locator('#export').click();
  await expect(page.locator('#statusText')).toContainText('沒有可以取出的內嵌圖片');
  await expect(page.locator('#export')).toBeEnabled();

  await page.locator('#clear').click();
  await addPdf(page, { pages: 1, name: 'figure.pdf', withImage: true });
  await choose(page, 'fmt', 'embed');
  const out = await exportFile(page);
  expect(out.name).toBe('figure_embedded-images.zip');
  const files = Object.keys(await zipFiles(out.bytes));
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/\.png$/);
});

test('every output re-reads the current pages (order changes are respected)', async ({ page }) => {
  await addPdf(page, { pages: 3, name: 'order.pdf' });
  await page.locator('.page').nth(2).click();
  await page.locator('#front').click();
  const { bytes } = await exportFile(page);
  const texts = await page.evaluate(data => window.__t.texts(data), Array.from(bytes));
  expect(texts.flat()).toEqual(['E2E page 3', 'E2E page 1', 'E2E page 2']);
});
