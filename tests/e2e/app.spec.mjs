import { test, expect } from '@playwright/test';

const tools = ['organize','split','compress','size','crop','image','text','markdown','extractImages','metadata','watermark','pagenum'];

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
