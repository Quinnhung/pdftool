import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addPdf, choose, closePanel, dropFiles, exportFile, makeSolidPng, openApp } from './helpers.mjs';

const wide = page => page.viewportSize().width >= 1024;
const sheet = (page, n) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const notes = (page, n = 1) => sheet(page, n).locator('.note');
const tool = (page, name) => page.locator(`.note-tools [data-tool="${name}"]`).click();
const done = page => page.locator('.note-bar [data-act="done"]').click();
async function openNotes(page) {
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('.vw-text')).toBeAttached();
  await page.locator('#vwNotes').click();
  await expect(page.locator('.note-bar')).toBeVisible();
  // The whole page on screen, so every spot can be clicked.
  if (wide(page)) await page.locator('#vwWhole').click();
}
async function start(page, options = {}) { await openApp(page); await addPdf(page, options); await openNotes(page); }
// Points are fractions of the page.
async function at(page, n, x, y) { const b = await sheet(page, n).boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; }
async function drag(page, from, to) {
  await page.mouse.move(...from); await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); await page.mouse.move(...to); await page.mouse.up();
}
const dragOn = async (page, a, b, n = 1) => drag(page, await at(page, n, ...a), await at(page, n, ...b));
async function markText(page, which) {
  await tool(page, which);
  const b = await sheet(page, 1).locator('.textLayer span').first().boundingBox();
  await drag(page, [b.x + 1, b.y + b.height / 2], [b.x + b.width - 1, b.y + b.height / 2]);
}
async function typeText(page, text, x = .3, y = .2) {
  await tool(page, 'text');
  await page.mouse.click(...await at(page, 1, x, y));
  await expect(page.locator('.note-typing textarea')).toBeFocused();
  await page.keyboard.type(text);
}
async function writeSignature(page) {
  const b = await page.locator('.sign-pad canvas').boundingBox();
  await drag(page, [b.x + 30, b.y + 30], [b.x + 180, b.y + 110]);
}
// On small screens the bar at the bottom, with 下載, comes back after 完成.
async function save(page) {
  const again = !wide(page) && await page.locator('.note-bar').count();
  if (again) await done(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#vwSave').click()]);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  if (again) await page.locator('#vwNotes').click();
  return bytes;
}
// What another PDF program sees: annotations, text, and the colour of a spot (fractions of the page).
const read = (page, bytes, spots = []) => page.evaluate(async ([data, spots]) => {
  const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) }), doc = await task.promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 2 }), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: g, viewport: vp }).promise;
    out.push({
      text: (await p.getTextContent()).items.map(t => t.str).join(' '),
      annots: (await p.getAnnotations()).map(a => { const q = [...vp.convertToViewportPoint(a.rect[0], a.rect[1]), ...vp.convertToViewportPoint(a.rect[2], a.rect[3])]; return { type: a.subtype, box: [Math.min(q[0], q[2]) / vp.width, Math.min(q[1], q[3]) / vp.height, Math.max(q[0], q[2]) / vp.width, Math.max(q[1], q[3]) / vp.height] }; }),
      colors: spots.map(([x, y]) => [...g.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data].slice(0, 3))
    });
  }
  await task.destroy();
  return out;
}, [Array.from(bytes), spots]);
const close = (got, want, d = .012) => got.forEach((v, i) => expect(Math.abs(v - want[i]), `${got} ~ ${want}`).toBeLessThan(d));
const yellow = ([r, g, b]) => r > 200 && g > 180 && b < 140;

test('highlight, underline and strike through text; the download has real annotations', async ({ page }) => {
  await start(page, { pages: 1 });
  await expect(page.locator('#docDirty')).toBeHidden();
  for (const t of ['hl', 'ul', 'st']) await markText(page, t);
  await expect(notes(page)).toHaveCount(3);
  await expect(notes(page).first()).toHaveAttribute('aria-label', /^螢光筆：.*Page 1/i);
  const shown = await notes(page).first().boundingBox(), box = await sheet(page, 1).boundingBox();
  await done(page);
  await expect(page.locator('.note-bar')).toHaveCount(0);
  await expect(notes(page)).toHaveCount(3);
  const [p] = await read(page, await save(page));
  expect(p.annots.map(a => a.type)).toEqual(['Highlight', 'Underline', 'StrikeOut']);
  close(p.annots[0].box, [(shown.x - box.x) / box.width, (shown.y - box.y) / box.height, (shown.x + shown.width - box.x) / box.width, (shown.y + shown.height - box.y) / box.height]);
  await expect(page.locator('#docDirty')).toBeHidden();
});

test('typed text can be changed, coloured, moved and deleted, and can be searched in the download', async ({ page }) => {
  await start(page, { pages: 1 });
  await typeText(page, '改為兩份 Two copies');
  await page.locator('.note-opts [data-k="big"]').click();
  await expect(page.locator('.note-typing textarea')).toBeFocused();
  await page.locator('.note-opts [aria-label="藍"]').click();
  await page.keyboard.type('！');
  await page.keyboard.press('Escape');
  const n = notes(page);
  await expect(n).toHaveAttribute('aria-label', '文字：改為兩份 Two copies！');
  await expect(n.locator('text')).toHaveAttribute('font-size', '16');
  await expect(n.locator('text')).toHaveAttribute('fill', '#1D4ED8');
  // Chosen after typing: arrow keys move it, Enter opens it again.
  const before = await n.boundingBox();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(async () => (await n.boundingBox()).x - before.x).toBeGreaterThan(4);
  await page.keyboard.press('Enter');
  await page.keyboard.press('End'); await page.keyboard.type(' 完成');
  await page.keyboard.press('Escape');
  await expect(n).toHaveAttribute('aria-label', /完成$/);
  const b = await n.boundingBox();
  await drag(page, [b.x + 10, b.y + b.height / 2], [b.x + 40, b.y + b.height / 2 + 60]);
  await expect.poll(async () => Math.round((await n.boundingBox()).y - b.y)).toBeGreaterThan(50);
  const [p] = await read(page, await save(page));
  expect(p.text.replace(/\s/g, '')).toContain('改為兩份Twocopies！完成');
  expect(p.annots).toEqual([]);
  await notes(page).click();
  await page.locator('.note-opts [data-k="del"]').click();
  await expect(notes(page)).toHaveCount(0);
  await expect(page.locator('#docDirty')).toBeHidden();
});

test('empty text leaves nothing behind; another click starts the next one', async ({ page }) => {
  await start(page, { pages: 1 });
  await typeText(page, '一');
  await page.mouse.click(...await at(page, 1, .3, .4));
  await page.keyboard.type('二');
  await page.mouse.click(...await at(page, 1, .3, .55));
  await expect(notes(page)).toHaveCount(2);
  await done(page);
  await expect(notes(page)).toHaveCount(2);
  await expect(page.locator('.note-typing')).toHaveCount(0);
});

test('lines, arrows and boxes: draw, resize, undo and redo', async ({ page }) => {
  await start(page, { pages: 2 });
  await tool(page, 'box'); await dragOn(page, [.3, .3], [.5, .4]);
  await tool(page, 'arrow'); await dragOn(page, [.3, .5], [.6, .45]);
  await tool(page, 'line'); await dragOn(page, [.3, .55], [.6, .55]);
  // A click without dragging draws nothing.
  await page.mouse.click(...await at(page, 1, .5, .6));
  await expect(notes(page)).toHaveCount(3);
  await tool(page, 'cur');
  await page.mouse.click(...await at(page, 1, .3, .35));
  await expect(page.locator('.note-grab')).toHaveCount(4);
  await dragOn(page, [.5, .4], [.6, .42]);
  await page.keyboard.press('Control+z');
  await expect(notes(page)).toHaveCount(3);
  await page.keyboard.press('Control+Shift+z');
  const [p, q] = await read(page, await save(page));
  expect(p.annots.map(a => a.type).sort()).toEqual(['Line', 'Line', 'Square']);
  close(p.annots.find(a => a.type === 'Square').box, [.3, .3, .6, .42]);
  expect(q.annots).toEqual([]);
  // Undo stops at the opened file.
  for (let i = 0; i < 6; i++) await page.keyboard.press('Control+z');
  await expect(notes(page)).toHaveCount(0);
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await expect(page.locator('.note-bar [data-act="undo"]')).toBeDisabled();
});

test('a signature is remembered only when asked, and used again', async ({ page }) => {
  await start(page, { pages: 1 });
  await tool(page, 'sign');
  await expect(page.locator('[data-use]')).toBeDisabled();
  await writeSignature(page);
  await page.locator('[data-use]').click();
  await expect(notes(page).locator('image')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('qpdf-signs'))).toBeNull();
  await tool(page, 'sign');
  await expect(page.locator('#signKept')).toBeHidden();
  await writeSignature(page);
  await page.locator('[data-keep]').check();
  await page.locator('[data-use]').click();
  await tool(page, 'sign');
  await page.locator('[data-kept="0"]').click();
  await expect(notes(page)).toHaveCount(3);
  await tool(page, 'sign');
  await page.locator('[data-forget="0"]').click();
  await expect(page.locator('#signKept')).toBeHidden();
  await page.locator('.sign-dialog [data-cancel]').click();
  await expect(notes(page)).toHaveCount(3);
});

test('a stamp from a picture loses its white background and keeps its colour in the PDF', async ({ page }) => {
  await start(page, { pages: 1 });
  await tool(page, 'sign');
  await page.locator('[data-way="file"]').click();
  const bytes = await page.evaluate(async () => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 300; c.height = 150; g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 150); g.fillStyle = '#d02020'; g.fillRect(50, 40, 200, 20); g.fillRect(50, 90, 200, 20);
    return [...new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', .95))).arrayBuffer())];
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-choose]').click()]);
  await chooser.setFiles({ name: 'stamp.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) });
  await expect(page.locator('.sign-drop img')).toBeVisible();
  await page.locator('[data-use]').click();
  // Over a yellow area, so a white background would show.
  const n = await notes(page).boundingBox(), s = await sheet(page, 1).boundingBox();
  const spot = f => [(n.x + n.width / 2 - s.x) / s.width, (n.y + n.height * f - s.y) / s.height];
  const [p] = await read(page, await save(page), [spot(.12), spot(.5)]);
  expect(p.colors[0][0]).toBeGreaterThan(170); expect(p.colors[0][1]).toBeLessThan(90);
  expect(p.colors[1]).toEqual([255, 255, 255]);
  // Trimmed to the ink: 200 × 70.
  expect(n.width / n.height).toBeCloseTo(200 / 70, 0);
});

test('text can be dragged like a signature: while typing, and with 文字 still chosen', async ({ page }) => {
  await start(page, { pages: 1 });
  await typeText(page, '邊打邊移');
  const box = page.locator('.note-typing textarea'), a = await box.boundingBox(), g = await page.locator('.note-move').boundingBox();
  await drag(page, [g.x + g.width / 2, g.y + g.height / 2], [g.x + g.width / 2 + 60, g.y + g.height / 2 + 50]);
  await expect(box).toBeFocused();
  await page.keyboard.type('好');
  const b = await box.boundingBox();
  expect(Math.round(b.x - a.x)).toBe(60); expect(Math.round(b.y - a.y)).toBe(50);
  // Clicking elsewhere puts it down (and starts the next one, left empty).
  await page.mouse.click(...await at(page, 1, .3, .7));
  const n = notes(page), c = await n.boundingBox();
  await drag(page, [c.x + 8, c.y + c.height / 2], [c.x + 48, c.y + c.height / 2 + 40]);
  await expect(page.locator('.note-typing')).toHaveCount(0);
  await expect.poll(async () => { const d = await n.boundingBox(); return [Math.round(d.x - c.x), Math.round(d.y - c.y)]; }).toEqual([40, 40]);
  await expect(n).toHaveAttribute('aria-label', '文字：邊打邊移好');
  // A click without moving changes the text.
  await page.waitForTimeout(350);
  const d = await n.boundingBox();
  await page.mouse.click(d.x + 8, d.y + d.height / 2);
  await expect(box).toHaveValue('邊打邊移好');
});

test('便利貼: only the icon is on the page; the text opens, is in the list and in the file', async ({ page }) => {
  await start(page, { pages: 2, sizes: [[400, 600], [400, 600]] });
  await tool(page, 'memo');
  await page.mouse.click(...await at(page, 1, .4, .3));
  const card = page.locator('.note-card');
  await expect(card.locator('textarea')).toBeFocused();
  // Closed without text, nothing is left, also not in 復原.
  await page.keyboard.press('Escape');
  await expect(notes(page)).toHaveCount(0);
  await expect(page.locator('.note-bar [data-act="undo"]')).toBeDisabled();
  await page.mouse.click(...await at(page, 1, .4, .3));
  await page.keyboard.type('請確認份數');
  await card.locator('[data-card="x"]').click();
  await expect(notes(page)).toHaveAttribute('aria-label', '便利貼：請確認份數');
  await tool(page, 'box'); await dragOn(page, [.3, .5], [.5, .6]);
  await done(page);
  await expect(card).toHaveCount(0);
  await notes(page).first().click();
  await expect(card.locator('textarea')).toHaveValue('請確認份數');
  await page.keyboard.press('Escape');
  await page.locator('#vwSideBtn').click(); if (wide(page)) await page.locator('#vwSideBtn').click();
  await page.locator('.vw-tabs [data-tab="notes"]').click();
  const list = page.locator('.vw-noted button');
  await expect(list).toHaveText([/第 1 頁 · 便利貼.*請確認份數/, /第 1 頁 · 方框/]);
  const problems = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`);
  expect(problems).toEqual([]);
  await list.first().click();
  await expect(card.locator('textarea')).toHaveValue('請確認份數');
  await page.keyboard.press('Escape');
  const memo = bytes => page.evaluate(async data => { const d = await window.pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise; return (await (await d.getPage(1)).getAnnotations()).filter(a => a.subtype === 'Text').map(a => a.contentsObj.str); }, [...bytes]);
  const bytes = await save(page);
  expect(await memo(bytes)).toEqual(['請確認份數']);
  // Opened again, it can be read, and turning the page does not lose it.
  await openApp(page); await dropFiles(page, [{ name: 'b.pdf', bytes }]);
  await page.locator('.page').first().click(); await page.locator('#rot').click(); await page.locator('#clearSel').click();
  expect(await memo((await exportFile(page)).bytes)).toEqual(['請確認份數']);
  await page.locator('#modes [data-view="view"]').click();
  await page.getByRole('button', { name: '便利貼：請確認份數' }).click();
  await expect(card.locator('p')).toHaveText('請確認份數');
});

test('notes follow their page when it is turned, copied and deleted, also in the thumbnails', async ({ page }) => {
  await start(page, { pages: 2, sizes: [[400, 600], [400, 600]] });
  await tool(page, 'hl'); await dragOn(page, [.6, .2], [.8, .3]);
  await done(page);
  await page.locator('#modes [data-view="edit"]').click();
  const thumb = (n, x, y) => page.locator('.page canvas').nth(n).evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y]);
  await expect.poll(async () => yellow(await thumb(0, .7, .25))).toBe(true);
  await page.locator('.page').first().click();
  await page.locator('#rot').click();
  // Clockwise: (x, y) → (1 − y, x).
  await expect.poll(async () => yellow(await thumb(0, .75, .7))).toBe(true);
  await page.locator('#dup').click();
  await page.locator('#clearSel').click();
  await expect(page.locator('.page')).toHaveCount(3);
  const pages = await read(page, (await exportFile(page)).bytes, [[.75, .7]]);
  expect(pages.map(p => p.annots.length)).toEqual([1, 0, 1]);
  close(pages[0].annots[0].box, [.7, .6, .8, .8]);
  expect(yellow(pages[2].colors[0])).toBe(true);
  await page.locator('.page').first().click();
  await page.locator('#del').click();
  expect((await read(page, (await exportFile(page)).bytes)).map(p => p.annots.length)).toEqual([0, 1]);
});

test('on one copy of a page, a note does not appear on the other', async ({ page }) => {
  await openApp(page); await addPdf(page, { pages: 1 });
  await page.locator('.page').first().click(); await page.locator('#dup').click(); await page.locator('#clearSel').click();
  await openNotes(page);
  await typeText(page, '只在第一頁');
  await tool(page, 'box'); await dragOn(page, [.3, .4], [.5, .5]);
  const pages = await read(page, await save(page));
  expect(pages.map(p => p.annots.length)).toEqual([1, 0]);
  expect(pages.map(p => p.text.includes('只在第一頁'))).toEqual([true, false]);
});

test('notes are part of two pages to a sheet, compressed PDFs, pictures and text', async ({ page }) => {
  await start(page, { pages: 2, sizes: [[400, 600], [400, 600]] });
  await tool(page, 'hl'); await dragOn(page, [.4, .4], [.6, .6]);
  await typeText(page, '文字標註', .3, .75);
  await done(page);
  await page.locator('#modes [data-view="edit"]').click();
  await choose(page, 'layout', '2');
  const [two] = await read(page, (await exportFile(page)).bytes);
  expect(two.annots).toHaveLength(1);
  // The first page fills the left half of the sheet.
  expect(two.annots[0].box[2]).toBeLessThan(.5);
  await choose(page, 'layout', '1'); await choose(page, 'size', 'min');
  const small = await read(page, (await exportFile(page)).bytes, [[.5, .5]]);
  expect(yellow(small[0].colors[0])).toBe(true);
  await choose(page, 'fmt', 'text');
  expect((await exportFile(page)).bytes.toString()).toContain('文字標註');
  await choose(page, 'fmt', 'image'); await closePanel(page);
  await page.locator('.page').nth(1).click(); await page.locator('#del').click();
  const png = await exportFile(page);
  expect(yellow(await page.evaluate(async b => {
    const i = await createImageBitmap(new Blob([new Uint8Array(b)])), c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(c.width / 2, c.height / 2, 1, 1).data];
  }, [...png.bytes]))).toBe(true);
});

test('notes on photos, and marks of an earlier download, survive turning the page', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'a.png', type: 'image/png', bytes: makeSolidPng(300, 200, [255, 255, 255]) }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('.vw-text')).toBeAttached();
  await expect(page.locator('#vwNote')).toBeHidden();
  await page.locator('#vwNotes').click();
  await tool(page, 'hl'); await dragOn(page, [.6, .2], [.8, .4]);
  const bytes = await save(page);
  const [p] = await read(page, bytes);
  close(p.annots[0].box, [.6, .2, .8, .4]);
  // Open the result, turn it, and save again: the mark is now part of the page.
  await openApp(page);
  await dropFiles(page, [{ name: 'b.pdf', bytes }]);
  await page.locator('.page').first().click(); await page.locator('#rot').click();
  const [q] = await read(page, (await exportFile(page)).bytes, [[.7, .7], [.3, .3]]);
  expect(yellow(q.colors[0])).toBe(true);
  expect(yellow(q.colors[1])).toBe(false);
});

test('printing includes the notes', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await start(page, { pages: 1 });
  await tool(page, 'hl'); await dragOn(page, [.4, .4], [.6, .6]);
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  const color = await page.locator('#printBox img').evaluate(i => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(c.width / 2, c.height / 2, 1, 1).data]; });
  expect(yellow(color)).toBe(true);
});

test('the bar and its settings are accessible and stay on screen', async ({ page }) => {
  await start(page, { pages: 1 });
  await typeText(page, '說明');
  await page.keyboard.press('Escape');
  await expect(page.locator('.note-opts [data-k="del"]')).toBeVisible();
  const view = page.viewportSize(), b = await page.locator('.note-bar [data-act="done"]').boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(view.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
  const problems = async () => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`);
  expect(await problems()).toEqual([]);
  if (wide(page)) await expect(page.locator('.note-float .note-opts')).toBeVisible();
  await tool(page, 'sign');
  expect(await problems()).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('coming back to 檢視, cropped or photo pages keep their own proportions', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'a.png', type: 'image/png', bytes: makeSolidPng(300, 200, [200, 220, 255]) }]);
  const ratio = async () => { const b = await sheet(page, 1).boundingBox(); return Math.round(b.width / b.height * 10) / 10; };
  await page.locator('#modes [data-view="view"]').click();
  await expect.poll(ratio).toBe(1.5);
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('#modes [data-view="view"]').click();
  await expect.poll(ratio).toBe(1.5);
});
