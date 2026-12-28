import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { addPdf, choose, dropFiles, exportFile, makePdfBytes, openApp, pdfInfo } from './helpers.mjs';

// The app shell, the home screen and 整理頁面 (one document, four steps).

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

test('home screen boots with the drop zone, the four steps and six shortcuts', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await expect(page.locator('#drop')).toBeVisible();
  await expect(page.locator('.steps li')).toHaveText([/放進來/, /整理頁面/, /加工/, /輸出/]);
  await expect(page.locator('.task')).toHaveCount(6);
  await expect(page.locator('#dropOverlay')).toBeHidden();
  await expect(page.locator('a[href*="test-plan"]')).toHaveCount(0); // the checklist page is reached by its URL only
  expect(errors).toEqual([]);
});

for (const [task, check] of [
  ['compress', async page => { await expect(page.locator('input[name="fmt"][value="pdf"]')).toBeChecked(); await expect(page.locator('input[name="size"][value="mid"]')).toBeChecked(); }],
  ['images', async page => { await expect(page.locator('input[name="fmt"][value="image"]')).toBeChecked(); await expect(page.locator('#export')).toContainText('2 張圖片'); }],
  ['text', async page => { await expect(page.locator('input[name="fmt"][value="text"]')).toBeChecked(); await expect(page.locator('#opsPanel')).toContainText('不會套用加工'); }],
  ['stamp', async page => { await expect(page.locator('#opMenu')).toBeVisible(); await expect(page.locator('[data-add="pagenum"]')).toBeVisible(); }]
]) {
  test(`the 「${task}」 shortcut opens the file picker and sets up the output`, async ({ page }) => {
    await openApp(page);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator(`[data-task="${task}"]`).click()]);
    expect(chooser.isMultiple()).toBe(true);
    await chooser.setFiles({ name: 'e2e.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await makePdfBytes({ pages: 2 })) });
    await expect(page.locator('.page')).toHaveCount(2);
    await check(page);
  });
}

test('page lifecycle: select → rotate → mirror → undo / redo → export two pages per sheet', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await addPdf(page, { pages: 2 });
  await expect(page.locator('#summary')).toHaveText('1 個檔案 · 2 頁 · 2 頁會輸出');
  const first = page.locator('.page').first();
  await first.click();
  await expect(page.locator('#selbar')).toBeVisible();
  await expect(page.locator('#count')).toHaveText('1');
  await page.locator('#rot').click();
  await expect(first).toContainText('90°');
  await page.locator('#mirror').click();
  await page.locator('#mirrorH').click();
  await expect(first).toContainText('水平鏡像');
  await page.locator('#undo').click();
  await expect(first).not.toContainText('水平鏡像');
  await expect(first).toContainText('90°');
  await page.locator('#redo').click();
  await expect(first).toContainText('水平鏡像');

  await choose(page, 'layout', '2');
  const { name, bytes } = await exportFile(page);
  expect(name).toBe('e2e.pdf');
  await expect(page.locator('#statusText')).toContainText('PDF 已下載');
  const info = await pdfInfo(bytes);
  expect(info.pages).toBe(1); // two pages on one A4 sheet
  expect([...info.sizes[0]].sort((a, b) => a - b)).toEqual([595, 842]);
  expect(errors).toEqual([]);
});

test('the download ignores a second click while it is still running', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 2 });
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.evaluate(() => { const b = document.querySelector('#export'); b.click(); b.click(); });
  await expect(page.locator('#statusText')).toContainText('PDF 已下載');
  await page.waitForTimeout(1000);
  expect(downloads).toEqual(['e2e.pdf']);
  await expect(page.locator('#export')).toBeEnabled();
});

test('selection: click, Shift-click, Ctrl+A, Esc and 全選', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 5 });
  await page.locator('.page').nth(1).click();
  await page.locator('.page').nth(3).click({ modifiers: ['Shift'] });
  await expect(page.locator('.page.selected')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.locator('.page.selected')).toHaveCount(0);
  await expect(page.locator('#selbar')).toBeHidden();
  await page.keyboard.press('Control+a');
  await expect(page.locator('#count')).toHaveText('5');
  await expect(page.locator('#all')).toHaveText('取消全選');
  await page.locator('#all').click();
  await expect(page.locator('.page.selected')).toHaveCount(0);
});

test('delete with the button or the Delete key; undo restores, even from the home screen', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await page.locator('.page').nth(1).click();
  await page.locator('#del').click();
  await expect(page.locator('.page')).toHaveCount(2);
  await expect(page.locator('#statusText')).toContainText('已刪除 1 頁');
  await page.locator('#undo').click();
  await expect(page.locator('.page')).toHaveCount(3);
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(2);
  await page.keyboard.press('Control+a');
  await page.locator('#del').click();
  await expect(page.locator('#drop')).toBeVisible(); // nothing left: back to the home screen
  await page.keyboard.press('Control+z');
  await expect(page.locator('.page')).toHaveCount(2);
});

test('重新開始 clears the workspace and can be undone', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 2 });
  await page.locator('#clear').click();
  await expect(page.locator('#drop')).toBeVisible();
  await expect(page.locator('#statusText')).toContainText('已清空');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.page')).toHaveCount(2);
});

test('excluded pages stay visible but are not exported', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await page.locator('.page').nth(1).click();
  await page.locator('#exc').click();
  await expect(page.locator('.page').nth(1)).toHaveClass(/excluded/);
  await expect(page.locator('#summary')).toContainText('2 頁會輸出');
  await expect(page.locator('#exc')).toContainText('恢復');
  const { bytes } = await exportFile(page);
  expect((await pdfInfo(bytes)).pages).toBe(2);
  await page.keyboard.press('Control+a');
  await page.locator('#exc').click(); // every page excluded: nothing to download
  await expect(page.locator('#export')).toBeDisabled();
});

test('files can be reordered and removed; duplicates and move-to-front work on pages', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 1, name: 'a.pdf' });
  await addPdf(page, { pages: 2, name: 'b.pdf' });
  await expect(page.locator('.doc-name')).toHaveText(['a.pdf', 'b.pdf']);
  await page.locator('.doc').nth(1).locator('.file-up').click();
  await expect(page.locator('.doc-name')).toHaveText(['b.pdf', 'a.pdf']);
  await page.locator('.page').nth(1).click();
  await page.locator('#dup').click();
  await expect(page.locator('.doc').first().locator('.page')).toHaveCount(3);
  await page.locator('#front').click();
  await expect(page.locator('.doc').first().locator('.page').first()).toHaveClass(/selected/);
  await page.locator('.doc').nth(1).locator('.file-remove').click();
  await expect(page.locator('.doc-name')).toHaveText(['b.pdf']);
  await expect(page.locator('#statusText')).toContainText('已移除「a.pdf」');
  const { name } = await exportFile(page);
  expect(name).toBe('b.pdf');
});

test('a broken file is skipped and the others still load; the error stays until closed and can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.install();
  await openApp(page);
  await dropFiles(page, [
    { name: 'broken.pdf', bytes: Buffer.from('this is not a pdf') },
    { name: 'good.pdf', bytes: await makePdfBytes({ pages: 2 }) },
    { name: 'notes.txt', type: 'text/plain', bytes: Buffer.from('hello') }
  ]);
  await expect(page.locator('.page')).toHaveCount(2);
  await expect(page.locator('#statusText')).toContainText('已加入 1 個檔案');
  await expect(page.locator('#statusText')).toContainText('無法讀取：broken.pdf');
  await expect(page.locator('#statusText')).toContainText('略過 1 個不支援的檔案');
  const status = page.locator('#status');
  await expect(status).toHaveClass(/toast-error/);
  await expect(status).toHaveAttribute('aria-live', 'assertive');
  // A bar below the header: the page moves down instead of being covered.
  await expect(page.locator('#alertSlot > #status')).toBeVisible();
  await page.locator('#clear').click({ trial: true });
  await page.clock.fastForward(30_000);
  await expect(status).toHaveClass(/show/);
  await status.getByRole('button', { name: '複製' }).click();
  await expect(status.getByRole('button', { name: '已複製' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('無法讀取：broken.pdf');
  expect(copied).toMatch(/Qu's PDF 工作台 V\d+\.\d+\.\d+；Mozilla/);
  await status.getByRole('button', { name: '關閉訊息' }).click();
  await expect(status).not.toHaveClass(/show/);
  await expect(page.locator('#alertSlot')).toBeEmpty();
  // Ordinary messages still go away by themselves.
  await page.locator('#rot').evaluate(b => b.click());
  await expect(page.locator('#statusText')).toHaveText('請先點選頁面');
  await expect(status).not.toHaveClass(/toast-error/);
  await page.clock.fastForward(10_000);
  await expect(status).not.toHaveClass(/show/);
});

test('only PDF, JPG and PNG are accepted', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'notes.txt', type: 'text/plain', bytes: Buffer.from('hello') }]);
  await expect(page.locator('#statusText')).toContainText('只支援 PDF、JPG、PNG 檔案');
  await expect(page.locator('#drop')).toBeVisible();
});

test('a chosen file arrives, also when the browser frees memory while the window to choose one is open', async ({ page }, testInfo) => {
  await openApp(page);
  const file = testInfo.outputPath('plan.pdf');
  fs.writeFileSync(file, Buffer.from(await makePdfBytes({ pages: 2 })));
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Page.enable');
  await devtools.send('Page.setInterceptFileChooserDialog', { enabled: true });
  const opened = new Promise(resolve => devtools.on('Page.fileChooserOpened', resolve));
  await page.locator('#drop').click();
  const { backendNodeId } = await opened;
  await devtools.send('HeapProfiler.enable');
  for (let i = 0; i < 3; i++) await devtools.send('HeapProfiler.collectGarbage');
  await devtools.send('DOM.setFileInputFiles', { files: [file], backendNodeId });
  await expect(page.locator('.page')).toHaveCount(2);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test('theme choice is kept after a reload', async ({ page }) => {
  await openApp(page, { engine: false });
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.locator('#theme').click();
  await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', String(!dark));
  await page.reload();
  await page.locator('#drop').waitFor();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(!dark);
});

test('說明 shows the main points, the version and the way to the guide', async ({ page }) => {
  await openApp(page, { engine: false });
  await page.locator('#help').click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toContainText('怎麼使用');
  await expect(dialog).toContainText('比較兩份 PDF');
  await expect(dialog).toContainText(/V\d+\.\d+\.\d+/);
  // Short enough to need no scrolling, also on a phone.
  expect(await dialog.evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(0);
  // A page of its own: the document being worked on stays open.
  const [guide] = await Promise.all([page.waitForEvent('popup'), dialog.getByRole('link', { name: '詳細說明' }).click()]);
  await expect(guide).toHaveURL(/\/guide\/$/);
  await expect(guide.locator('h1')).toHaveText('詳細說明');
  await dialog.getByRole('button', { name: '知道了' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('no horizontal scrolling and the download button stays on screen at every target size', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 4 });
  for (const size of [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    await page.locator('.page').first().click();
    const layout = await page.evaluate(() => {
      const bar = document.querySelector('#export').getBoundingClientRect(), sel = document.querySelector('#selbar').getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth - window.innerWidth, barVisible: bar.bottom <= window.innerHeight + 1 && bar.top >= 0, selRight: sel.right - window.innerWidth };
    });
    expect(layout.overflow, JSON.stringify(size)).toBeLessThanOrEqual(0);
    expect(layout.barVisible, JSON.stringify(size)).toBe(true);
    expect(layout.selRight, JSON.stringify(size)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
  }
});

// The stored copy and new versions need a built site: see offline.spec.mjs.
test('the page can be installed as an app; the development server stores nothing', async ({ page }) => {
  await openApp(page, { engine: false });
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
  await page.locator('#help').click();
  await expect(page.locator('dialog[open] .about')).toContainText(/V\d+\.\d+\.\d+/);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});
