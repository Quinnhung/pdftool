import fs from 'node:fs';
import { test, expect } from '@playwright/test';

// The manual checklist page is built by Vite (no CDN, no inline script) so it works under the CSP.
test('test plan page renders the checklist and exports Markdown', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/test-plan.html');
  const rows = page.locator('.test-row');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(20);
  await rows.first().locator('[data-type="ok"]').check();
  await rows.nth(1).locator('[data-type="fix"]').check();
  await rows.nth(1).locator('textarea').fill('縮圖方向錯誤');
  await expect(page.locator('#summary')).toContainText('2 /');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  const text = await (await download.createReadStream()).toArray().then(chunks => Buffer.concat(chunks).toString('utf8'));
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  expect(download.suggestedFilename()).toMatch(new RegExp(`^PDF_TEST_V${version.replaceAll('.', '\\.')}_\\d{4}-\\d{2}-\\d{2}\\.md$`));
  expect(text).toContain('修改意見：縮圖方向錯誤');
  expect(errors).toEqual([]);
});
