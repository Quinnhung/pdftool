import { test, expect } from '@playwright/test';
import { addOp, addPdf, choose, closeEditor, closePanel, exportFile, installHelpers, makeSolidPng, openApp, openPanel, pdfInfo } from './helpers.mjs';

// 加工: optional steps added from 新增加工, edited with a live preview, switched on and off.

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.evaluate(installHelpers);
});

const texts = (page, bytes) => page.evaluate(data => window.__t.texts(data), Array.from(bytes));

test('頁碼: chosen style, start number and position, with a live preview', async ({ page }) => {
  await addPdf(page, { pages: 3 });
  await addOp(page, 'pagenum');
  await expect(page.locator('#editorTitle')).toHaveText('新增：頁碼');
  await expect(page.locator('#pvLabel')).toHaveText('第 1 / 3 頁');
  await page.locator('#opForm select[name="fmt"]').selectOption('page');
  await page.locator('#opForm input[name="start"]').fill('7');
  await choose(page, 'pos', 'top-right', page.locator('#opForm'));
  await expect(page.locator('#posLabel')).toHaveText('上方靠右');
  await page.locator('#pvNext').click();
  await expect(page.locator('#pvCanvas')).toHaveAttribute('data-page', '2');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="pagenum"] .op-summary')).toHaveText('上方靠右 · Page 1 · 從 7 開始 · 全部頁面');
  const { bytes } = await exportFile(page);
  expect((await texts(page, bytes)).map(t => t.at(-1))).toEqual(['Page 7', 'Page 8', 'Page 9']);
  const top = await page.evaluate(data => window.__t.markers(data, 2), Array.from(bytes));
  expect(top.pos['Page 8'][0]).toBeGreaterThan(0.8);
  expect(top.pos['Page 8'][1]).toBeLessThan(0.1);
});

test('頁碼: skip the cover page; only the chosen pages get a watermark', async ({ page }) => {
  await addPdf(page, { pages: 4 });
  await addOp(page, 'pagenum');
  await page.locator('#opForm input[name="skipFirst"]').check();
  await expect(page.locator('#pvNote')).toHaveText('第 1 頁設定為不加頁碼。');
  await closeEditor(page);
  await closePanel(page); // phones: back to the pages

  await page.locator('.page').nth(1).click();
  await page.locator('.page').nth(2).click();
  await addOp(page, 'watermark');
  await choose(page, 'scope', 'selected', page.locator('#opForm'));
  await expect(page.locator('#opForm')).toContainText('指定的 2 頁');
  await expect(page.locator('#pvLabel')).toHaveText('第 2 / 4 頁');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="watermark"] .op-summary')).toContainText('選取的 2 頁');

  const { bytes } = await exportFile(page);
  const pageTexts = await texts(page, bytes);
  expect(pageTexts.map(t => t.filter(s => /^\d+$/.test(s)))).toEqual([[], ['2'], ['3'], ['4']]);
  expect((await pdfInfo(bytes)).images).toEqual([0, 1, 1, 0]);
});

test('a switched-off step keeps its settings and is skipped; 移除 takes it away', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await addOp(page, 'watermark');
  await page.locator('#opForm input[name="text"]').fill('DRAFT');
  await closeEditor(page);
  const toggle = page.locator('[data-toggle="watermark"]');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.op-row[data-op="watermark"]')).toContainText('已關閉');
  expect((await pdfInfo((await exportFile(page)).bytes)).images).toEqual([0]);

  await openPanel(page, 'ops');
  await toggle.click();
  await expect(page.locator('.op-row[data-op="watermark"] .op-summary')).toContainText('「DRAFT」');
  expect((await pdfInfo((await exportFile(page)).bytes)).images).toEqual([1]);

  await openPanel(page, 'ops');
  await page.locator('[data-edit="watermark"]').click();
  await page.locator('#opRemove').click();
  await expect(page.locator('.op-row')).toHaveCount(0);
  await expect(page.locator('[data-add="watermark"]')).toBeAttached();
});

test('浮水印 image: 加入 waits for a picture, which then sits in the chosen corner of rotated pages', async ({ page }) => {
  await addPdf(page, { pages: 1, rotate: 90 });
  await addPdf(page, { pages: 1, rotate: 270, name: 'b.pdf' });
  await addOp(page, 'watermark');
  await choose(page, 'type', 'image', page.locator('#opForm'));
  await expect(page.locator('#opDone')).toBeDisabled();
  await expect(page.locator('#opWarn')).toHaveText('還沒選擇浮水印圖片');
  await page.locator('#wmImage').setInputFiles({ name: 'blue.png', mimeType: 'image/png', buffer: makeSolidPng(60, 40, [0, 0, 255]) });
  await expect(page.locator('.file-name')).toHaveText('blue.png');
  await expect(page.locator('#opDone')).toBeEnabled();
  await page.locator('#opForm input[name="opacity"]').fill('100');
  await page.locator('#opForm input[name="imageWidth"]').fill('20');
  await choose(page, 'pos', 'top-left', page.locator('#opForm'));
  await closeEditor(page);
  const { bytes } = await exportFile(page);
  const data = Array.from(bytes);
  // Visible pages are 842 × 595 (turned); the picture is 20% of the width with a 5% margin.
  const spots = { topLeft: [0.135, 0.144], topRight: [0.865, 0.144], bottomLeft: [0.135, 0.856] };
  for (const pageNumber of [1, 2]) {
    const colour = {};
    for (const [name, [fx, fy]] of Object.entries(spots)) colour[name] = await page.evaluate(([d, n, x, y]) => window.__t.pixel(d, n, x, y), [data, pageNumber, fx, fy]);
    expect(colour.topLeft[2], `page ${pageNumber}`).toBeGreaterThan(200);
    expect(colour.topLeft[0], `page ${pageNumber}`).toBeLessThan(60);
    expect(colour.topRight, `page ${pageNumber}`).toEqual([255, 255, 255]);
    expect(colour.bottomLeft, `page ${pageNumber}`).toEqual([255, 255, 255]);
  }
});

test('日期章 and saved styles: save, reload, apply, delete', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await addOp(page, 'watermark');
  await choose(page, 'type', 'date', page.locator('#opForm'));
  await expect(page.locator('#posLabel')).toHaveText('右上'); // a stamp starts in a corner, upright
  await expect(page.locator('#out-rotate')).toHaveText('0°');
  await page.locator('#opForm input[name="stamp"]').fill('收文');
  await page.locator('#opForm input[name="after"]').fill('第三科');
  await page.locator('#opForm details[data-key="presets"] summary').click();
  await page.locator('#presetName').fill('收文章');
  await page.locator('#presetSave').click();
  await expect(page.locator('#statusText')).toContainText('已儲存樣式「收文章」');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="watermark"] .op-summary')).toContainText('收文');
  expect((await pdfInfo((await exportFile(page)).bytes)).images).toEqual([1]);

  await page.reload();
  await addPdf(page, { pages: 1 });
  await addOp(page, 'watermark');
  await page.locator('#opForm details[data-key="presets"] summary').click();
  await expect(page.locator('#presetSel')).toHaveValue('收文章');
  await page.locator('#presetApply').click();
  await expect(page.locator('#opForm input[name="after"]')).toHaveValue('第三科');
  await expect(page.locator('input[name="type"][value="date"]')).toBeChecked();
  await page.locator('#presetDel').click();
  await expect(page.locator('#opForm')).toContainText('還沒有存過樣式');
  await closeEditor(page, '#opCancel');
  await expect(page.locator('.op-row')).toHaveCount(0); // cancelling a new step adds nothing
});

test('頁面尺寸: every page on A4, turned to match the page', async ({ page }) => {
  await addPdf(page, { pages: 2, sizes: [[800, 500], [300, 400]] });
  await addOp(page, 'size');
  await expect(page.locator('input[name="orientation"][value="auto"]')).toBeChecked();
  await closeEditor(page);
  const info = await pdfInfo((await exportFile(page)).bytes);
  expect(info.sizes).toEqual([[842, 595], [595, 842]]);
});

test('裁切: margins in millimetres on the page as shown', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await addOp(page, 'crop');
  await page.locator('#opForm [data-all="20"]').click();
  await expect(page.locator('#opForm input[name="left"]')).toHaveValue('20');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="crop"] .op-summary')).toHaveText('上 20、右 20、下 20、左 20 mm · 全部頁面');
  const info = await pdfInfo((await exportFile(page)).bytes);
  const cut = 40 * 72 / 25.4;
  expect(info.sizes).toEqual([[Math.round(595.28 - cut), Math.round(841.89 - cut)]]);
});

test('清除文件資訊 removes the producer, title and author; it is added without an editor', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  let info = await pdfInfo((await exportFile(page)).bytes);
  expect(info.creator).not.toBe('');
  await openPanel(page, 'ops');
  await page.locator('#addOp').click();
  await page.locator('[data-add="meta"]').click();
  await expect(page.locator('dialog.editor')).toHaveCount(0);
  await expect(page.locator('.op-row[data-op="meta"]')).toBeVisible();
  info = await pdfInfo((await exportFile(page)).bytes);
  expect([info.title, info.author, info.creator]).toEqual(['', '', '']);
});

test('加工 also apply to split and image outputs, but not to text', async ({ page }) => {
  await addPdf(page, { pages: 2, name: 'doc.pdf' });
  await addOp(page, 'pagenum');
  await page.locator('#opForm select[name="fmt"]').selectOption('page');
  await closeEditor(page);
  await choose(page, 'fmt', 'text');
  await expect(page.locator('#opsPanel')).toContainText('不會套用加工');
  const { bytes } = await exportFile(page);
  expect(bytes.toString('utf8')).not.toContain('Page 1');
  await choose(page, 'fmt', 'pdf');
  await expect(page.locator('#opsPanel')).not.toContainText('不會套用加工');
});

test('thumbnails show the 加工 and go back to the original pages when it is switched off', async ({ page }) => {
  await addPdf(page, { pages: 2 });
  const ratio = () => page.evaluate(() => { const c = document.querySelector('.page canvas'); return { r: c.width / c.height, proc: c.dataset.proc || '' }; });
  // Thumbnails are drawn when they come into view, so wait for each drawing.
  await expect.poll(async () => (await ratio()).r).toBeCloseTo(595.28 / 841.89, 1);
  await addOp(page, 'crop');
  for (const [side, mm] of [['left', '50'], ['right', '50'], ['top', '0'], ['bottom', '0']]) await page.locator(`#opForm input[name="${side}"]`).fill(mm);
  await closeEditor(page);
  await expect(page.locator('#thumbState')).toHaveText('縮圖已套用加工');
  await expect.poll(async () => (await ratio()).proc).toBe('1');
  await expect.poll(async () => (await ratio()).r).toBeCloseTo((595.28 - 100 * 72 / 25.4) / 841.89, 1);
  await page.locator('[data-toggle="crop"]').click();
  await expect(page.locator('#thumbState')).toBeHidden();
  await expect.poll(async () => (await ratio()).proc).toBe('');
  await expect.poll(async () => (await ratio()).r).toBeCloseTo(595.28 / 841.89, 1);
});

// Drag `from` (a locator, held at fractions `grab` of its box) to fractions (fx, fy) of `to`.
async function dragTo(page, from, to, fx, fy, grab = [0.5, 0.5]) {
  await to.scrollIntoViewIfNeeded(); // on phones the settings scroll the preview away
  const a = await from.boundingBox(), b = await to.boundingBox();
  await page.mouse.move(a.x + a.width * grab[0], a.y + a.height * grab[1]);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy, { steps: 8 });
  await page.mouse.up();
}

test('浮水印: drag it on the preview, for every page or just one', async ({ page }) => {
  await addPdf(page, { pages: 2 });
  await addOp(page, 'watermark');
  await choose(page, 'type', 'image', page.locator('#opForm'));
  await page.locator('#wmImage').setInputFiles({ name: 'blue.png', mimeType: 'image/png', buffer: makeSolidPng(60, 40, [0, 0, 255]) });
  await page.locator('#opForm input[name="opacity"]').fill('100');
  await page.locator('#opForm input[name="imageWidth"]').fill('20');
  await expect(page.locator('#wmBox')).toBeVisible();
  await dragTo(page, page.locator('#wmBox'), page.locator('#pvOverlay'), 0.25, 0.25);
  await expect(page.locator('#posLabel')).toHaveText('自訂位置');
  // Page 2 only: a click on the preview puts the watermark there.
  await page.locator('#pvNext').click();
  await expect(page.locator('#pvCanvas')).toHaveAttribute('data-page', '2');
  await page.locator('#wmOnlyThis').check();
  await page.locator('#pvOverlay').scrollIntoViewIfNeeded();
  const overlay = await page.locator('#pvOverlay').boundingBox();
  await page.mouse.click(overlay.x + overlay.width * 0.75, overlay.y + overlay.height * 0.75);
  await expect(page.locator('#opForm')).toContainText('已個別調整 1 頁');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="watermark"] .op-summary')).toContainText('自訂位置（另有 1 頁個別位置）');
  const data = Array.from((await exportFile(page)).bytes);
  const at = (n, x, y) => page.evaluate(([d, n, x, y]) => window.__t.pixel(d, n, x, y), [data, n, x, y]);
  const blue = c => c[2] > 200 && c[0] < 60;
  expect(blue(await at(1, 0.25, 0.25))).toBe(true);
  expect(blue(await at(1, 0.5, 0.5))).toBe(false);
  expect(blue(await at(2, 0.75, 0.75))).toBe(true);
  expect(blue(await at(2, 0.25, 0.25))).toBe(false);
});

test('裁切: drag the box on the preview and lock a ratio', async ({ page }) => {
  await addPdf(page, { pages: 1 });
  await addOp(page, 'crop');
  await page.locator('#opForm [data-all="0"]').click();
  await expect(page.locator('#cropBox')).toBeVisible();
  // Pull the bottom-right corner (held at its outer corner) to the middle of the page.
  await dragTo(page, page.locator('#cropBox .h-se'), page.locator('#pvOverlay'), 0.5, 0.5, [0.8, 0.8]);
  const right = Number(await page.locator('#opForm input[name="right"]').inputValue());
  const bottom = Number(await page.locator('#opForm input[name="bottom"]').inputValue());
  // The pointer holds the handle a few pixels inside its corner, so allow a little slack.
  expect(Math.abs(right - 105)).toBeLessThan(5);
  expect(Math.abs(bottom - 148.5)).toBeLessThan(5);
  await choose(page, 'ratio', 'square', page.locator('#opForm'));
  const box = await page.locator('#cropBox').boundingBox();
  expect(Math.abs(box.width - box.height)).toBeLessThan(2);
  await expect(page.locator('#cropBox .h-e')).toBeHidden(); // with a ratio only the corners resize
  await page.locator('#cropResult').check();
  await expect(page.locator('#cropBox')).toHaveCount(0);
  await closeEditor(page);
  const side = Math.min(595.28 - right * 72 / 25.4, 841.89 - bottom * 72 / 25.4); // the square fits in the box
  const [[w, h]] = (await pdfInfo((await exportFile(page)).bytes)).sizes;
  expect(Math.abs(w - h)).toBeLessThanOrEqual(1);
  expect(Math.abs(w - side)).toBeLessThan(2);
});

test('頁碼: start from 0 behind a cover page; Chinese styles are drawn on the page', async ({ page }) => {
  await addPdf(page, { pages: 3 });
  await addOp(page, 'pagenum');
  await page.locator('#opForm input[name="start"]').fill('0');
  await page.locator('#opForm input[name="skipFirst"]').check();
  await closeEditor(page);
  let bytes = (await exportFile(page)).bytes;
  expect((await texts(page, bytes)).map(t => t.filter(s => /^\d+$/.test(s)))).toEqual([[], ['1'], ['2']]);

  await openPanel(page, 'ops');
  await page.locator('[data-edit="pagenum"]').click();
  await page.locator('#opForm select[name="fmt"]').selectOption('zhOf');
  await closeEditor(page);
  await expect(page.locator('.op-row[data-op="pagenum"] .op-summary')).toContainText('第 1 頁，共 12 頁');
  bytes = (await exportFile(page)).bytes;
  expect((await pdfInfo(bytes)).images).toEqual([0, 1, 1]);
  expect((await texts(page, bytes)).flat().join('')).not.toContain('第');
});
