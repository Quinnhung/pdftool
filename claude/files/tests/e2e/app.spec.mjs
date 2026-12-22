import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import { PNG_1X1, addWatermarkPdf, dropFile, makePdfBytes, openNupControls, openTool } from './helpers.mjs';

const tools = ['organize','split','compress','size','crop','image','text','markdown','extractImages','metadata','watermark','pagenum'];
const dropZones = { organize:'drop', split:'splitDrop', compress:'cpDrop', size:'szDrop', crop:'cropDrop', image:'imgDrop', text:'textDrop', markdown:'mdDrop', extractImages:'exDrop', metadata:'metaDrop', watermark:'wmDrop', pagenum:'pnDrop' };
const viewports = [
  { name: 'desktop-wide', width: 1440, height: 900 },
  { name: 'laptop', width: 1280, height: 800 },
  { name: 'mobile-portrait', width: 390, height: 844 },
  { name: 'mobile-landscape', width: 844, height: 390 }
];

async function addOrganizerPdf(page, pages = 2) {
  await dropFile(page, '#drop', { name: 'e2e.pdf', bytes: await makePdfBytes({ pages }) });
  await expect(page.locator('.page')).toHaveCount(pages);
}

async function zipEntryCount(download) {
  const zip = await JSZip.loadAsync(await fs.readFile(await download.path()));
  return Object.values(zip.files).filter(entry => !entry.dir).length;
}

test('homepage boots and exposes all PDF tools', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Qu's PDF 工作台" }).first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'PDF 工具' })).toBeVisible();
  await expect(page.locator('[data-tool]')).toHaveCount(tools.length);
  await expect(page.locator('[data-tool="organize"]')).toHaveClass(/active/);
  expect(errors).toEqual([]);
});

test('every tool can be opened without a page error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.goto('/');
  for (const tool of tools) {
    const button = page.locator(`[data-tool="${tool}"]`);
    await button.click();
    await expect(button).toHaveClass(/active/);
    await expect(page.locator('#panel')).not.toBeEmpty();
  }
  expect(errors).toEqual([]);
});

test('every PDF tool exposes its unified drop zone and loads the PDF engine', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.goto('/');
  for (const tool of tools) {
    await page.locator(`[data-tool="${tool}"]`).click();
    await expect(page.locator(`#${dropZones[tool]}`)).toBeVisible();
    await expect.poll(() => page.evaluate(() => Boolean(window.pdfjsLib && window.PDFLib))).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('responsive smoke keeps the shell usable at all target viewports', async ({ page }) => {
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'PDF 工具' })).toBeVisible();
    await expect(page.locator('#panel')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${viewport.name} has unexpected horizontal overflow`).toBeLessThanOrEqual(2);
    await page.locator('[data-tool="watermark"]').click();
    await expect(page.locator('#wmDrop')).toBeVisible();
    await expect(page.locator('#wmGo')).toBeVisible();
    await page.locator('[data-tool="crop"]').click();
    await expect(page.locator('#cropDrop')).toBeVisible();
  }
});

test('watermark and crop primary actions expose busy binding', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-tool="watermark"]').click();
  await expect(page.locator('#wmGo')).toHaveAttribute('data-action-state-bound', '1');
  await page.locator('[data-tool="crop"]').click();
  await expect(page.locator('#cropGoCurrent')).toHaveAttribute('data-action-state-bound', '1');
  await expect(page.locator('#cropGoAll')).toHaveAttribute('data-action-state-bound', '1');
});

test('watermark image mode recovers from a broken image without reselecting the PDF', async ({ page }) => {
  await page.goto('/');
  await openTool(page, 'watermark', '#wmDrop');
  await addWatermarkPdf(page);

  await page.locator('#wmType').selectOption('image');
  await expect(page.locator('#wmGo')).toBeDisabled();

  await page.locator('#wmI').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await expect(page.locator('#wmImageStatus')).toContainText('圖片載入失敗');
  await expect(page.locator('#wmGo')).toBeDisabled();
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
  await expect(page.locator('#wmDrop')).toContainText('e2e.pdf');

  await page.locator('#wmI').setInputFiles({ name: 'ok.png', mimeType: 'image/png', buffer: PNG_1X1 });
  await expect(page.locator('#wmImageStatus')).toContainText('圖片已就緒');
  await expect(page.locator('#wmGo')).toBeEnabled();
});

test('organizer exposes grouped page controls and N-up export controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#mirrorH')).toHaveCount(1);
  await expect(page.locator('#mirrorV')).toHaveCount(1);
  await expect(page.locator('#mirrorB')).toHaveCount(1);
  await expect(page.locator('#mirrorReset')).toHaveCount(1);
  await expect(page.locator('#nupControls')).toHaveCount(1);
  await expect(page.locator('#nupMode')).toHaveValue('1');
  await expect(page.locator('#nupMode option')).toHaveCount(3);
  await expect(page.locator('#nupMode option[value="2"]')).toHaveText('2-up');
  await expect(page.locator('#nupMode option[value="4"]')).toHaveText('4-up');
  await expect(page.locator('#nupOrientation')).toHaveValue('auto');
  await expect(page.locator('#nupGap')).toHaveValue('8');
  await expect(page.locator('#nupMargin')).toHaveValue('12');
  await expect(page.locator('#actions')).toContainText('水平鏡像');
  await expect(page.locator('#actions')).toContainText('垂直鏡像');
  await expect(page.locator('#actions')).toContainText('雙向鏡像');
  await expect(page.locator('#actions')).toContainText('選取');
  await expect(page.locator('#actions')).toContainText('排序');
  await expect(page.locator('#actions')).toContainText('頁面變形');
  await expect(page.locator('#actions')).toContainText('頁面管理');
  await expect(page.locator('#selectionHint')).toHaveText('請先點選頁面');
  await expect(page.locator('#rot')).toBeDisabled();
  await expect(page.locator('#mirrorH')).toBeDisabled();
  await expect(page.locator('#dup')).toBeDisabled();
  await expect(page.locator('#panel')).toContainText('旋轉、鏡像、排除、複製與合併');
});

test('Organizer page lifecycle supports add → select → rotate → mirror → N-up → undo/redo → export', async ({ page }) => {
  await page.goto('/');
  await addOrganizerPdf(page);
  const firstPage = page.locator('.page').first();
  await firstPage.click();
  await expect(page.locator('#count')).toHaveText('1');

  await page.locator('#rot').click();
  await expect(firstPage).toHaveClass(/selected/);
  await expect(page.locator('.page').first()).toContainText('90°');

  await page.locator('#mirrorH').click();
  await expect(page.locator('.page').first()).toContainText('↔');

  await openNupControls(page);
  await page.locator('#nupMode').selectOption('2');
  await page.locator('#nupOrientation').selectOption('landscape');
  await expect(page.locator('#nupMode')).toHaveValue('2');
  await expect(page.locator('#nupOrientation')).toHaveValue('landscape');

  await page.locator('#undo').click();
  await expect(page.locator('.page').first()).not.toContainText('↔');
  await expect(page.locator('#nupMode')).toHaveValue('2');
  await expect(page.locator('#nupOrientation')).toHaveValue('landscape');
  await page.locator('#redo').click();
  await expect(page.locator('.page').first()).toContainText('↔');
  await expect(page.locator('#nupMode')).toHaveValue('2');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('merged.pdf');
  await expect(page.locator('#statusText')).toContainText('PDF 匯出完成（2-up');
  await expect(page.locator('#export')).not.toHaveAttribute('aria-busy', 'true');
});

test('Organizer export ignores a second click while it is still exporting', async ({ page }) => {
  await page.goto('/');
  await addOrganizerPdf(page);
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));

  await page.evaluate(() => {
    const button = document.querySelector('#export');
    button.click();
    button.click();
  });

  await expect(page.locator('#statusText')).toContainText('PDF 匯出完成');
  await page.waitForTimeout(1500);
  expect(downloads).toEqual(['merged.pdf']);
  await expect(page.locator('#export')).toBeEnabled();
});

test('PDF → 圖片 downloads a ZIP with one JPG per page', async ({ page }) => {
  await page.goto('/');
  await openTool(page, 'image', '#imgDrop');
  await dropFile(page, '#imgDrop', { name: 'e2e.pdf', bytes: await makePdfBytes({ pages: 2 }) });

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#imgGo').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('e2e_images.zip');
  expect(await zipEntryCount(download)).toBe(2);
  await expect(page.locator('#statusText')).toContainText('圖片 ZIP 完成');
});

test('圖片擷取 extracts embedded images into a ZIP', async ({ page }) => {
  await page.goto('/');
  await openTool(page, 'extractImages', '#exDrop');
  await dropFile(page, '#exDrop', { name: 'e2e.pdf', bytes: await makePdfBytes({ pages: 1, withImage: true }) });

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exGo').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('e2e_images.zip');
  expect(await zipEntryCount(download)).toBe(1);
  await expect(page.locator('#statusText')).toContainText('已擷取 1 張圖片');
});

test('N-up controls accept portrait and landscape selections', async ({ page }) => {
  await page.goto('/');
  await openNupControls(page);
  await page.locator('#nupMode').selectOption('2');
  await page.locator('#nupOrientation').selectOption('portrait');
  await expect(page.locator('#nupMode')).toHaveValue('2');
  await expect(page.locator('#nupOrientation')).toHaveValue('portrait');
  await page.locator('#nupOrientation').selectOption('landscape');
  await expect(page.locator('#nupOrientation')).toHaveValue('landscape');
  await page.locator('#nupMode').selectOption('4');
  await expect(page.locator('#nupMode')).toHaveValue('4');
});

test('theme toggle changes the document theme', async ({ page }) => {
  await page.goto('/');
  const before = await page.locator('html').getAttribute('class');
  await page.getByRole('button', { name: '切換深色模式' }).click();
  const after = await page.locator('html').getAttribute('class');
  expect(after).not.toBe(before);
});

test('test-plan navigation remains reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /測試驗收/ })).toHaveAttribute('href', './test-plan.html');
});

test('PWA manifest and service worker are available', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
  await expect.poll(async () => page.evaluate(async () => {
    const registration = await navigator.serviceWorker?.getRegistration();
    return registration?.active?.scriptURL || '';
  })).toContain('/sw.js');
});

test('Organizer deletes selected pages with the button or the Delete key, and Undo restores them', async ({ page }) => {
  await page.goto('/');
  await addOrganizerPdf(page, 3);
  await page.locator('.page').nth(1).click();
  await page.locator('#del').click();
  await expect(page.locator('.page')).toHaveCount(2);
  await expect(page.locator('#statusText')).toContainText('已刪除 1 頁');
  await page.locator('#undo').click();
  await expect(page.locator('.page')).toHaveCount(3);
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(2);
  await page.locator('#all').click();
  await page.locator('#del').click();
  await expect(page.locator('.page')).toHaveCount(0); // the emptied file leaves the workspace
  await page.locator('#undo').click();
  await expect(page.locator('.page')).toHaveCount(2);
});
