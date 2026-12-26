import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pdfLib from 'pdf-lib';
import { choose, dropFiles, exportFile, makeSolidPng, openApp } from './helpers.mjs';

const { PDFDocument, PDFName, StandardFonts } = pdfLib;
const wide = page => page.viewportSize().width >= 1024;
const sheet = (page, n = 1) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const made = (page, n = 1) => sheet(page, n).locator('.note-field');
const input = (page, label) => page.locator('.vw-fields').getByLabel(label, { exact: true });
const tool = (page, name) => page.locator(`.note-tools [data-tool="${name}"]`).click();
const done = page => page.locator('.note-bar [data-act="done"]').click();
const labels = page => made(page).evaluateAll(l => l.map(g => g.getAttribute('aria-label').replace('表單欄位：', '')));

// 400 × 600, no fields: a line to fill in, a table of two rows, and two printed boxes.
async function plain() {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([400, 600]);
  const t = (s, x, y) => p.drawText(s, { x, y, size: 12, font });
  t('Name:', 40, 540); t('Unit', 45, 480); t('Reason', 45, 430);
  for (const [x1, y1, x2, y2] of [[40, 500, 360, 500], [40, 470, 360, 470], [40, 390, 360, 390], [40, 390, 40, 500], [120, 390, 120, 500], [360, 390, 360, 500]]) p.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1 });
  for (const [x, s] of [[40, 'Good'], [140, 'Bad']]) { p.drawRectangle({ x, y: 340, width: 11, height: 11, borderWidth: 1 }); t(s, x + 16, 341); }
  pdf.addPage([400, 600]);
  return Buffer.from(await pdf.save());
}
async function start(page, files) {
  await openApp(page);
  await dropFiles(page, files || [{ name: 'plain.pdf', bytes: await plain() }]);
  await expect(page.locator('.page').first()).toBeVisible();
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page).locator('.vw-text')).toBeAttached();
  if (wide(page)) await page.locator('#vwWhole').click();
  await page.locator('#vwNotes').click();
  await tool(page, 'fields');
  await page.waitForTimeout(300);
}
// Points of the 400 × 600 page, y up as in the file.
async function at(page, x, y, n = 1) { const b = await sheet(page, n).boundingBox(); return [b.x + b.width * x / 400, b.y + b.height * (600 - y) / 600]; }
async function drag(page, a, b) { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b); await page.mouse.up(); }
async function buildForm(page) {
  await tool(page, 'f-text'); await drag(page, await at(page, 80, 554), await at(page, 240, 536));
  await page.mouse.click(...await at(page, 200, 485));
  await tool(page, 'f-multi'); await page.mouse.click(...await at(page, 200, 420));
  await tool(page, 'f-radio'); await page.mouse.click(...await at(page, 46, 346)); await page.mouse.click(...await at(page, 145, 346));
  await tool(page, 'f-choice'); await page.mouse.click(...await at(page, 40, 290));
  await page.keyboard.type('早班\n中班'); await page.locator('.note-card [data-set="label"]').fill('班別'); await page.locator('.note-card [data-card="x"]').click();
}
async function save(page) {
  if (await page.locator('.note-bar').count()) await done(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#vwSave').click()]);
  return Buffer.concat(await (await download.createReadStream()).toArray());
}
// The fields as pdf-lib finds them: {name: [kind, value, x, y, w, h of the first box]}.
async function fields(bytes) {
  const pdf = await PDFDocument.load(bytes), out = {};
  for (const f of pdf.getForm().getFields()) {
    const r = f.acroField.getWidgets()[0].getRectangle(), kind = f.constructor.name.replace('PDF', '');
    out[f.getName()] = [kind, f.getText ? f.getText() ?? '' : f.isChecked ? f.isChecked() : [].concat(f.getSelected()).join(), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }
  return out;
}

test('make a form from a plain page: names come from the page, cells and printed boxes are followed', async ({ page }) => {
  await start(page);
  await buildForm(page);
  expect((await labels(page)).sort()).toEqual(['Name', 'Unit', 'Reason', '單選題 1：Good', '單選題 1：Bad', '班別'].sort());
  const got = await fields(await save(page));
  expect(Object.keys(got).sort()).toEqual(['Name', 'Unit', 'Reason', '單選題 1', '班別'].sort());
  expect(got['單選題 1'][0]).toBe('RadioGroup'); expect(got['班別'][0]).toBe('Dropdown');
  const near = (name, want, d = 3) => want.forEach((v, i) => expect(Math.abs(got[name][i + 2] - v), `${name}: ${got[name]}`).toBeLessThanOrEqual(d));
  near('Unit', [122, 471, 236, 27]); near('Reason', [122, 391, 236, 77]); near('單選題 1', [39, 339, 13, 13], 2);
});

test('the new form can be filled in at once, downloaded, and changed again later', async ({ page }) => {
  await start(page);
  await buildForm(page);
  await done(page);
  await expect(page.locator('.form-bar')).toBeVisible();
  await input(page, 'Name').fill('王小明');
  await input(page, '單選題 1：Bad').check();
  await input(page, '班別').selectOption('中班');
  const bytes = await save(page), got = await fields(bytes);
  expect(got.Name[1]).toBe('王小明'); expect(got['單選題 1'][1]).toBe('1'); expect(got['班別'][1]).toBe('中班');
  // Open the download: fields in the file have to be taken over before they can be moved.
  await start(page, [{ name: 'made.pdf', bytes }]);
  await expect(made(page)).toHaveCount(0);
  await page.locator('[data-k="convert"]').click();
  await expect(made(page)).toHaveCount(6);
  await tool(page, 'cur');
  const [x, y] = await at(page, 100, 545), [x2, y2] = await at(page, 150, 575);
  await drag(page, [x, y], [x2, y2]);
  await page.keyboard.press('Enter');
  await page.locator('.note-card [data-set="label"]').fill('申請人');
  await page.locator('.note-card [data-set="required"]').check();
  await page.keyboard.press('Escape');
  await done(page);
  // What was filled in stays with the field, also under its new name.
  await expect(input(page, '申請人')).toHaveValue('王小明');
  await expect(input(page, '單選題 1：Bad')).toBeChecked();
  const again = await fields(await save(page));
  expect(Object.keys(again)).toHaveLength(5);
  expect(again['申請人'][1]).toBe('王小明');
  expect(Math.abs(again['申請人'][2] - got.Name[2] - 50)).toBeLessThanOrEqual(2);
  expect(Math.abs(again['申請人'][3] - got.Name[3] - 30)).toBeLessThanOrEqual(2);
  expect(again['班別'][1]).toBe('中班');
});

test('settings, copies, undo and unique names', async ({ page }) => {
  await start(page);
  await tool(page, 'f-check'); await page.mouse.click(...await at(page, 60, 200));
  await expect.poll(() => labels(page)).toEqual(['勾選框 1']);
  await page.keyboard.press('Control+d');
  await expect.poll(() => labels(page)).toEqual(['勾選框 1', '勾選框 2']);
  const [a, b] = [await made(page).nth(0).boundingBox(), await made(page).nth(1).boundingBox()];
  expect(b.y).toBeGreaterThan(a.y + a.height); expect(Math.abs(a.x - b.x)).toBeLessThan(2);
  // The same name for two fields would tie them together.
  await page.keyboard.press('Enter'); await page.locator('.note-card [data-set="label"]').fill('勾選框 1'); await page.keyboard.press('Enter');
  await expect(page.locator('.note-card')).toHaveCount(0);
  expect(Object.keys(await fields(await save(page))).sort()).toEqual(['勾選框 1', '勾選框 1 2']);
  await page.locator('#vwNotes').click(); await tool(page, 'fields');
  for (let i = 0; i < 3; i++) await page.locator('.note-bar [data-act="undo"]').click();
  await expect(made(page)).toHaveCount(0);
  await expect(page.locator('.note-bar [data-act="undo"]')).toBeDisabled();
  await page.locator('.note-bar [data-act="redo"]').click();
  await expect(made(page)).toHaveCount(1);
  await made(page).click(); await page.keyboard.press('Delete');
  await done(page);
  await expect(page.locator('.form-bar')).toHaveCount(0);
});

test('a question of round buttons shares its name and 必填', async ({ page }) => {
  await start(page);
  await tool(page, 'f-radio'); await page.mouse.click(...await at(page, 46, 346)); await page.mouse.click(...await at(page, 145, 346));
  // Far away: another question.
  await page.mouse.click(...await at(page, 60, 200));
  expect(await labels(page)).toEqual(['單選題 1：Good', '單選題 1：Bad', '單選題 2：選項 1']);
  await tool(page, 'cur'); await made(page).first().click(); await page.keyboard.press('Enter');
  await page.locator('.note-card [data-set="group"]').fill('結果'); await page.locator('.note-card [data-set="required"]').check();
  await page.keyboard.press('Escape');
  expect(await labels(page)).toEqual(['結果：Good', '結果：Bad', '單選題 2：選項 1']);
  const pdf = await PDFDocument.load(await save(page)), f = pdf.getForm().getRadioGroup('結果');
  expect(f.getOptions()).toHaveLength(2); expect(f.isRequired()).toBe(true);
});

test('fields made here follow turned and copied pages and every kind of download', async ({ page }) => {
  await start(page);
  await buildForm(page); await done(page);
  await input(page, 'Name').fill('ABC');
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.page').first().click(); await page.locator('#rot').click(); await page.locator('#clearSel').click();
  const turned = (await exportFile(page)).bytes, got = await fields(turned);
  // (122, 471, 236 × 27) clockwise on 600 × 400 → (471, 400 − 122 − 236).
  [471, 42, 27, 236].forEach((v, i) => expect(Math.abs(got.Unit[i + 2] - v), String(got.Unit)).toBeLessThanOrEqual(3));
  const mk = (await PDFDocument.load(turned)).getForm().getTextField('Unit').acroField.getWidgets()[0].dict.lookup(PDFName.of('MK'));
  expect(mk.lookup(PDFName.of('R')).asNumber()).toBe(270);
  await choose(page, 'layout', '2');
  expect((await fields((await exportFile(page)).bytes)).Name[1]).toBe('ABC');
  await choose(page, 'layout', '1'); await choose(page, 'fmt', 'text');
  expect((await exportFile(page)).bytes.toString()).toContain('ABC');
});

test('a photo can become a form as well', async ({ page }) => {
  await start(page, [{ name: 'a.png', type: 'image/png', bytes: makeSolidPng(300, 200, [250, 250, 250]) }]);
  await expect(page.locator('#vwNote')).toBeHidden();
  await tool(page, 'f-text');
  const b = await sheet(page).boundingBox();
  await drag(page, [b.x + b.width * .2, b.y + b.height * .2], [b.x + b.width * .8, b.y + b.height * .4]);
  await expect(made(page)).toHaveCount(1);
  await done(page);
  await input(page, '文字欄 1').fill('照片');
  expect((await fields(await save(page)))['文字欄 1'][1]).toBe('照片');
});

test('the tools for fields are accessible, work from the keyboard and stay on screen', async ({ page }) => {
  await start(page);
  await page.locator('.note-tools [data-tool="f-text"]').focus();
  await page.keyboard.press('Enter');
  await expect(made(page)).toHaveCount(1);
  await page.locator('[data-k="set"]').click();
  const problems = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`);
  expect(problems).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const c = await page.locator('.note-card').boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x + c.width).toBeLessThanOrEqual(page.viewportSize().width);
  await page.keyboard.press('Escape');
  await tool(page, 'notes');
  await expect(page.locator('.note-tools [data-tool="hl"]')).toBeVisible();
  // As a 標註 the field is an input again, and 標註 in the list are only 標註.
  await expect(made(page)).toHaveCount(0);
  await expect(page.locator('.vw-field')).toHaveCount(1);
});

test('a highlight can be chosen by clicking on its text', async ({ page }) => {
  await start(page);
  await tool(page, 'notes'); await tool(page, 'hl');
  const s = await sheet(page).locator('.textLayer span').first().boundingBox();
  await drag(page, [s.x + 1, s.y + s.height / 2], [s.x + s.width - 1, s.y + s.height / 2]);
  await tool(page, 'cur');
  await page.mouse.click(s.x + s.width / 2, s.y + s.height / 2);
  await page.keyboard.press('Delete');
  await expect(sheet(page).locator('.note')).toHaveCount(0);
});
