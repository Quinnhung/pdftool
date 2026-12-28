import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// 詳細說明 (guide/): a page of its own, with contents, a search and enlargeable pictures.
const phone = info => info.project.name.startsWith('mobile');
async function open(page, info, hash = '') {
  await page.goto(`/guide/${hash}`);
  await expect(page.locator('#toc a').first()).toBeAttached();
  if (phone(info) && !hash) await page.locator('#sideBtn').click();
}

test('the contents and the search lead to a topic', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, info);
  await expect(page.locator('#version')).toHaveText(/^V\d+\.\d+\.\d+$/);
  expect(await page.locator('#toc > ol > li').count()).toBe(await page.locator('.chapter').count());

  await page.locator('#toc').getByRole('link', { name: '加工', exact: true }).click();
  await expect(page.locator('#ops h2')).toBeInViewport();
  await expect(page.locator('#toc a[aria-current]')).toHaveText('加工');
  if (phone(info)) { await expect(page.locator('#side')).toBeHidden(); await page.locator('#sideBtn').click(); }

  const search = page.locator('#find'), hits = page.locator('#hits a b');
  for (const [words, topic] of [['簽名', '簽名／蓋章'], ['怎麼把檔案變小', '把檔案變小'], ['密碼', '可以幫 PDF 加上密碼嗎？'], ['數位簽章', '有數位簽章的 PDF，可以在這裡修改嗎？'], ['Ａ４', '頁面尺寸']]) {
    await search.fill(words);
    await expect(hits.first()).toContainText(topic);
  }
  await search.fill('xyz');
  await expect(page.locator('#found')).toContainText('找不到');
  await search.fill('日期章');
  await search.press('Enter');
  await expect(page).toHaveURL(/#stamp$/);
  await expect(page.locator('#stamp h3')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('pictures load, carry their numbers and can be enlarged', async ({ page }, info) => {
  await open(page, info, '#pagenum');
  const picture = page.locator('#pagenum .pic');
  await expect(picture.locator('.ring')).toHaveCount(await page.locator('#pagenum .rings li').count());
  await picture.click();
  await expect(page.locator('#zoom')).toBeVisible();
  await expect(page.locator('#zoom .ring').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#zoom')).toBeHidden();
  const broken = await page.evaluate(async () => (await Promise.all([...document.images].map(async i => { i.loading = 'eager'; await i.decode().catch(() => {}); return i.naturalWidth ? null : i.src; }))).filter(Boolean));
  expect(broken).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('each chapter points to its page of the manual', async ({ page, request }, info) => {
  await open(page, info, '#compare');
  const link = page.locator('#compare h2 a');
  await expect(link).toHaveText(/^簡報版第 \d+ 頁$/);
  const response = await request.get(new URL((await link.getAttribute('href')).split('#')[0], page.url()).href);
  expect(response.ok()).toBe(true);
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

for (const theme of ['light', 'dark']) test(`no problems axe can find in the guide (${theme})`, async ({ page }, info) => {
  await page.addInitScript(t => { try { localStorage.setItem('qpdf-theme', t); } catch {} }, theme);
  await open(page, info, '#start');
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 4).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});
