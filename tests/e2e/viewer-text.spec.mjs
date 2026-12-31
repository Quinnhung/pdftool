import { test, expect } from '@playwright/test';
import pdfLib from 'pdf-lib';
import { addOp, addPdf, closeEditor, closePanel, dropFiles, makePdfBytes, openApp, pdfInfo } from './helpers.mjs';

const { PDFDocument, PDFName, PDFString, StandardFonts, degrees } = pdfLib;
const sheet = (page, n) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const wide = page => page.viewportSize().width >= 1024;

// Five pages; page 1 links to page 4 and to a website; an outline with a child entry.
async function richPdf({ rotate = 0 } = {}) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), ctx = doc.context;
  const pages = [];
  for (let i = 1; i <= 5; i++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Chapter ${i}`, { x: 60, y: 760, size: 24, font });
    page.drawText(`Alpha beta gamma, page number ${i}.`, { x: 60, y: 700, size: 14, font });
    if (i === 3) page.drawText('The hidden needle is here', { x: 60, y: 120, size: 14, font });
    if (rotate) page.setRotation(degrees(rotate));
    pages.push(page);
  }
  const link = (rect, extra) => ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...extra }));
  pages[0].node.set(PDFName.of('Annots'), ctx.obj([
    link([60, 600, 260, 640], { Dest: [pages[3].ref, 'Fit'] }),
    link([60, 540, 260, 580], { A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/rules') } }),
    link([60, 480, 260, 520], { A: { Type: 'Action', S: 'URI', URI: PDFString.of('javascript:alert(1)') } })
  ]));
  const root = ctx.nextRef(), a = ctx.nextRef(), b = ctx.nextRef(), child = ctx.nextRef();
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: a, Last: b, Count: 3 }));
  ctx.assign(a, ctx.obj({ Title: PDFString.of('First part'), Parent: root, Next: b, First: child, Last: child, Count: 1, Dest: [pages[0].ref, 'Fit'] }));
  ctx.assign(child, ctx.obj({ Title: PDFString.of('Inside'), Parent: a, Dest: [pages[2].ref, 'Fit'] }));
  ctx.assign(b, ctx.obj({ Title: PDFString.of('Last part'), Parent: root, Prev: a, Dest: [pages[4].ref, 'Fit'] }));
  doc.catalog.set(PDFName.of('Outlines'), root);
  return Array.from(await doc.save());
}
async function openRich(page, options) {
  await openApp(page);
  await dropFiles(page, [{ name: 'rich.pdf', bytes: await richPdf(options) }]);
  await expect(page.locator('.page')).toHaveCount(5);
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('.textLayer .endOfContent')).toBeAttached();
}
const tab = async (page, name) => {
  if (!(await page.locator('#vwSide').isVisible())) await page.locator('#vwSideBtn').click();
  await page.locator(`.vw-tabs [data-tab="${name}"]`).click();
};
// How far the text the browser would select is from the ink on the page, in CSS pixels.
const textBox = (page, n, words) => sheet(page, n).evaluate((el, words) => {
  const span = [...el.querySelectorAll('.textLayer span')].find(s => s.textContent.includes(words)), b = span.getBoundingClientRect(), p = el.getBoundingClientRect(), k = p.width / 595;
  return [(b.left - p.left) / k, (b.top - p.top) / k, b.width / k, b.height / k].map(Math.round);
}, words);

test('text lies over the page, also after zooming and on turned pages', async ({ page }) => {
  await openRich(page);
  const [x, y, w, h] = await textBox(page, 1, 'Chapter 1');
  expect(Math.abs(x - 60)).toBeLessThan(3);
  expect(Math.abs(y + h / 2 - 74)).toBeLessThan(8);
  expect(w).toBeGreaterThan(90);
  expect(w).toBeLessThan(125);
  await page.keyboard.press('Control+=');
  const again = await textBox(page, 1, 'Chapter 1');
  again.forEach((n, i) => expect(Math.abs(n - [x, y, w, h][i])).toBeLessThan(4));
});

test('text follows a page that is turned', async ({ page }) => {
  await openRich(page, { rotate: 90 });
  // Turned clockwise: the title runs down the right side.
  const b = await sheet(page, 1).evaluate(el => { const s = [...el.querySelectorAll('.textLayer span')].find(s => s.textContent === 'Chapter 1').getBoundingClientRect(), p = el.getBoundingClientRect(); return { x: (s.left - p.left) / p.width, y: (s.top - p.top) / p.height, tall: s.height > s.width }; });
  expect(b.tall).toBe(true);
  expect(b.x).toBeGreaterThan(.85);
  expect(b.y).toBeLessThan(.15);
});

test('selected text can be copied; Ctrl+A copies every page', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openRich(page);
  await sheet(page, 1).locator('.textLayer span', { hasText: 'Chapter 1' }).dblclick();
  await page.keyboard.press('Control+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Chapter\s*$/);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');
  await expect(page.locator('#status')).toContainText('已複製全部 5 頁的文字');
  const all = await page.evaluate(() => navigator.clipboard.readText());
  for (let i = 1; i <= 5; i++) expect(all).toContain(`Chapter ${i}`);
});

test('search: results, next and previous, marks on the page', async ({ page }) => {
  await openRich(page);
  await page.keyboard.press('Control+f');
  await expect(page.locator('#vwQuery')).toBeFocused();
  await page.keyboard.type('PAGE number');
  await expect(page.locator('#vwFound')).toHaveText('第 1 個，共 5 個');
  await expect(page.locator('#vwHits button')).toHaveCount(5);
  await expect(page.locator('#vwHits button').first()).toContainText('第 1 頁');
  await expect(sheet(page, 1).locator('.vw-marks i.on')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('#vwFound')).toHaveText('第 2 個，共 5 個');
  await expect(sheet(page, 2).locator('.vw-marks i.on')).toBeInViewport();
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.press('Shift+Enter');
  await expect(page.locator('#vwFound')).toHaveText('第 5 個，共 5 個');
  // The mark sits on the words.
  await page.locator('#vwQuery').fill('needle');
  await expect(page.locator('#vwFound')).toHaveText('第 1 個，共 1 個');
  const mark = sheet(page, 3).locator('.vw-marks i.on');
  await expect(mark).toBeInViewport();
  await expect(page.locator('#vwPage')).toHaveValue('3');
  const at = await sheet(page, 3).evaluate(el => { const m = el.querySelector('.vw-marks i.on').getBoundingClientRect(), p = el.getBoundingClientRect(); return [(m.left - p.left) / p.width * 595, (m.top + m.height / 2 - p.top) / p.height * 842]; });
  expect(at[0]).toBeGreaterThan(115); expect(at[0]).toBeLessThan(165);
  expect(Math.abs(at[1] - 717)).toBeLessThan(8);
  await page.locator('#vwQuery').fill('nothing like this');
  await expect(page.locator('#vwFound')).toHaveText('找不到');
  await expect(page.locator('.vw-marks i')).toHaveCount(0);
});

test('search says when there is no text at all', async ({ page }) => {
  await openApp(page);
  const doc = await PDFDocument.create(); doc.addPage([300, 300]).drawRectangle({ x: 50, y: 50, width: 80, height: 80 });
  await dropFiles(page, [{ name: 'scan.pdf', bytes: Array.from(await doc.save()) }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('canvas')).toBeVisible();
  await page.keyboard.press('Control+f');
  await page.keyboard.type('abc');
  await expect(page.locator('#vwFound')).toContainText('沒有文字可以搜尋');
});

test('page numbers added in 加工 can be found', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await addOp(page, 'pagenum');
  await closeEditor(page);
  await closePanel(page);
  await page.locator('#modes [data-view="view"]').click();
  await expect(page.locator('#vwNote')).toContainText('加工後的樣子');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('E2E page 2');
  await expect(page.locator('#vwFound')).toHaveText('第 1 個，共 1 個');
  await expect(sheet(page, 2).locator('.vw-marks i.on')).toHaveCount(1);
});

test('links go to a page or open a website; unsafe addresses are left out', async ({ page }) => {
  await openRich(page);
  const links = sheet(page, 1).locator('.vw-links > *');
  await expect(links).toHaveCount(2);
  const web = sheet(page, 1).locator('.vw-links a');
  await expect(web).toHaveAttribute('href', 'https://example.com/rules');
  await expect(web).toHaveAttribute('target', '_blank');
  await expect(web).toHaveAttribute('rel', /noopener/);
  await sheet(page, 1).locator('.vw-links button').click();
  await expect(page.locator('#vwPage')).toHaveValue('4');
  // The page it leads to is taken out.
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.page').nth(3).click();
  await page.keyboard.press('Delete');
  await page.locator('#modes [data-view="view"]').click();
  await page.locator('#vwPage').fill('1');
  await page.locator('#vwPage').press('Enter');
  await sheet(page, 1).locator('.vw-links button').click();
  await expect(page.locator('#status')).toContainText('找不到這個連結要去的頁面');
});

test('links inside the document still work with a watermark on', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'rich.pdf', bytes: await richPdf() }]);
  await expect(page.locator('.page')).toHaveCount(5);
  await addOp(page, 'watermark');
  await closeEditor(page);
  await closePanel(page);
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1)).toHaveAttribute('data-text', 'look');
  await sheet(page, 1).locator('.vw-links button').click();
  await expect(page.locator('#vwPage')).toHaveValue('4');
});

test('the outline leads to its pages', async ({ page }) => {
  await openRich(page);
  await tab(page, 'outline');
  const items = page.locator('#vwOutline button');
  await expect(items).toHaveText(['First part', 'Inside', 'Last part']);
  await items.nth(1).click();
  await expect(page.locator('#vwPage')).toHaveValue('3');
});

test('a file without an outline says so', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'plain.pdf', bytes: await makePdfBytes({ pages: 1 }) }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await page.locator('#modes [data-view="view"]').click();
  await tab(page, 'outline');
  await expect(page.locator('#vwOutline')).toContainText('沒有目錄');
});

test('printing: one sheet per page, each of its own size, with the 加工', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await openApp(page);
  await addPdf(page, { pages: 3, sizes: [[595, 842], [842, 595], [420, 595]] });
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('canvas')).toBeVisible();
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const paper = await pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  expect(paper.pages).toBe(3);
  paper.sizes.forEach(([w, h], i) => { const want = [[595, 842], [842, 595], [420, 595]][i]; expect(Math.abs(w - want[0])).toBeLessThan(2); expect(Math.abs(h - want[1])).toBeLessThan(2); });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#printBox')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/printing/);
});

test('printing: what the browser or an extension puts into the page adds no blank sheet', async ({ page }) => {
  await page.addInitScript(() => {
    window.prints = 0;
    window.print = () => {
      const beside = document.createElement('div'), inside = document.createElement('div'), after = document.createElement('div');
      inside.style.cssText = 'display:block!important;height:30px';
      after.textContent = 'x';
      document.documentElement.insertBefore(beside, document.body);
      document.body.prepend(inside);
      document.documentElement.append(after);
      document.head.insertAdjacentHTML('beforeend', '<style>body{padding-top:20px!important}</style>');
      window.prints++;
    };
  });
  await openApp(page);
  await addPdf(page, { pages: 3, sizes: [[595, 842], [842, 595], [420, 595]] });
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('canvas')).toBeVisible();
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  const paper = await pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  expect(paper.images).toEqual([1, 1, 1]);
  paper.sizes.forEach(([w, h], i) => { const want = [[595, 842], [842, 595], [420, 595]][i]; expect(Math.abs(w - want[0])).toBeLessThan(2); expect(Math.abs(h - want[1])).toBeLessThan(2); });
});

test('printing a long document can be stopped', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await openApp(page);
  await addPdf(page, { pages: 60 });
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('canvas')).toBeVisible();
  await page.keyboard.press('Control+p');
  await page.locator('dialog[open]').getByRole('button', { name: '取消' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.prints)).toBe(0);
  // And it can be started again.
  await page.keyboard.press('Control+p');
  await expect(page.locator('dialog[open]')).toBeVisible();
});

test('pressing an empty part clears the selection', async ({ page }) => {
  test.skip(!wide(page), 'with a mouse');
  await openRich(page);
  await sheet(page, 1).locator('.textLayer span', { hasText: 'Chapter 1' }).dblclick();
  expect(await page.evaluate(() => getSelection().toString())).toContain('Chapter');
  const b = await sheet(page, 1).boundingBox();
  await page.mouse.click(b.x + b.width - 30, b.y + 400);
  expect(await page.evaluate(() => getSelection().toString())).toBe('');
});

test('dragging over an empty part selects up to the nearest text, also on the next page', async ({ page }) => {
  test.skip(!wide(page), 'with a mouse');
  await openRich(page);
  const box = (n, words) => sheet(page, n).locator('.textLayer span', { hasText: words }).first().boundingBox();
  const drag = async (from, x, y) => {
    await page.mouse.move(from.x + 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 15 });
    const text = await page.evaluate(() => getSelection().toString());
    await page.mouse.up();
    return text;
  };
  const title = await box(1, 'Chapter 1'), line = await box(1, 'Alpha');
  // Straight across the gap, ending to the right of the second line.
  expect((await drag(title, line.x + line.width + 120, line.y + line.height / 2)).replace(/\s+/g, ' ')).toBe('Chapter 1 Alpha beta gamma, page number 1.');
  await page.locator('#vwWhole').click();
  await page.locator('#vwScroll').evaluate(el => { el.scrollTop = el.clientHeight * .6; });
  await expect(sheet(page, 2).locator('.textLayer .endOfContent')).toBeAttached();
  await page.locator('#vwScroll').evaluate(el => { el.scrollTop = 40; });
  const start = await box(1, 'Alpha');
  await page.mouse.move(start.x + 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y + 60, { steps: 5 });
  await page.locator('#vwScroll').evaluate(el => { el.scrollTop += el.clientHeight * .5; });
  const target = await box(2, 'Chapter 2');
  await page.mouse.move(target.x + target.width + 80, target.y + target.height / 2, { steps: 10 });
  const text = await page.evaluate(() => getSelection().toString());
  await page.mouse.up();
  expect(text).toContain('Alpha beta gamma, page number 1.');
  expect(text).toContain('Chapter 2');
});
