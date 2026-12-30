import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addPdf, choose, dropFiles, exportFile, makeLinkedPdf, makeSolidPng, openApp, openPanel, zipFiles } from './helpers.mjs';

// 遮蔽 on the screen: drawing the boxes and what comes out. What may be left inside the files is
// checked in tests/redact.test.mjs.
const wide = page => page.viewportSize().width >= 1024;
const sheet = (page, n) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const boxes = (page, n = 1) => sheet(page, n).locator('.note-redact');
const tool = (page, name) => page.locator(`.note-tools [data-tool="${name}"]`).click();
const TIP = '下載後，這一頁會變成影像，文字不能搜尋和複製。原檔不會改變。';
async function openNotes(page) {
  await page.locator('#modes [data-view="view"]').click();
  await expect(sheet(page, 1).locator('.vw-text')).toBeAttached();
  await page.locator('#vwNotes').click();
  await expect(page.locator('.note-bar')).toBeVisible();
  if (wide(page)) await page.locator('#vwWhole').click();
}
async function start(page, options = {}) { await openApp(page); await addPdf(page, { sizes: [[400, 600], [400, 600]], ...options }); await openNotes(page); }
async function at(page, n, x, y) { const b = await sheet(page, n).boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; }
async function dragOn(page, a, b, n = 1) {
  const from = await at(page, n, ...a), to = await at(page, n, ...b);
  await page.mouse.move(...from); await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); await page.mouse.move(...to); await page.mouse.up();
}
const redact = async (page, a, b, n) => { await tool(page, 'redact'); await dragOn(page, a, b, n); };
const toEdit = async page => { if (await page.locator('.note-bar').count()) await page.locator('.note-bar [data-act="done"]').click(); await page.locator('#modes [data-view="edit"]').click(); };
// Text, marks and the colour of spots (fractions of the page) of a PDF; `red`: pixels in the colour of the outline.
const read = (page, bytes, spots = []) => page.evaluate(async ([data, spots]) => {
  const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) }), doc = await task.promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 2 }), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: g, viewport: vp }).promise;
    const all = g.getImageData(0, 0, c.width, c.height).data;
    let red = 0;
    for (let k = 0; k < all.length; k += 4) if (all[k] > 180 && all[k + 1] < 90 && all[k + 2] < 90) red++;
    out.push({ red, text: (await p.getTextContent()).items.map(t => t.str).join(' '), marks: (await p.getAnnotations()).length, outline: await doc.getOutline(), colors: spots.map(([x, y]) => [...g.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data].slice(0, 3)) });
  }
  await task.destroy();
  return out;
}, [Array.from(bytes), spots]);
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

test('a box is drawn, moved, resized, deleted and undone; the tip is shown once', async ({ page }) => {
  await start(page);
  // Apart from 方框, with a line on both sides.
  expect(await page.locator('.note-tools > *').evaluateAll(list => { const at = list.findIndex(b => b.dataset.tool === 'redact'); return [list[at - 1].className, list[at + 1].className, Math.abs(at - list.findIndex(b => b.dataset.tool === 'box')) > 1]; })).toEqual(['vw-sep', 'vw-sep', true]);
  await tool(page, 'redact');
  await expect(page.locator('#statusText')).toHaveText(TIP);
  await dragOn(page, [.2, .2], [.6, .3]);
  await expect(boxes(page)).toHaveCount(1);
  await expect(boxes(page).locator('rect')).toHaveAttribute('fill', '#000');
  await expect(boxes(page).locator('rect')).toHaveAttribute('stroke', '#DC2626');
  const place = async () => { const p = await sheet(page, 1).boundingBox(), b = await boxes(page).boundingBox(); return [(b.x - p.x) / p.width, (b.y - p.y) / p.height, b.width / p.width, b.height / p.height]; };
  const near = async want => { const got = await place(); got.forEach((v, i) => expect(Math.abs(v - want[i]), `${got} ~ ${want}`).toBeLessThan(.025)); };
  await near([.2, .2, .4, .1]);
  // It is chosen, and can be changed with the tool still on.
  await expect(page.locator('.note-grab')).toHaveCount(4);
  await dragOn(page, [.4, .25], [.5, .35]);
  await near([.3, .3, .4, .1]);
  await dragOn(page, [.7, .4], [.8, .5]);
  await near([.3, .3, .5, .2]);
  await expect(boxes(page)).toHaveCount(1);
  await page.keyboard.press('Control+z'); await near([.3, .3, .4, .1]);
  await page.keyboard.press('Control+Shift+z'); await near([.3, .3, .5, .2]);
  await page.mouse.click(...await at(page, 1, .5, .4));
  await page.keyboard.press('Delete');
  await expect(boxes(page)).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(boxes(page)).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('qpdf-redact-tip'))).toBe('1');
  await expect(page.locator('#status')).not.toHaveClass(/show/, { timeout: 12_000 });
  await tool(page, 'cur'); await tool(page, 'redact');
  await expect(page.locator('#status')).not.toHaveClass(/show/);
});

test('the download has a picture of that page, black where the box was, and says what to do next', async ({ page }) => {
  await start(page);
  await redact(page, [.2, .2], [.6, .3]);
  if (!wide(page)) await page.locator('.note-bar [data-act="done"]').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#vwSave').click()]);
  await expect(page.locator('#statusText')).toContainText('已遮蔽 1 頁。傳出去之前，請打開下載的檔案逐頁看過');
  const [p, q] = await read(page, Buffer.concat(await (await download.createReadStream()).toArray()), [[.4, .25], [.21, .21], [.59, .29], [.7, .25]]);
  expect([p.text, p.marks, p.red]).toEqual(['', 0, 0]);
  expect(p.colors).toEqual([BLACK, BLACK, BLACK, WHITE]);
  expect(q.text).toContain('page 2');
});

test('the box follows its page when it is turned; thumbnails show it', async ({ page }) => {
  await start(page);
  await redact(page, [.6, .2], [.8, .3]);
  await toEdit(page);
  const thumb = (x, y) => page.locator('.page canvas').first().evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y]);
  await expect.poll(() => thumb(.7, .25)).toEqual(BLACK);
  await page.locator('.page').first().click();
  await page.locator('#rot').click();
  await expect.poll(() => thumb(.75, .7)).toEqual(BLACK);
  const [p] = await read(page, (await exportFile(page)).bytes, [[.75, .7], [.75, .5]]);
  expect(p.colors).toEqual([BLACK, WHITE]); expect(p.text).toBe('');
});

test('before the download: what will change, and a copy of the page without a box', async ({ page }) => {
  await openApp(page); await addPdf(page, { pages: 1, sizes: [[400, 600]] });
  await page.locator('.page').first().click(); await page.locator('#dup').click(); await page.locator('#clearSel').click();
  await openNotes(page);
  await redact(page, [.2, .2], [.6, .3]);
  await toEdit(page); await openPanel(page, 'out');
  await expect(page.locator('#outNotes')).toContainText('有 1 頁遮蔽，會變成影像，文字不能搜尋和複製。目錄和文件資訊也會拿掉。');
  await expect(page.locator('#outNotes')).toContainText('第 2 頁和遮蔽過的頁面是同一頁，但是沒有遮蔽');
  if (await page.locator('#sheet').isVisible()) await page.locator('#sheet .sheet-done').click();
  await page.locator('#export').click();
  const ask = page.getByRole('dialog', { name: '有相同的頁面沒有遮蔽' });
  await expect(ask).toContainText('第 2 頁');
  await ask.getByRole('button', { name: '先不下載' }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.locator('#export')).toBeEnabled();
  await page.locator('#export').click();
  const [download] = await Promise.all([page.waitForEvent('download'), ask.getByRole('button', { name: '照樣下載' }).click()]);
  const pages = await read(page, Buffer.concat(await (await download.createReadStream()).toArray()));
  expect(pages.map(p => p.text.includes('page 1'))).toEqual([false, true]);
});

test('outline and links: none for the page with a box, no outline at all', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'linked.pdf', bytes: await makeLinkedPdf({ pages: 3 }) }]);
  await expect(page.locator('.page')).toHaveCount(3);
  expect((await read(page, (await exportFile(page)).bytes))[0].outline).not.toBeNull();
  await openNotes(page);
  await redact(page, [.3, .4], [.5, .5]);
  await toEdit(page);
  const [p, q] = await read(page, (await exportFile(page)).bytes);
  expect([p.outline, p.marks, p.text]).toEqual([null, 0, '']);
  expect(q.text).toContain('Target 2');
});

test('split, pictures and text have the same black page', async ({ page }) => {
  await start(page);
  await redact(page, [.2, .2], [.6, .3]);
  await toEdit(page);
  await choose(page, 'fmt', 'split');
  const parts = Object.values(await zipFiles((await exportFile(page)).bytes));
  expect((await read(page, parts[0], [[.4, .25]]))[0]).toMatchObject({ text: '', colors: [BLACK] });
  await choose(page, 'fmt', 'image'); await choose(page, 'imgFmt', 'png');
  const images = Object.values(await zipFiles((await exportFile(page)).bytes));
  expect(await page.evaluate(async data => { const b = await createImageBitmap(new Blob([new Uint8Array(data)])), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = b.width; c.height = b.height; g.drawImage(b, 0, 0); return [...g.getImageData(c.width * .4, c.height * .25, 1, 1).data].slice(0, 3); }, Array.from(images[0]))).toEqual(BLACK);
  await choose(page, 'fmt', 'text');
  const text = (await exportFile(page)).bytes.toString();
  expect(text).not.toContain('page 1'); expect(text).toContain('page 2');
});

test('a photo: the box is in the picture', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'a.png', type: 'image/png', bytes: makeSolidPng(300, 200, [40, 200, 80]) }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await openNotes(page);
  await redact(page, [.3, .3], [.6, .6]);
  await toEdit(page);
  const [p] = await read(page, (await exportFile(page)).bytes, [[.45, .45], [.8, .8]]);
  expect(p.colors[0]).toEqual(BLACK); expect(p.colors[1][1]).toBeGreaterThan(150); expect(p.marks).toBe(0);
});

test('printing: the paper is black there too', async ({ page }) => {
  await page.addInitScript(() => { window.prints = 0; window.print = () => { window.prints++; }; });
  await start(page, { pages: 1 });
  await redact(page, [.4, .4], [.6, .6]);
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.prints)).toBe(1);
  const seen = await page.locator('#printBox img').first().evaluate(i => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let red = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 180 && d[k + 1] < 90 && d[k + 2] < 90) red++; return [[...g.getImageData(c.width / 2, c.height / 2, 1, 1).data].slice(0, 3), red]; });
  expect(seen).toEqual([BLACK, 0]);
});

test('two fingers zoom the page while the tool is on, and draw nothing', async ({ page }) => {
  await start(page);
  await tool(page, 'redact');
  const before = (await sheet(page, 1).boundingBox()).width, [x, y] = await at(page, 1, .5, .3);
  await page.evaluate(([x, y]) => {
    const on = document.elementFromPoint(x, y), send = (type, id, dx) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, isPrimary: id === 11, clientX: x + dx, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
    send('pointerdown', 11, -30); send('pointerdown', 12, 30);
    for (let d = 40; d <= 90; d += 10) { send('pointermove', 11, -d); send('pointermove', 12, d); }
    send('pointerup', 11, -90); send('pointerup', 12, 90);
  }, [x, y]);
  await expect.poll(async () => (await sheet(page, 1).boundingBox()).width).toBeGreaterThan(before * 1.3);
  await expect(boxes(page)).toHaveCount(0);
});

test('with the keyboard: a box in the middle that can be moved; the bar is accessible', async ({ page }) => {
  await start(page, { pages: 1 });
  await page.locator('.note-tools [data-tool="redact"]').focus();
  await page.keyboard.press('Enter');
  await expect(boxes(page)).toHaveCount(1);
  await expect(boxes(page)).toHaveAttribute('aria-label', /^遮蔽/);
  const view = page.viewportSize();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
});
