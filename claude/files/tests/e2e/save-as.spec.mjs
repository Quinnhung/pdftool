import { test, expect } from '@playwright/test';
import { addPdf, dropFiles, makePdfBytes, openApp, pdfInfo } from './helpers.mjs';

// The 另存新檔 window of the operating system is replaced; the files are real ones, in the
// browser's private folder.
async function withPicker(page, behaviour = 'ok') {
  await page.addInitScript(behaviour => {
    window.asked = [];
    window.behaviour = behaviour;
    window.showSaveFilePicker = async options => {
      window.asked.push({ name: options.suggestedName, id: options.id, startIn: options.startIn?.name ?? null, accept: Object.values(options.types[0].accept)[0] });
      const how = window.behaviour;
      if (how === 'cancel') throw new DOMException('The user aborted a request.', 'AbortError');
      if (how === 'blocked') throw new DOMException('Not allowed', 'NotAllowedError');
      if (how === 'late') { window.behaviour = 'ok'; throw new DOMException('Must be handling a user gesture to show a file picker.', 'SecurityError'); }
      const folder = await navigator.storage.getDirectory(), handle = await folder.getFileHandle('picked.pdf', { create: true });
      if (how === 'locked') return { name: 'picked.pdf', createWritable: async () => { throw new DOMException('locked', 'NoModificationAllowedError'); } };
      return handle;
    };
  }, behaviour);
  await openApp(page, { picker: true });
}
const saved = async page => Buffer.from(await page.evaluate(async () => {
  const folder = await navigator.storage.getDirectory();
  return [...new Uint8Array(await (await (await folder.getFileHandle('picked.pdf')).getFile()).arrayBuffer())];
}));

test('one file and merged files both ask where to save', async ({ page }) => {
  await withPicker(page);
  await addPdf(page, { name: '規章.pdf', pages: 2 });
  await page.locator('#export').click();
  await expect(page.locator('#status')).toContainText('PDF 已儲存：picked.pdf');
  expect(await page.evaluate(() => window.asked)).toEqual([{ name: '規章_修改.pdf', id: 'qpdf-output', startIn: null, accept: ['.pdf'] }]);
  expect((await pdfInfo(await saved(page))).pages).toBe(2);
  await dropFiles(page, [{ name: 'more.pdf', bytes: await makePdfBytes({ pages: 3 }) }]);
  await expect(page.locator('.page')).toHaveCount(5);
  await page.locator('#export').click();
  await expect.poll(() => page.evaluate(() => window.asked[1]?.name)).toBe('merged.pdf');
  await expect.poll(async () => (await pdfInfo(await saved(page)).catch(() => ({}))).pages).toBe(5);
});

test('cancelling saves nothing and the document still counts as not saved', async ({ page }) => {
  await withPicker(page, 'cancel');
  await addPdf(page, { pages: 3 });
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await page.locator('#modes [data-view="view"]').click();
  await page.locator('#vwSave').click();
  await expect(page.locator('#status')).toContainText('已取消');
  await expect(page.locator('#vwSave')).toBeVisible();
  await expect(page.locator('#vwSave')).toBeEnabled();
  await page.evaluate(() => { window.behaviour = 'ok'; });
  await page.locator('#vwSave').click();
  await expect(page.locator('#vwSave')).toBeHidden();
  expect((await pdfInfo(await saved(page))).pages).toBe(2);
});

test('when making the file took long, one more click opens the window', async ({ page }) => {
  await withPicker(page, 'late');
  await addPdf(page, { pages: 2 });
  await page.locator('#export').click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toContainText('檔案準備好了');
  await dialog.getByRole('button', { name: '選擇儲存位置' }).click();
  await expect(page.locator('#status')).toContainText('PDF 已儲存');
  await expect(dialog).toHaveCount(0);
  expect((await pdfInfo(await saved(page))).pages).toBe(2);
  await page.evaluate(() => { window.behaviour = 'late'; });
  await page.locator('#export').click();
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(page.locator('#status')).toContainText('已取消');
});

test('a place that cannot be written to is explained', async ({ page }) => {
  await withPicker(page, 'locked');
  await addPdf(page, { pages: 1 });
  await page.locator('#export').click();
  await expect(page.locator('#status')).toContainText('無法存成「picked.pdf」');
  await expect(page.locator('#export')).toBeEnabled();
});

test('where the window is not allowed, the file is downloaded', async ({ page }) => {
  await withPicker(page, 'blocked');
  await addPdf(page, { pages: 1 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  expect(download.suggestedFilename()).toBe('e2e.pdf');
  await expect(page.locator('#status')).toContainText('PDF 已下載');
});

test('a PDF opened from Windows is saved next to it, and its file may even be replaced', async ({ page }) => {
  await page.addInitScript(bytes => {
    // A real file on disk that is overwritten later, as when 另存新檔 replaces the original.
    const ready = (async () => {
      const folder = await navigator.storage.getDirectory(), handle = await folder.getFileHandle('picked.pdf', { create: true }), w = await handle.createWritable();
      await w.write(new Uint8Array(bytes)); await w.close();
      return handle;
    })();
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { async setConsumer(consumer) { consumer({ files: [await ready] }); } } });
  }, await makePdfBytes({ pages: 3 }));
  await withPicker(page);
  await expect(page.locator('.vw-page')).toHaveCount(3);
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await page.locator('#export').click();
  await expect(page.locator('#status')).toContainText('PDF 已儲存');
  expect((await page.evaluate(() => window.asked))[0]).toMatchObject({ name: 'picked_修改.pdf', startIn: 'picked.pdf' });
  expect((await pdfInfo(await saved(page))).pages).toBe(2);
  // Editing goes on although the original on disk is a different file now.
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(1);
  await page.locator('#export').click();
  await expect.poll(async () => (await pdfInfo(await saved(page)).catch(() => ({}))).pages).toBe(1);
});
