import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pdfLib from 'pdf-lib';
import { dropFiles, openApp, zipFiles } from './helpers.mjs';

const { PDFDocument, StandardFonts, degrees } = pdfLib;
const wide = page => page.viewportSize().width >= 1024;
const items = page => page.locator('.cmp-item');
const marks = (page, side, kind) => page.locator(`[data-pane="${side}"] .cmp-marks .${kind}`);

// Every page has a header with the version and the page number.
async function make(pages, { version = 2, rotate = 0 } = {}) {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  pages.forEach((lines, i) => {
    const p = pdf.addPage([400, 600]); if (rotate) p.setRotation(degrees(rotate));
    p.drawText(`Document QP-01 version ${version}`, { x: 40, y: 570, size: 9, font });
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: 300, y: 570, size: 9, font });
    lines.forEach((s, k) => p.drawText(s, { x: 40, y: 520 - k * 24, size: 12, font }));
  });
  return Buffer.from(await pdf.save());
}
const more = n => Array.from({ length: 12 }, (_, k) => `Clause ${n}.${k + 1} stays as it was written before.`);
const OLD = [['Every department reviews its documents yearly.', ...more(1)], more(2), ['Obsolete copies are stamped. Paper is kept five years.', ...more(3)], more(4), ['Effective 2025-06-01.', ...more(5)]];
const NEW = [['Every department reviews its documents monthly.', ...more(1)], more(2), ['Obsolete copies are stamped.', ...more(3)], ['External documents are registered by the receiving unit.'], more(4), ['Effective 2026-12-01.', ...more(5)]];

async function open(page) { await openApp(page); await page.locator('#compare').click(); await expect(page.locator('#cmpStart')).toBeDisabled(); }
async function start(page, a, b) {
  await open(page);
  await dropFiles(page, [{ name: 'QP-01_v2.pdf', bytes: a ?? await make(OLD) }, { name: 'QP-01_v3.pdf', bytes: b ?? await make(NEW, { version: 3 }) }]);
  await page.locator('#cmpStart').click();
  await expect(page.locator('#cmpSum')).toBeVisible();
}

test('two versions: the list, the marks on both pages, and one after another', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await start(page);
  await expect(page.locator('#cmpSum')).toContainText('共 4 處');
  await expect(items(page)).toHaveCount(4);
  await expect(items(page).nth(0).locator('del')).toHaveText('yearly');
  await expect(items(page).nth(0).locator('ins')).toHaveText('monthly');
  await expect(items(page).nth(1)).toContainText('Paper is kept five years.');
  await expect(items(page).nth(2)).toContainText('External documents');
  await expect(items(page).nth(3)).toContainText('舊 第 5 頁 → 新 第 6 頁');
  await page.locator('#cmpFilter').getByText('修改 2').click();
  await expect(items(page)).toHaveCount(2);
  await page.locator('#cmpFilter').getByText('全部 4').click();

  await items(page).nth(0).click();
  await expect(page.locator('#cmpAt')).toContainText('第 1 處，共 4 處');
  await expect(marks(page, 'new', 'add.on')).toBeInViewport();
  if (wide(page)) await expect(marks(page, 'old', 'del.on')).toBeInViewport();
  await page.locator('#cmpNext').click();
  await expect(page.locator('#cmpAt')).toContainText('第 2 處');
  await expect(marks(page, 'old', 'del.on')).toBeInViewport();
  await page.locator('#cmpPrev').click(); await page.locator('#cmpPrev').click();
  await expect(page.locator('#cmpAt')).toContainText('第 4 處');
  if (!wide(page)) {
    await expect(page.locator('#cmpWords')).toContainText('2025-06-01');
    await page.locator('.cmp-sides').getByText('舊版 第 5 頁').click();
    await expect(marks(page, 'old', 'del.on')).toBeInViewport();
    await page.getByRole('button', { name: '回到差異清單' }).click();
    await expect(items(page).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('a mark covers the letters that changed', async ({ page }) => {
  for (const rotate of [0, 90]) {
    await start(page, await make(OLD, { rotate }), await make(NEW, { version: 3, rotate }));
    // (On a page that lies on its side the header is not recognised, so it is in the list too.)
    await items(page).filter({ hasText: 'monthly' }).click();
    const m = marks(page, 'new', 'add.on');
    await expect(m).toBeInViewport();
    const [box, sheet] = await m.evaluate(el => [el, el.closest('.cmp-page')].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
    // "monthly" on the first line: baseline 80 pt from the top of the unturned page.
    const k = sheet[rotate ? 3 : 2] / 400, along = rotate ? (box[1] - sheet[1]) / k : (box[0] - sheet[0]) / k, across = rotate ? sheet[2] / k - (box[0] - sheet[0] + box[2] / 2) / k : (box[1] - sheet[1] + box[3] / 2) / k;
    expect(along).toBeGreaterThan(200); expect(along).toBeLessThan(300);
    expect(Math.abs(across - 76)).toBeLessThan(6);
  }
});

test('both sides scroll together, and separately when switched off', async ({ page }) => {
  test.skip(!wide(page), 'side by side is for wide screens');
  await start(page);
  const top = side => page.locator(`[data-pane="${side}"] .cmp-scroll`).evaluate(el => el.scrollTop);
  const move = (side, y) => page.locator(`[data-pane="${side}"] .cmp-scroll`).evaluate((el, y) => { el.scrollTop = y; }, y);
  await expect(marks(page, 'old', 'del.on')).toBeInViewport();
  // The last page of the old one is the fifth, of the new one the sixth.
  await move('old', 1e6);
  await expect(page.locator('[data-where="old"]')).toHaveText('第 5 頁，共 5 頁');
  await expect(page.locator('[data-where="new"]')).toHaveText('第 6 頁，共 6 頁');
  await move('new', 0);
  await expect(page.locator('[data-where="old"]')).toHaveText('第 1 頁，共 5 頁');
  await page.locator('#cmpSync').uncheck();
  const before = await top('new');
  await move('old', 900);
  await expect(page.locator('[data-where="old"]')).not.toHaveText('第 1 頁，共 5 頁');
  expect(await top('new')).toBe(before);
});

test('what is ignored can be changed on the result', async ({ page }) => {
  await start(page, await make(OLD), await make(OLD, { version: 3 }));
  await expect(page.locator('#cmpSum')).toHaveText('沒有差異');
  await expect(page.locator('#cmpSave')).toBeDisabled();
  await page.locator('#cmpSet').click();
  await page.locator('#cmpSetBox').getByText('頁首、頁尾與頁碼').click();
  await expect(page.locator('#cmpSum')).toContainText('共 5 處');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cmpSetBox')).toBeHidden();
  await expect(page.locator('#cmpSave')).toBeEnabled();
});

test('the Excel list', async ({ page }) => {
  await start(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#cmpSave').click()]);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  const files = await zipFiles(bytes), names = Array.isArray(files) ? files.map(f => f.name) : Object.keys(files);
  expect(names).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml']));
  await expect(page.locator('#statusText')).toContainText('比較_QP-01_v2_v3.xlsx');
});

test('choosing files: swap, a scan, a file that is no PDF, and back home', async ({ page }) => {
  await open(page);
  const scan = await PDFDocument.create(); scan.addPage([300, 300]);
  await dropFiles(page, [{ name: 'old.pdf', bytes: await make(OLD) }]);
  await expect(page.locator('[data-slot="old"]')).toContainText('5 頁 · 有文字可以比較');
  await dropFiles(page, [{ name: 'scan.pdf', bytes: await scan.save() }]);
  await expect(page.locator('[data-slot="new"]')).toContainText('看起來是掃描檔');
  await expect(page.locator('#cmpStart')).toBeDisabled();
  await page.locator('#cmpSwap').click();
  await expect(page.locator('[data-slot="new"]')).toContainText('old.pdf');
  await dropFiles(page, [{ name: 'photo.jpg', type: 'image/jpeg', bytes: [1] }]);
  await expect(page.locator('#statusText')).toContainText('只能比較 PDF');
  await dropFiles(page, [{ name: 'broken.pdf', bytes: [1, 2, 3] }]);
  await expect(page.locator('#statusText')).toContainText('無法開啟「broken.pdf」');
  await expect(page.locator('[data-slot="new"]')).toContainText('old.pdf');
  await page.locator('#cmpHome').click();
  await expect(page.locator('#drop')).toBeVisible();
  await expect(page.locator('#compare')).toBeFocused();
  // Files dropped at home go to the workspace again.
  await dropFiles(page, [{ name: 'work.pdf', bytes: await make([['A']]) }]);
  await expect(page.locator('.page')).toHaveCount(1);
});

for (const theme of ['light', 'dark']) test(`no problems axe can find (${theme})`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(t => { try { localStorage.setItem('qpdf-theme', t); } catch {} }, theme);
  const problems = async () => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.textLayer').analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 4).map(n => n.target.join(' ')).join(' | ')}`);
  await open(page);
  expect(await problems(), 'choosing').toEqual([]);
  await dropFiles(page, [{ name: 'a.pdf', bytes: await make(OLD) }, { name: 'b.pdf', bytes: await make(NEW) }]);
  await expect(page.locator('#cmpStart')).toBeEnabled();
  expect(await problems(), 'ready').toEqual([]);
  await page.locator('#cmpStart').click();
  await expect(items(page)).toHaveCount(4);
  await page.locator('#cmpSet').click();
  expect(await problems(), 'result').toEqual([]);
  await page.keyboard.press('Escape');
  await items(page).nth(1).click();
  expect(await problems(), 'one difference').toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
