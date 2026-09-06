import { test, expect } from '@playwright/test';

const tools = ['organize','split','compress','size','crop','image','text','markdown','extractImages','metadata','watermark','pagenum'];
const dropZones = { organize:'drop', split:'splitDrop', compress:'cpDrop', size:'szDrop', crop:'cropDrop', image:'imgDrop', text:'textDrop', markdown:'mdDrop', extractImages:'exDrop', metadata:'metaDrop', watermark:'wmDrop', pagenum:'pnDrop' };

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

test('organizer exposes page mirror controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#mirrorH')).toHaveCount(1);
  await expect(page.locator('#mirrorV')).toHaveCount(1);
  await expect(page.locator('#mirrorB')).toHaveCount(1);
  await expect(page.locator('#mirrorReset')).toHaveCount(1);
  await expect(page.locator('#actions')).toContainText('水平鏡像');
  await expect(page.locator('#actions')).toContainText('垂直鏡像');
  await expect(page.locator('#actions')).toContainText('雙向鏡像');
  await expect(page.locator('#panel')).toContainText('旋轉、鏡像、排除、複製與合併');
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
