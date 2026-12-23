import { test, expect } from '@playwright/test';
import pdfLib from 'pdf-lib';
import { addPdf, choose, closePanel, dropFiles, exportFile, installHelpers, makeSolidPng, openApp, openPanel, pdfInfo, zipFiles } from './helpers.mjs';
import { ROT6_JPG, UPRIGHT_JPG } from '../photo-fixtures.mjs';

// Photos (JPG / PNG pages): upright the way phones show them, a sensible page size, and no hidden
// details (location, camera, comments) unless the user keeps them.

const { PDFDocument, PDFName, PDFDict } = pdfLib;
const has = (bytes, text) => Buffer.from(bytes).includes(Buffer.from(text, 'latin1'));
const HIDDEN = ['Exif', 'TestCam', 'Shot at home'];
const pixel = (page, bytes, n, fx, fy) => page.evaluate(([data, n, fx, fy]) => window.__t.pixel(data, n, fx, fy), [Array.from(bytes), n, fx, fy]);
const isRed = ([r, g, b]) => r > 200 && g < 80 && b < 80;
const isBlue = ([r, g, b]) => b > 200 && r < 80 && g < 80;
const isWhite = c => c.every(v => v > 245);

// Pixel size of every image on every page.
async function imageSizes(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().flatMap(p => {
    const x = p.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (!x) return [];
    return x.keys().map(k => x.lookup(k)).filter(o => o?.dict?.get(PDFName.of('Subtype'))?.toString() === '/Image')
      .map(o => [o.dict.get(PDFName.of('Width')).asNumber(), o.dict.get(PDFName.of('Height')).asNumber()]);
  });
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.evaluate(installHelpers);
});

test('a phone photo stored sideways comes out upright, without its location or camera details', async ({ page }) => {
  await dropFiles(page, [{ name: 'phone.jpg', type: 'image/jpeg', bytes: ROT6_JPG }]);
  await expect(page.locator('.page')).toHaveCount(1);
  // The thumbnail is upright too.
  await expect.poll(() => page.evaluate(() => { const c = document.querySelector('.page canvas'); return c && c.width ? c.width / c.height : 0; })).toBeCloseTo(80 / 120, 2);
  await openPanel(page, 'out');
  await expect(page.locator('#photoOpts')).toBeVisible();
  await expect(page.locator('#photoOpts')).toContainText('自動轉正');
  await expect(page.locator('#photoStrip')).toBeChecked();
  const { bytes } = await exportFile(page);
  expect((await pdfInfo(bytes)).sizes).toEqual([[80, 120]]);
  expect(isRed(await pixel(page, bytes, 1, 0.5, 0.2))).toBe(true);
  expect(isBlue(await pixel(page, bytes, 1, 0.5, 0.8))).toBe(true);
  for (const text of HIDDEN) expect(has(bytes, text), text).toBe(false);
});

test('hidden details are removed without re-saving the picture, and kept only when unticked', async ({ page }) => {
  await dropFiles(page, [{ name: 'upright.jpg', type: 'image/jpeg', bytes: UPRIGHT_JPG }]);
  await expect(page.locator('.page')).toHaveCount(1);
  let { bytes } = await exportFile(page);
  expect((await pdfInfo(bytes)).sizes).toEqual([[120, 80]]);
  for (const text of HIDDEN) expect(has(bytes, text), text).toBe(false);
  // Same compressed picture as the original: nothing was redrawn.
  expect(Buffer.from(bytes).includes(UPRIGHT_JPG.subarray(UPRIGHT_JPG.indexOf(Buffer.from([0xff, 0xda]))))).toBe(true);

  await choose(page, 'fmt', 'embed');
  const zip = await zipFiles((await exportFile(page)).bytes), [name] = Object.keys(zip);
  expect(name).toMatch(/\.jpg$/);
  for (const text of HIDDEN) expect(has(zip[name], text), `embedded ${text}`).toBe(false);

  await choose(page, 'fmt', 'pdf');
  await openPanel(page, 'out');
  await page.locator('#photoStrip').uncheck();
  await expect(page.locator('#photoOpts')).toContainText('重新存檔後這些資訊仍會消失');
  ({ bytes } = await exportFile(page));
  for (const text of HIDDEN) expect(has(bytes, text), text).toBe(true);
});

test('照片放在 A4 紙上: A4 in the direction of each photo, with a white margin', async ({ page }) => {
  await dropFiles(page, [{ name: 'phone.jpg', type: 'image/jpeg', bytes: ROT6_JPG }, { name: 'wide.jpg', type: 'image/jpeg', bytes: UPRIGHT_JPG }]);
  await expect(page.locator('.page')).toHaveCount(2);
  await openPanel(page, 'out');
  await page.locator('#photoPage').selectOption('a4');
  await expect(page.locator('#thumbState')).toHaveText('縮圖已套用照片版面');
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.page canvas')].map(c => c.dataset.proc || '').join())).toBe('1,1');
  const { bytes } = await exportFile(page);
  expect((await pdfInfo(bytes)).sizes).toEqual([[595, 842], [842, 595]]);
  expect(isWhite(await pixel(page, bytes, 1, 0.02, 0.5))).toBe(true);
  expect(isRed(await pixel(page, bytes, 1, 0.5, 0.3))).toBe(true);
  expect(isBlue(await pixel(page, bytes, 1, 0.5, 0.7))).toBe(true);
  expect(isWhite(await pixel(page, bytes, 2, 0.5, 0.02))).toBe(true);
  expect(isRed(await pixel(page, bytes, 2, 0.3, 0.5))).toBe(true);
});

test('a large photo can be made smaller; the page stays as large as A4 at most', async ({ page }) => {
  await dropFiles(page, [{ name: 'big.png', type: 'image/png', bytes: makeSolidPng(2800, 1400, [0, 120, 255]) }]);
  await expect(page.locator('.page')).toHaveCount(1);
  let { bytes } = await exportFile(page);
  expect((await pdfInfo(bytes)).sizes).toEqual([[842, 421]]);
  expect(await imageSizes(bytes)).toEqual([[2800, 1400]]);
  await openPanel(page, 'out');
  await page.locator('#photoSize').selectOption('large');
  ({ bytes } = await exportFile(page));
  expect((await pdfInfo(bytes)).sizes).toEqual([[842, 421]]);
  expect(await imageSizes(bytes)).toEqual([[2400, 1200]]);
});

test('photo options appear only when there are photos, and not for text output', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await openPanel(page, 'out');
  await expect(page.locator('#photoOpts')).toHaveCount(0);
  await closePanel(page);
  await dropFiles(page, [{ name: 'phone.jpg', type: 'image/jpeg', bytes: ROT6_JPG }]);
  await expect(page.locator('.page')).toHaveCount(2);
  await openPanel(page, 'out');
  await expect(page.locator('#photoOpts')).toBeVisible();
  await choose(page, 'fmt', 'image');
  await expect(page.locator('#photoPage')).toBeVisible();
  await expect(page.locator('#photoSize')).toHaveCount(0);
  await expect(page.locator('#photoStrip')).toHaveCount(0);
  await expect(page.locator('#outOptions')).toContainText('不含拍攝地點');
  await choose(page, 'fmt', 'embed');
  await expect(page.locator('#photoPage')).toHaveCount(0);
  await expect(page.locator('#photoStrip')).toBeChecked();
  await choose(page, 'fmt', 'text');
  await expect(page.locator('#photoOpts')).toHaveCount(0);
});
