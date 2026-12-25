import { test, expect } from '@playwright/test';
import { makePdfBytes } from './helpers.mjs';

// Opening a PDF from Windows with the installed app: the browser queues the files on
// window.launchQueue. The queue is replaced here, because a test page is not an installed app.
async function openWithLaunch(page, files) {
  await page.addInitScript(files => {
    const handles = files.map(f => ({
      kind: 'file',
      name: f.name,
      getFile: async () => {
        if (!f.bytes) throw new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError');
        return new File([new Uint8Array(f.bytes)], f.name, { type: 'application/pdf', lastModified: 1 });
      }
    }));
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer(consumer) { window.launchDone = Promise.resolve(consumer({ files: handles })); } } });
  }, files);
  await page.goto('/');
}

test('a PDF opened from the system is shown in 檢視 first', async ({ page }) => {
  await openWithLaunch(page, [{ name: '合約.pdf', bytes: await makePdfBytes({ pages: 3 }) }]);
  await expect(page.locator('.vw-page')).toHaveCount(3);
  await expect(page.locator('#docTitle')).toHaveText('合約.pdf');
  await expect(page.locator('#modes [data-view="view"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#modes [data-view="edit"]').click();
  await expect(page.locator('.page')).toHaveCount(3);
});

test('several PDFs opened together are added in order', async ({ page }) => {
  await openWithLaunch(page, [
    { name: 'one.pdf', bytes: await makePdfBytes({ pages: 1 }) },
    { name: 'two.pdf', bytes: await makePdfBytes({ pages: 2 }) }
  ]);
  await expect(page.locator('.vw-page')).toHaveCount(3);
});

test('starting the app without a file shows the home screen and no message', async ({ page }) => {
  await openWithLaunch(page, []);
  await page.locator('#drop').waitFor();
  await page.evaluate(() => window.launchDone);
  await expect(page.locator('#status')).not.toHaveClass(/show/);
});

test('a file that is gone is reported; the others still open', async ({ page }) => {
  await openWithLaunch(page, [{ name: 'gone.pdf' }, { name: 'ok.pdf', bytes: await makePdfBytes({ pages: 2 }) }]);
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('gone.pdf（讀不到檔案');
});

test('when no file can be read, the error stays on the home screen', async ({ page }) => {
  await openWithLaunch(page, [{ name: 'gone.pdf' }]);
  await expect(page.locator('#status')).toHaveClass(/toast-error/);
  await expect(page.locator('#status')).toContainText('無法讀取：gone.pdf');
  await expect(page.locator('#drop')).toBeVisible();
});

test('in the installed app a PDF from the home screen is read first; a task goes to 整理頁面', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = q => q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q);
  });
  const file = { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await makePdfBytes({ pages: 2 })) };
  const choose = async button => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator(button).click()]);
    await chooser.setFiles(file);
  };
  await page.goto('/');
  await choose('#drop');
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await page.goto('/');
  await choose('[data-task="merge"]');
  await expect(page.locator('.page')).toHaveCount(2);
});
