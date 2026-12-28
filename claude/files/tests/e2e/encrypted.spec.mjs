import { test, expect } from '@playwright/test';
import { addPdf, choose, closePanel, dropFile, openPanel, plainDownloads } from './helpers.mjs';

// Acceptance round 1 (#24): a PDF with an open password asks for it, keeps it for export,
// and the download produces the pages as images with a note.
// Two pages, each with a red top-left quadrant; open password "test1234" (AES-128).
const ENCRYPTED = Buffer.from('JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUGFnZU1vZGUgL1VzZU5vbmUKL1BhZ2VzIDIgMCBSCi9UeXBlIC9DYXRhbG9nCj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9Db3VudCAyCi9LaWRzIFsgMyAwIFIgNyAwIFIgXQovVHlwZSAvUGFnZXMKPj4KZW5kb2JqCjMgMCBvYmoKPDwKL0NvbnRlbnRzIDQgMCBSCi9NZWRpYUJveCBbIDAgMCAzMDAgMzAwIF0KL1BhcmVudCAyIDAgUgovUmVzb3VyY2VzIDw8Ci9Gb250IDUgMCBSCi9Qcm9jU2V0IFsgL1BERiAvVGV4dCAvSW1hZ2VCIC9JbWFnZUMgL0ltYWdlSSBdCj4+Ci9Sb3RhdGUgMAovVHJhbnMgPDwKPj4KL1R5cGUgL1BhZ2UKPj4KZW5kb2JqCjQgMCBvYmoKPDwKL0ZpbHRlciBbIC9BU0NJSTg1RGVjb2RlIC9GbGF0ZURlY29kZSBdCi9MZW5ndGggMTQ0Cj4+CnN0cmVhbQobR4WDupKESImt8+GeK+Mn0O/sstH5e5eNhqxMQ5BK+Cqyb5Irp8BgemIxM06JXwnqnbxuezSxgOLCyzG+o5S2i8eX8HTZ7+swzS2VAtCX6cx0BqU6l+FdjBTJFLI8/ojmIslY8Jl4booJesE2Gm883KbiA5eIxL9wu4XJ5Ko5bh6xaGnLVzNciyGba5qjHhkKZW5kc3RyZWFtCmVuZG9iago1IDAgb2JqCjw8Ci9GMSA2IDAgUgo+PgplbmRvYmoKNiAwIG9iago8PAovQmFzZUZvbnQgL0hlbHZldGljYQovRW5jb2RpbmcgL1dpbkFuc2lFbmNvZGluZwovTmFtZSAvRjEKL1N1YnR5cGUgL1R5cGUxCi9UeXBlIC9Gb250Cj4+CmVuZG9iago3IDAgb2JqCjw8Ci9Db250ZW50cyA4IDAgUgovTWVkaWFCb3ggWyAwIDAgMzAwIDMwMCBdCi9QYXJlbnQgMiAwIFIKL1Jlc291cmNlcyA8PAovRm9udCA1IDAgUgovUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PgovUm90YXRlIDAKL1RyYW5zIDw8Cj4+Ci9UeXBlIC9QYWdlCj4+CmVuZG9iago4IDAgb2JqCjw8Ci9GaWx0ZXIgWyAvQVNDSUk4NURlY29kZSAvRmxhdGVEZWNvZGUgXQovTGVuZ3RoIDE0NAo+PgpzdHJlYW0Kh/tgDS/fkq4+lRg88ypeZCI9QqiWqUKouESDAlHwIpFBagri12snbk7nki1JpzknIArBNw48SfZ/0ovUKtvXTcz5Fepcv87/IbLRWEBYvYCUjh3PasQNuytjG+Lgfyd5+md1vtSxLLQhcTJ/OLC12bTxyU+dDkOFQWdgFDakMIK+zUUxEhJRmUDYTUVOCti8CmVuZHN0cmVhbQplbmRvYmoKOSAwIG9iago8PAovQXV0aG9yIDw4YWI4MTQxNTdiNTFmZDE1YWFmMWUwYTBlMmU4NDU2OTFkMWQ3NTc5NTFmY2Y5ZWIzN2Q1YjYxY2Y4NGMyNmNkPgovQ3JlYXRpb25EYXRlIDw1YjRjYTBkOTYyMTI4ZDhlYzBlYWIzMzg3MGE0Y2ZjNzAyY2I5NTJhNTVmY2MzYmVlMmNkOTA3NWU3N2RkYTVkYjBjZGE0MmZhMmRlOWJmNGY4ZGNlMmY2NGUwODE4NDI+Ci9DcmVhdG9yIDxjYzYzODcyNjViY2JiZWI4Yjc3MjcwOWQ5MTI1MGRkZjdhZjUyMzE5YjYyYTFiOGM1ZTExYTZiOGQ3ZTg3YTJlPgovS2V5d29yZHMgPDZlNmM0MDgxMTY3Y2U1ZDg2ZjQ0YjcyZjVkMzgxOWE1NzUyYTJjZjUzZjZmYmNjYTlkOTQ0MWQ5ODcxNmYxZTI+Ci9Nb2REYXRlIDxlYzFkNWVmZGViZDJjNjM2OWNmNWQ2ZDkyNDFkMTY1Yzk2MWYxMDcwYmQ3MmM4MDI1NzJmNGRiZjYyMmI3ZWQzMDdkNTZlZDI0ZjA2ZTYyNzkyYTE4YzVhOThlYzNjY2M+Ci9Qcm9kdWNlciA8NDljMzkzZTUxYmNkODM1MGU2NWQzYmFkZmIyMGUyMmYyMzYyYjk1MzJlN2UxZDZjYTZjOWYwZmRhYTRlNGI1N2NlMTc2YTk3ODc3ZmY4ZDVhOTEyMWYyNzQ2MjY3NzFkNWRiNThlMDk2OWE3ODI0MzFkOWVlZTI2Y2Q4MjIzYTU+Ci9TdWJqZWN0IDwwZjBhN2NhNTFkYWZmMzc4OTgxM2FiYWZjMzY0YWEzNWJkZDFlMWMwYjRhN2MyN2EzODA4NmI4YjYyZTFkMzgzPgovVGl0bGUgPDc5YmUzOTQxMTRiYWQ3NDk4MjA2Y2M5ZjVmZGNlOWVjZDkzYzM1MDFlZmQyODg2OGZjZDcxMWQzODI0MGJmY2Q+Ci9UcmFwcGVkIC9GYWxzZQo+PgplbmRvYmoKMTAgMCBvYmoKPDwKL1YgNAovUiA0Ci9MZW5ndGggMTI4Ci9QIDQyOTQ5NjcyOTIKL0ZpbHRlciAvU3RhbmRhcmQKL08gPDQxYjA0ODg3Njk5ZjEwNjVjM2I5YWYwMGViNTQxYTkyYjA0NDA0YTgzYWE3ODhlYmJlN2VjMmFhYzMzNDgzMzQ+Ci9VIDw4OWZjYTM3MTdkZDNhYjAzMzk1MDdmMGU1MzcxZWNjYjI4YmY0ZTVlNGU3NThhNDE2NDAwNGU1NmZmZmEwMTA4PgovQ0YgPDwKL1N0ZENGIDw8Ci9BdXRoRXZlbnQgL0RvY09wZW4KL0NGTSAvQUVTVjIKL0xlbmd0aCAxNgo+Pgo+PgovU3RtRiAvU3RkQ0YKL1N0ckYgL1N0ZENGCj4+CmVuZG9iagp4cmVmCjAgMTEKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDE1IDAwMDAwIG4gCjAwMDAwMDAwODMgMDAwMDAgbiAKMDAwMDAwMDE0OCAwMDAwMCBuIAowMDAwMDAwMzM3IDAwMDAwIG4gCjAwMDAwMDA1NzIgMDAwMDAgbiAKMDAwMDAwMDYwMyAwMDAwMCBuIAowMDAwMDAwNzEwIDAwMDAwIG4gCjAwMDAwMDA4OTkgMDAwMDAgbiAKMDAwMDAwMTEzNCAwMDAwMCBuIAowMDAwMDAxOTExIDAwMDAwIG4gCnRyYWlsZXIKPDwKL1NpemUgMTEKL1Jvb3QgMSAwIFIKL0luZm8gOSAwIFIKL0lEIFsgPDM3YjE1NTQ2NzE0NWU4OGM1YWI0ZjNjMDkzMzcwMjFkPiA8MzAzOTM5NjUzNDM2MzUzODY0MzczODYyMzkzOTMwMzgzOTYzMzAzMDMxMzMzNjYyMzk2MTYyMzAzNzY0MzMzNT4gXQovRW5jcnlwdCAxMCAwIFIKPj4Kc3RhcnR4cmVmCjIyMTkKJSVFT0YK', 'base64');

test.beforeEach(async ({ page }) => {
  await plainDownloads(page);
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
});

test('encrypted PDF asks for the password, retries on a wrong one, then exports as images', async ({ page }) => {
  await dropFile(page, '#drop', { name: 'secret.pdf', bytes: Array.from(ENCRYPTED) });
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toContainText('此 PDF 需要密碼');
  await expect(dialog).toContainText('secret.pdf');
  await expect(dialog).toContainText('頁面會變成影像，而且沒有密碼保護');
  await dialog.locator('input').fill('wrong');
  await dialog.getByRole('button', { name: '開啟' }).click();
  await expect(page.locator('dialog[open]')).toContainText('密碼不正確');
  // Enter in the password box opens the file (it used to press 取消, the first button).
  await page.locator('dialog[open] input').fill('test1234');
  await page.locator('dialog[open] input').press('Enter');
  await expect(page.locator('.page')).toHaveCount(2);
  // The download has no password, whatever the format. Said before and after.
  await openPanel(page, 'out');
  await expect(page.locator('#outNotes')).toHaveText('原檔有密碼保護，下載的檔案沒有。');
  await choose(page, 'fmt', 'text');
  await expect(page.locator('#outNotes')).toHaveText('原檔有密碼保護，下載的檔案沒有。');
  await choose(page, 'fmt', 'pdf');
  await closePanel(page);

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  await expect(page.locator('dialog[open]')).toHaveCount(0); // the password is not asked again
  await expect(page.locator('#statusText')).toContainText('改以影像輸出');
  await expect(page.locator('#statusText')).toContainText('下載的檔案沒有密碼保護');
  const bytes = Array.from(Buffer.concat(await (await download.createReadStream()).toArray()));
  const result = await page.evaluate(async data => {
    const task = window.pdfjsLib.getDocument({ data: new Uint8Array(data) });
    const pdf = await task.promise;
    try {
      const pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 0.5 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      await pg.render({ canvasContext: g, viewport: vp }).promise;
      const at = (fx, fy) => Array.from(g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data.slice(0, 3));
      return { pages: pdf.numPages, topLeft: at(0.25, 0.25), bottomRight: at(0.75, 0.75) };
    } finally { await task.destroy(); }
  }, bytes);
  expect(result.pages).toBe(2);
  expect(result.topLeft[0]).toBeGreaterThan(200);
  expect(result.topLeft[1]).toBeLessThan(80);
  expect(result.bottomRight[1]).toBeGreaterThan(200);
});

test('cancelling the password prompt leaves the workspace usable', async ({ page }) => {
  await dropFile(page, '#drop', { name: 'secret.pdf', bytes: Array.from(ENCRYPTED) });
  await page.locator('dialog[open]').getByRole('button', { name: '取消' }).click();
  await expect(page.locator('#statusText')).toContainText('需要密碼');
  await expect(page.locator('.page')).toHaveCount(0);
  await expect(page.locator('#drop')).toBeVisible();
  await addPdf(page, { pages: 2 });
  await expect(page.locator('#summary')).toContainText('2 頁會輸出');
});
