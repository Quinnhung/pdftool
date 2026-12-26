import { test, expect } from '@playwright/test';
import pdfLib from 'pdf-lib';
import { addOp, choose, closeEditor, closePanel, dropFiles, exportFile, makeLinkedPdf, openApp, openPanel, zipFiles } from './helpers.mjs';

// What a reader finds in a PDF: the outline with the page and spot each entry leads to, the links,
// and where the words "Target n" are. Positions are fractions of the page as shown.
const read = (page, bytes) => page.evaluate(async data => {
  const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) }), doc = await task.promise, words = [], links = [], sizes = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), at = (x, y) => { const q = vp.convertToViewportPoint(x, y); return [q[0] / vp.width, q[1] / vp.height]; };
    sizes.push([vp.width, vp.height]);
    for (const t of (await p.getTextContent()).items) if (/^Target/.test(t.str)) words.push({ page: i, text: t.str, at: at(t.transform[4], t.transform[5]) });
    for (const a of await p.getAnnotations()) {
      const c = at((a.rect[0] + a.rect[2]) / 2, (a.rect[1] + a.rect[3]) / 2);
      links.push({ page: i, url: a.url || '', to: a.dest ? await spot(a.dest) : null, at: c });
    }
  }
  async function spot(d) {
    if (!d) return null;
    const n = await doc.getPageIndex(d[0]), vp = (await doc.getPage(n + 1)).getViewport({ scale: 1 });
    if (d[1].name !== 'XYZ') return { page: n + 1 };
    const q = vp.convertToViewportPoint(d[2], d[3]);
    return { page: n + 1, at: [q[0] / vp.width, q[1] / vp.height] };
  }
  const tree = async items => Promise.all((items || []).map(async i => ({ title: i.title, to: await spot(i.dest), items: await tree(i.items) })));
  const outline = await tree(await doc.getOutline());
  await task.destroy();
  return { outline, links, words, sizes, pages: doc.numPages };
}, Array.from(bytes));
const near = (a, b, d = .06) => { expect(Math.abs(a[0] - b[0]), `${a} ~ ${b}`).toBeLessThan(d); expect(Math.abs(a[1] - b[1]), `${a} ~ ${b}`).toBeLessThan(d); };
const word = (r, n) => r.words.find(w => w.text === `Target ${n}`);

async function start(page, options) {
  await openApp(page);
  await dropFiles(page, [{ name: '規章.pdf', bytes: await makeLinkedPdf(options) }]);
  await expect(page.locator('.page')).toHaveCount(options?.pages ?? 5);
}
// Every entry and link leads to the page with its word, and right beside it.
function correct(r, targets = { first: 1, child: 3, last: 5, link: 4 }) {
  expect(r.outline.map(o => o.title)).toEqual(['Part 一', 'Part 二']);
  expect(r.outline[0].items.map(o => o.title)).toEqual(['小節']);
  for (const [entry, n] of [[r.outline[0], targets.first], [r.outline[0].items[0], targets.child], [r.outline[1], targets.last]]) {
    expect(entry.to.page).toBe(word(r, n).page);
    near(entry.to.at, word(r, n).at);
  }
  const inside = r.links.filter(l => l.to), web = r.links.filter(l => l.url);
  expect(inside).toHaveLength(1); expect(web).toHaveLength(1);
  expect(inside[0].page).toBe(word(r, 1).page);
  near(inside[0].at, word(r, 1).at, .1);
  expect(inside[0].to.page).toBe(word(r, targets.link).page);
  near(inside[0].to.at, word(r, targets.link).at);
  expect(web[0].url).toBe('https://example.com/rules');
}

test('the outline and the links are kept', async ({ page }) => {
  await start(page);
  correct(await read(page, (await exportFile(page)).bytes));
});

for (const rotate of [90, 180, 270]) test(`they follow pages that are turned by ${rotate}°`, async ({ page }) => {
  await start(page, { rotate });
  correct(await read(page, (await exportFile(page)).bytes));
});

test('they follow pages that are turned and mirrored here', async ({ page }) => {
  await start(page);
  await page.locator('#all').click();
  await page.locator('#rot').click();
  await page.locator('#mirror').click();
  await page.locator('#mirrorH').click();
  const r = await read(page, (await exportFile(page)).bytes);
  expect(r.sizes[0][0]).toBeGreaterThan(r.sizes[0][1]);
  correct(r);
});

test('they follow cropping, a new page size, page numbers and compression', async ({ page }) => {
  await start(page);
  for (const op of ['crop', 'size', 'pagenum', 'watermark']) { await addOp(page, op); await closeEditor(page); }
  await closePanel(page);
  correct(await read(page, (await exportFile(page)).bytes));
  // Compressed pages are pictures: no words to compare with, but everything is still there.
  await choose(page, 'size', 'mid');
  const small = await read(page, (await exportFile(page)).bytes);
  if (small.words.length) correct(small);
  expect(small.outline[1].to.page).toBe(5);
  expect(small.links).toHaveLength(2);
});

test('several pages on one sheet', async ({ page }) => {
  await start(page);
  await choose(page, 'layout', '4');
  const r = await read(page, (await exportFile(page)).bytes);
  expect(r.pages).toBe(2);
  correct(r);
});

test('entries and links to removed pages go; what is below them stays', async ({ page }) => {
  await start(page, { secret: 'SECRET SALARY' });
  // Page 1 (with its child on page 3) and page 4.
  await page.locator('.page').nth(3).click();
  await page.keyboard.press('Delete');
  await page.locator('.page').nth(4 - 1).waitFor();
  let r = await read(page, (await exportFile(page)).bytes);
  expect(r.links.filter(l => l.to)).toHaveLength(0);
  expect(r.links.filter(l => l.url)).toHaveLength(1);
  expect(r.outline.map(o => [o.title, o.to.page])).toEqual([['Part 一', 1], ['Part 二', 4]]);
  await page.locator('.page').nth(0).click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(3);
  r = await read(page, (await exportFile(page)).bytes);
  expect(r.outline.map(o => [o.title, o.to.page])).toEqual([['Part 一', 2], ['Part 二', 3]]);
  expect(r.outline[0].items.map(o => [o.title, o.to.page])).toEqual([['小節', 2]]);
});

test('nothing of a removed page is left in the file', async ({ page }) => {
  await start(page, { secret: 'SECRET SALARY' });
  const holds = async bytes => {
    const doc = await pdfLib.PDFDocument.load(bytes), hex = Buffer.from('SECRET SALARY').toString('hex').toUpperCase();
    return doc.context.enumerateIndirectObjects().some(([, o]) => {
      if (!(o instanceof pdfLib.PDFRawStream)) return false;
      try { return Buffer.from(pdfLib.decodePDFRawStream(o).decode()).toString('latin1').includes(hex); } catch { return false; }
    });
  };
  expect(await holds((await exportFile(page)).bytes)).toBe(true);
  await page.locator('.page').nth(3).click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(4);
  expect(await holds((await exportFile(page)).bytes)).toBe(false);
});

test('merged files each get an entry of their own', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: '甲.pdf', bytes: await makeLinkedPdf() }, { name: '乙.pdf', bytes: await makeLinkedPdf({ label: 'Second' }) }]);
  await expect(page.locator('.page')).toHaveCount(10);
  const r = await read(page, (await exportFile(page)).bytes);
  expect(r.outline.map(o => [o.title, o.to.page])).toEqual([['甲', 1], ['乙', 6]]);
  expect(r.outline[1].items.map(o => [o.title, o.to.page])).toEqual([['Second 一', 6], ['Second 二', 10]]);
  expect(r.links.filter(l => l.to).map(l => [l.page, l.to.page])).toEqual([[1, 4], [6, 9]]);
});

test('each part of a split file keeps its own', async ({ page }) => {
  await start(page);
  await choose(page, 'fmt', 'split');
  await openPanel(page, 'out');
  await page.locator('#splitN').fill('2');
  await closePanel(page);
  const files = Object.entries(await zipFiles((await exportFile(page)).bytes)).sort();
  expect(files).toHaveLength(3);
  const parts = [];
  for (const [, bytes] of files) parts.push(await read(page, bytes));
  expect(parts.map(p => p.outline.map(o => o.title))).toEqual([['Part 一'], ['Part 一'], ['Part 二']]);
  expect(parts[1].outline[0].items[0].to.page).toBe(1);
  expect(parts[0].links.map(l => l.url)).toEqual(['https://example.com/rules']);
});
