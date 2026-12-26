import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pdfLib from 'pdf-lib';
import { choose, dropFiles, exportFile, openApp } from './helpers.mjs';

const { PDFDocument, PDFName, PDFTextField, StandardFonts, degrees, rgb } = pdfLib;
const wide = page => page.viewportSize().width >= 1024;
const sheet = (page, n) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const input = (page, label) => page.locator('.vw-fields').getByLabel(label, { exact: true });

// Two pages of 400 × 600 with one field of every kind.
async function makeForm({ rotate = 0 } = {}) {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica), form = pdf.getForm();
  const [a, b] = [pdf.addPage([400, 600]), pdf.addPage([400, 600])], look = { borderWidth: 1, borderColor: rgb(.4, .4, .4), backgroundColor: rgb(1, 1, 1), font };
  a.drawText('Application', { x: 40, y: 550, size: 18, font });
  const text = (name, page, y, height = 24, more) => { const f = form.createTextField(name); more?.(f); f.addToPage(page, { x: 100, y, width: 250, height, ...look }); f.setFontSize(12); return f; };
  text('who.name', a, 480); text('who.unit', a, 440); text('why', a, 320, 80, f => f.enableMultiline());
  const kind = form.createRadioGroup('kind');
  kind.addOptionToPage('new', a, { x: 100, y: 280, width: 16, height: 16, ...look, font: undefined }); kind.addOptionToPage('change', a, { x: 160, y: 280, width: 16, height: 16, ...look, font: undefined });
  form.createCheckBox('copy').addToPage(a, { x: 100, y: 240, width: 16, height: 16, ...look, font: undefined });
  const years = form.createDropdown('years'); years.addOptions(['one', 'three', 'five']); years.select('one'); years.addToPage(a, { x: 100, y: 200, width: 120, height: 24, ...look });
  text('who.boss', b, 480);
  if (rotate) pdf.getPages().forEach(p => p.setRotation(degrees(rotate)));
  return Buffer.from(await pdf.save());
}
async function openForm(page, files) {
  await openApp(page);
  await dropFiles(page, files);
  await expect(page.locator('.page').first()).toBeVisible();
  await page.locator('#modes [data-view="view"]').click();
  await expect(input(page, 'who.name').first()).toBeAttached();
  if (wide(page)) await page.locator('#vwWhole').click();
}
const start = async (page, options) => openForm(page, [{ name: 'form.pdf', bytes: await makeForm(options) }]);
async function fillIn(page) {
  await input(page, 'who.name').fill('王小明');
  await input(page, 'why').fill('改為兩份');
  await input(page, 'kind：change').check();
  await input(page, 'copy').check();
  await input(page, 'years').selectOption('three');
}
async function save(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#vwSave').click()]);
  return Buffer.concat(await (await download.createReadStream()).toArray());
}
const values = async bytes => {
  const form = (await PDFDocument.load(bytes)).getForm(), out = {};
  for (const f of form.getFields()) out[f.getName()] = f instanceof PDFTextField ? f.getText() ?? '' : f.isChecked ? f.isChecked() : [].concat(f.getSelected()).join();
  return out;
};
const FILLED = { 'who.name': '王小明', 'who.unit': '', why: '改為兩份', kind: 'change', copy: true, years: 'three', 'who.boss': '' };
const boxes = async bytes => {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map(p => (p.node.Annots()?.asArray() || []).map(r => pdf.context.lookup(r)).filter(d => d.get(PDFName.of('Subtype')) === PDFName.of('Widget')).map(d => d.lookup(PDFName.of('Rect')).asArray().map(n => Math.round(n.asNumber()))));
};
// How dark each spot is once PDF.js draws the file (fractions of the page: x, y, w, h).
const ink = (page, bytes, spots, n = 1) => page.evaluate(async ([data, spots, n]) => {
  const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) }), p = await (await task.promise).getPage(n), vp = p.getViewport({ scale: 2 }), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: g, viewport: vp }).promise;
  const out = spots.map(([x, y, w, h]) => { const d = g.getImageData(x * c.width, y * c.height, w * c.width, h * c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 110) k++; return k; });
  await task.destroy(); return out;
}, [[...bytes], spots, n]);
const NAME = [.26, .166, .2, .03], UNIT = [.26, .233, .2, .03]; // inside 姓名 and 單位, without their borders

test('fill in a form; other programs find the values, and it can be filled in again', async ({ page }) => {
  await start(page);
  await expect(page.locator('.form-bar')).toBeVisible();
  await expect(page.locator('#docDirty')).toBeHidden();
  await fillIn(page);
  const bytes = await save(page);
  expect(await values(bytes)).toEqual(FILLED);
  expect((await boxes(bytes)).map(p => p.length)).toEqual([7, 1]);
  const [name, unit] = await ink(page, bytes, [NAME, UNIT]);
  expect(name).toBeGreaterThan(60); expect(unit).toBe(0);
  await openForm(page, [{ name: 'again.pdf', bytes }]);
  await expect(input(page, 'who.name')).toHaveValue('王小明');
  await expect(input(page, 'kind：change')).toBeChecked();
  await expect(input(page, 'years')).toHaveValue('three');
  await input(page, 'who.name').fill('');
  await input(page, 'copy').uncheck();
  const again = await save(page);
  expect(await values(again)).toEqual({ ...FILLED, 'who.name': '', copy: false });
  expect((await ink(page, again, [NAME]))[0]).toBe(0);
});

test('Tab goes from field to field, across pages', async ({ page }) => {
  await start(page);
  await page.locator('[data-form="next"]').click();
  const at = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  await expect.poll(at).toBe('who.name');
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(60); seen.push(await at()); }
  expect(seen).toEqual(['who.unit', 'why', 'kind：new', 'copy', 'years', 'who.boss']);
  await expect(page.locator('#vwPage')).toHaveValue('2');
  await page.keyboard.press('Shift+Tab');
  await expect.poll(at).toBe('years');
  await page.keyboard.press('Escape');
  await expect(page.locator('#vwScroll')).toBeFocused();
});

test('clearing can be undone; typing the old value back is no change', async ({ page }) => {
  await start(page);
  await fillIn(page);
  await page.locator('[data-form="clear"]').click();
  await expect(input(page, 'who.name')).toHaveValue('');
  await expect(input(page, 'kind：change')).not.toBeChecked();
  await page.keyboard.press('Control+z');
  await expect(input(page, 'who.name')).toHaveValue('王小明');
  await expect(input(page, 'kind：change')).toBeChecked();
  await expect(input(page, 'years')).toHaveValue('three');
  // One step for each field, however much was typed.
  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z');
  await expect(input(page, 'who.name')).toHaveValue('');
  await expect(input(page, 'years')).toHaveValue('one');
  await expect(page.locator('#docDirty')).toBeHidden();
  // The file itself stays open.
  await page.keyboard.press('Control+z');
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await input(page, 'who.unit').fill('A');
  await expect(page.locator('#docDirty')).toHaveCount(1);
  await input(page, 'who.unit').fill('');
  await expect(page.locator('#vwSave')).toBeHidden();
});

test('fields keep their place and value on turned, copied and combined pages', async ({ page }) => {
  await start(page);
  await fillIn(page);
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.page').first().click();
  await page.locator('#rot').click(); await page.locator('#dup').click(); await page.locator('#clearSel').click();
  await expect(page.locator('.page')).toHaveCount(3);
  const { bytes } = await exportFile(page);
  expect(await values(bytes)).toEqual(FILLED);
  const got = await boxes(bytes);
  // Clockwise on 600 × 400: (100, 480)–(350, 504) → (480, 50)–(504, 300), and 1 for the border.
  expect(got[0]).toContainEqual([480, 50, 505, 301]);
  const other = got.find((p, i) => i && p.length === 7);
  expect(other).toContainEqual([480, 50, 505, 301]);
  // The text runs down the page there: x from the top edge of the field, y from its left.
  expect((await ink(page, bytes, [[1 - .166 - .03, .26, .03, .2]]))[0]).toBeGreaterThan(60);
  // In 檢視 the inputs lie on their turned page and still work.
  await page.locator('#modes [data-view="view"]').click();
  const first = sheet(page, 1).getByLabel('who.unit', { exact: true });
  await first.fill('管理課');
  const f = await first.boundingBox(), s = await sheet(page, 1).boundingBox();
  expect(f.height).toBeGreaterThan(f.width * 5);
  expect(Math.abs((f.x - s.x) / s.width - 440 / 600)).toBeLessThan(.01);
  // The copy has the same fields, so it shows the same.
  await page.locator('#vwPage').fill('3'); await page.locator('#vwPage').press('Enter');
  await expect(sheet(page, 3).getByLabel('who.unit', { exact: true })).toHaveValue('管理課');
});

test('a page that keeps its /Rotate, two pages to a sheet, small files, pictures and text', async ({ page }) => {
  await start(page, { rotate: 90 });
  await fillIn(page);
  await page.locator('#modes [data-view="edit"]').click();
  const one = (await exportFile(page)).bytes;
  expect(await values(one)).toEqual(FILLED);
  await choose(page, 'layout', '2');
  const two = (await exportFile(page)).bytes;
  expect(await values(two)).toEqual(FILLED);
  expect((await boxes(two)).map(p => p.length)).toEqual([8]);
  await choose(page, 'layout', '1'); await choose(page, 'size', 'min');
  expect(await values((await exportFile(page)).bytes)).toEqual(FILLED);
  await choose(page, 'fmt', 'text');
  const text = (await exportFile(page)).bytes.toString();
  expect(text).toContain('王小明'); expect(text).toContain('改為兩份');
});

test('two forms with the same field names stay apart', async ({ page }) => {
  const bytes = await makeForm();
  await openForm(page, [{ name: 'a.pdf', bytes }, { name: 'b.pdf', bytes }]);
  await sheet(page, 1).getByLabel('who.name', { exact: true }).fill('甲');
  await page.locator('#vwPage').fill('3'); await page.locator('#vwPage').press('Enter');
  const second = sheet(page, 3).getByLabel('who.name', { exact: true });
  await expect(second).toHaveValue('');
  await second.fill('乙');
  const got = await values(await save(page));
  expect([got['who.name'], got['who.name_2']]).toEqual(['甲', '乙']);
});

test('split files each keep their own fields', async ({ page }) => {
  await start(page);
  await fillIn(page);
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.page').nth(1).click(); await page.locator('#exc').click(); await page.locator('#clearSel').click();
  await choose(page, 'fmt', 'split');
  const got = await values((await exportFile(page)).bytes);
  const { 'who.boss': gone, ...rest } = FILLED;
  expect(got).toEqual(rest);
});

test('thumbnails and print show what was filled in', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await start(page);
  const dark = loc => loc.evaluate((c, [x, y, w, h]) => {
    const W = c.naturalWidth || c.width, H = c.naturalHeight || c.height, t = document.createElement('canvas'); t.width = W; t.height = H; const g = t.getContext('2d'); g.drawImage(c, 0, 0);
    const d = g.getImageData(x * W, y * H, w * W, h * H).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 170 && d[i + 3]) k++; return k;
  }, NAME);
  await input(page, 'who.name').fill('王小明王小明');
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  expect(await dark(page.locator('#printBox img').first())).toBeGreaterThan(100);
  await page.locator('#modes [data-view="edit"]').click();
  await expect.poll(() => dark(page.locator('.page canvas').first())).toBeGreaterThan(5);
});

test('empty boxes stay empty in thumbnails, print and on the page once something is filled in', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await start(page);
  await input(page, 'who.name').fill('王');
  // The middle of the box of 附件 (100–116, 240–256) and of the round button 修訂.
  const middle = loc => loc.evaluate(c => [[108, 248], [168, 288]].map(([x, y]) => {
    const W = c.naturalWidth || c.width, H = c.naturalHeight || c.height, t = document.createElement('canvas'); t.width = W; t.height = H; const g = t.getContext('2d'); g.drawImage(c, 0, 0);
    const k = W / 400, d = g.getImageData((x - 5) * k, (600 - y - 5) * k, 10 * k, 10 * k).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 3]) n++; return n;
  }));
  expect(await middle(sheet(page, 1).locator('canvas'))).toEqual([0, 0]);
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  expect(await middle(page.locator('#printBox img').first())).toEqual([0, 0]);
  await page.locator('#modes [data-view="edit"]').click();
  await expect(page.locator('.page canvas').first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await middle(page.locator('.page canvas').first())).toEqual([0, 0]);
});

test('while 標註 is open the fields wait; the bar and the fields are accessible', async ({ page }) => {
  await start(page);
  await page.waitForTimeout(300);
  const problems = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`);
  expect(problems).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#vwNotes').click();
  await expect(page.locator('.form-bar')).toBeHidden();
  await page.locator('.note-tools [data-tool="text"]').click();
  const b = await input(page, 'who.name').boundingBox();
  await page.mouse.click(b.x + 30, b.y + b.height / 2);
  await expect(page.locator('.note-typing textarea')).toBeFocused();
});
