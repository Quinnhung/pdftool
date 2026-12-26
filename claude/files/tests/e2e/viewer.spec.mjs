import { test, expect } from '@playwright/test';
import { addOp, addPdf, closeEditor, dropFiles, makePdfBytes, openApp, pdfInfo } from './helpers.mjs';
import { ROT6_JPG } from '../photo-fixtures.mjs';

const mode = (page, name) => page.locator(`#modes [data-view="${name}"]`);
async function openViewer(page) {
  await mode(page, 'view').click();
  await expect(page.locator('#vwScroll')).toBeVisible();
}
const sheet = (page, n) => page.locator(`.vw-page[data-i="${n - 1}"]`);
const ready = (page, n) => expect(sheet(page, n).locator('canvas')).toBeVisible();
const wide = page => page.viewportSize().width >= 1024;
// Colour of a point of a drawn page (x and y from 0 to 1).
const pixel = (page, n, x, y) => sheet(page, n).locator('canvas').evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(Math.floor(c.width * x), Math.floor(c.height * y), 1, 1).data].slice(0, 3), [x, y]);

test('the website opens files in 整理頁面; 檢視 shows the same pages', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#modes')).toBeHidden();
  await addPdf(page, { name: '規章.pdf', pages: 3 });
  await expect(mode(page, 'edit')).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveTitle(/^規章\.pdf/);
  await openViewer(page);
  await expect(mode(page, 'view')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.vw-page')).toHaveCount(3);
  await ready(page, 1);
  await expect(page.locator('#vwSave')).toBeHidden();
  await expect(page.locator('#vwNote')).toBeHidden();
});

test('scrolling, the page buttons and the page number stay in step', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 8 });
  await openViewer(page);
  await expect(page.locator('#vwPrev')).toBeDisabled();
  await page.locator('#vwNext').click();
  await expect(page.locator('#vwPage')).toHaveValue('2');
  await page.locator('#vwPage').fill('6');
  await page.locator('#vwPage').press('Enter');
  await expect(sheet(page, 6)).toBeInViewport();
  await ready(page, 6);
  await page.locator('#vwScroll').evaluate(el => { el.scrollTop = 0; });
  await expect(page.locator('#vwPage')).toHaveValue('1');
  await page.keyboard.press('End');
  await expect(page.locator('#vwPage')).toHaveValue('8');
  await expect(page.locator('#vwNext')).toBeDisabled();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#vwPage')).toHaveValue('7');
  // A page number that does not exist goes to the nearest one.
  await page.locator('#vwPage').fill('99');
  await page.locator('#vwPage').press('Enter');
  await expect(page.locator('#vwPage')).toHaveValue('8');
});

test('only pages near the screen are drawn', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 40 });
  await openViewer(page);
  await ready(page, 1);
  await page.locator('#vwPage').fill('30');
  await page.locator('#vwPage').press('Enter');
  await ready(page, 30);
  await expect(sheet(page, 1).locator('canvas')).toHaveCount(0);
  expect(await page.locator('.vw-page canvas').count()).toBeLessThan(8);
});

test('zoom: 100% at first, wider or narrower on request, never wider than a narrow window', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await openViewer(page);
  const width = async () => (await sheet(page, 1).boundingBox()).width;
  const room = await page.locator('#vwScroll').evaluate(el => el.clientWidth);
  expect(await width()).toBeLessThanOrEqual(room);
  if (!wide(page)) return;
  await expect(page.locator('#vwZoom')).toHaveText('100%');
  expect(Math.round(await width())).toBe(794);
  await page.locator('#vwIn').click();
  await expect(page.locator('#vwZoom')).toHaveText('110%');
  await page.locator('#vwWhole').click();
  expect((await sheet(page, 1).boundingBox()).height).toBeLessThan(await page.locator('#vwScroll').evaluate(el => el.clientHeight));
  await page.locator('#vwWidth').click();
  expect(Math.abs(await width() - (room - 48))).toBeLessThan(3);
  await page.keyboard.press('Control+0');
  await expect(page.locator('#vwZoom')).toHaveText('100%');
  // The canvas is drawn again at the new size, so text stays sharp.
  await page.keyboard.press('Control+=');
  await expect.poll(() => sheet(page, 1).locator('canvas').evaluate(c => c.width / c.clientWidth / devicePixelRatio)).toBeCloseTo(1, 1);
  await page.locator('#vwScroll').hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 120);
  await page.keyboard.up('Control');
  await expect(page.locator('#vwZoom')).not.toHaveText('110%');
});

test('changing to 編輯 and back stays at the same page', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 12 });
  await openViewer(page);
  await page.locator('#vwPage').fill('8');
  await page.locator('#vwPage').press('Enter');
  await mode(page, 'edit').click();
  const seen = page.locator('.page.seen');
  await expect(seen).toHaveCount(1);
  await expect(seen).toContainText('剛才看到這裡');
  await expect(seen).toContainText('第 8 頁');
  await expect(seen).toBeInViewport();
  // Taking an earlier page out: page 8 is now the seventh.
  await page.locator('.page').nth(2).click();
  await expect(page.locator('.page.seen')).toHaveCount(0);
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(11);
  await openViewer(page);
  await expect(page.locator('#vwPage')).toHaveValue('7');
  // One selected page: that is the page to look at.
  await mode(page, 'edit').click();
  await page.locator('.page').nth(4).click();
  await openViewer(page);
  await expect(page.locator('#vwPage')).toHaveValue('5');
});

test('加工, turned and left-out pages look as they will be downloaded', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await page.locator('.page').nth(0).click();
  await page.locator('#rot').click();
  await page.keyboard.press('Escape');
  await page.locator('.page').nth(1).click();
  await page.locator('#exc').click();
  await page.keyboard.press('Escape');
  await openViewer(page);
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await ready(page, 1);
  await expect.poll(async () => { const b = await sheet(page, 1).boundingBox(); return b.width > b.height; }).toBe(true);
  await mode(page, 'edit').click();
  await addOp(page, 'watermark');
  await closeEditor(page);
  if (await page.locator('#sheet').isVisible()) await page.locator('.sheet-done').click();
  await openViewer(page);
  await expect(page.locator('#vwNote')).toContainText('顯示的是加工後的樣子：浮水印');
  // The watermark darkens the middle of an otherwise white page.
  await page.locator('#vwPage').fill('2');
  await page.locator('#vwPage').press('Enter');
  await expect.poll(() => sheet(page, 2).locator('canvas').evaluate(c => {
    const d = c.getContext('2d').getImageData(0, Math.floor(c.height * .3), c.width, Math.floor(c.height * .4)).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 245) n++;
    return n;
  }).catch(() => 0)).toBeGreaterThan(50);
});

test('photos are shown upright', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'phone.jpg', type: 'image/jpeg', bytes: ROT6_JPG }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await openViewer(page);
  await ready(page, 1);
  await expect.poll(async () => { const b = await sheet(page, 1).boundingBox(); return b.height > b.width; }).toBe(true);
  expect(await pixel(page, 1, .5, .5)).not.toEqual([255, 255, 255]);
});

test('a changed document can be downloaded from 檢視', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 3 });
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.page')).toHaveCount(2);
  await openViewer(page);
  await expect(page.locator('#vwSave')).toBeVisible();
  await expect(page.locator('#vwSave')).toHaveAttribute('title', '下載 PDF');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#vwSave').click()]);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  expect((await pdfInfo(bytes)).pages).toBe(2);
  // Nothing left to download until the next change.
  await expect(page.locator('#vwSave')).toBeHidden();
});

test('thumbnails jump to a page and can be put away', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [
    { name: 'one.pdf', bytes: await makePdfBytes({ pages: 2 }) },
    { name: 'two.pdf', bytes: await makePdfBytes({ pages: 4 }) }
  ]);
  await expect(page.locator('.page')).toHaveCount(6);
  await openViewer(page);
  const side = page.locator('#vwSide');
  if (wide(page)) await expect(side).toBeVisible();
  else { await expect(side).toBeHidden(); await page.locator('#vwSideBtn').click(); }
  await expect(side.locator('.vw-file')).toHaveText(['one.pdf', 'two.pdf']);
  await expect(side.locator('.vw-tab').first().locator('canvas')).toBeVisible();
  await side.locator('.vw-tab').nth(3).click();
  await expect(page.locator('#vwPage')).toHaveValue('4');
  if (wide(page)) await page.locator('#vwSideBtn').click();
  await expect(side).toBeHidden();
});

test('full screen shows only the pages and a small bar', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 4 });
  await openViewer(page);
  await page.locator('#vwNext').click();
  await page.locator('#vwFull').click();
  await expect(page.locator('html')).toHaveClass(/vw-full/);
  await expect(page.locator('#modes')).toBeHidden();
  await expect(page.locator('#vwPage')).toHaveValue('2');
  await expect(page.locator('#vwNext')).toBeVisible();
  await page.locator('#vwFull').click();
  await expect(page.locator('html')).not.toHaveClass(/vw-full/);
  await expect(page.locator('#modes')).toBeVisible();
  await expect(page.locator('#vwPage')).toHaveValue('2');
});

test('no pages left: 檢視 says so and leads back', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 1 });
  await page.locator('.page').first().click();
  await page.locator('#exc').click();
  await mode(page, 'view').click();
  await expect(page.locator('.vw-empty')).toContainText('所有頁面都被排除了');
  await page.locator('.vw-empty button').click();
  await expect(page.locator('.page')).toHaveCount(1);
});

test('files dropped while reading are added at the end', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 2 });
  await openViewer(page);
  await dropFiles(page, [{ name: 'more.pdf', bytes: await makePdfBytes({ pages: 3 }) }]);
  await expect(page.locator('.vw-page')).toHaveCount(5);
});

test('one wide page does not push the others aside', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { pages: 4, sizes: [[595, 842], [595, 842], [1684, 1191], [595, 842]] });
  await openViewer(page);
  const middle = async n => { const b = await sheet(page, n).boundingBox(); return b.x + b.width / 2; };
  const inside = () => page.locator('#vwScroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1);
  await expect.poll(async () => { const b = await sheet(page, 3).boundingBox(); return b.width > b.height; }).toBe(true);
  expect(await inside()).toBe(true);
  expect(Math.abs(await middle(1) - await middle(3))).toBeLessThan(2);
  if (!wide(page)) return;
  // Zoomed by hand the wide page does not fit any more, and the page being read stays in the middle.
  for (let i = 0; i < 3; i++) await page.locator('#vwIn').click();
  expect(await inside()).toBe(false);
  const room = await page.locator('#vwScroll').evaluate(el => { const b = el.getBoundingClientRect(); return b.x + el.clientWidth / 2; });
  expect(Math.abs(await middle(1) - room)).toBeLessThan(3);
});

test('檢視 and 編輯 do not move when they are pressed', async ({ page }) => {
  await openApp(page);
  await addPdf(page, { name: '一個名稱很長很長的文件管制程序書第三版修訂稿.pdf', pages: 2 });
  for (const width of [390, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const before = await mode(page, 'edit').boundingBox();
    await openViewer(page);
    expect(await mode(page, 'edit').boundingBox(), `${width}px`).toEqual(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px`).toBe(true);
    const tools = await page.locator('#viewTools').boundingBox();
    if (width >= 1024) expect(tools.x, `${width}px`).toBeGreaterThan(before.x + before.width);
    // Also once 下載 is there.
    await page.evaluate(() => { document.querySelector('#vwSave').hidden = false; });
    expect(await mode(page, 'edit').boundingBox(), `${width}px with 下載`).toEqual(before);
    await mode(page, 'edit').click();
  }
});
