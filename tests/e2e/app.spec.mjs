import { test, expect } from '@playwright/test';

const tools = ['organize','split','compress','size','crop','image','text','markdown','extractImages','metadata','watermark','pagenum'];
const dropZones = { organize:'drop', split:'splitDrop', compress:'cpDrop', size:'szDrop', crop:'cropDrop', image:'imgDrop', text:'textDrop', markdown:'mdDrop', extractImages:'exDrop', metadata:'metaDrop', watermark:'wmDrop', pagenum:'pnDrop' };
const viewports = [
  { name: 'desktop-wide', width: 1440, height: 900 },
  { name: 'laptop', width: 1280, height: 800 },
  { name: 'mobile-portrait', width: 390, height: 844 },
  { name: 'mobile-landscape', width: 844, height: 390 }
];

async function installSyntheticPdf(page) {
  await page.evaluate(() => {
    const bytes = new Uint8Array([37,80,68,70,45,49,46,55,10,37,226,227,207,211,10,49,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,67,97,116,97,108,111,103,47,80,97,103,101,115,32,50,32,48,32,82,62,62,101,110,100,111,98,106,10,50,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,80,97,103,101,115,47,67,111,117,110,116,32,49,47,75,105,100,115,91,51,32,48,32,82,93,62,62,101,110,100,111,98,106,10,51,32,48,32,111,98,106,10,60,60,47,84,121,112,101,47,80,97,103,101,47,80,97,114,101,110,116,32,50,32,48,32,82,47,77,101,100,105,97,66,111,120,91,48,32,48,32,49,32,49,93,62,62,101,110,100,111,98,106,10,116,114,97,105,108,101,10,60,60,47,82,111,111,116,32,49,32,48,32,82,62,62,10,37,37,69,79,70]);
    window.__syntheticPdf = new File([bytes], 'e2e.pdf', { type: 'application/pdf', lastModified: 1 });
  });
}

async function addOrganizerPdf(page) {
  await installSyntheticPdf(page);
  await page.evaluate(() => {
    const drop = document.querySelector('#drop');
    const dt = new DataTransfer();
    dt.items.add(window.__syntheticPdf);
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await expect.poll(() => page.locator('.page').count()).toBeGreaterThan(0);
}

async function addWatermarkPdf(page) {
  await installSyntheticPdf(page);
  await page.evaluate(() => {
    const drop = document.querySelector('#wmDrop');
    const dt = new DataTransfer();
    dt.items.add(window.__syntheticPdf);
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
  await expect(page.locator('#wmDrop')).toContainText('e2e.pdf');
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

test('watermark keeps the selected PDF after a controlled failure so it can be retried', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-tool="watermark"]').click();
  await addWatermarkPdf(page);

  await page.locator('#wmType').selectOption('image');
  await page.locator('#wmGo').click();

  await expect.poll(async () => page.locator('#wmGo').getAttribute('aria-busy')).not.toBe('true');
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
  await expect(page.locator('#wmDrop')).toContainText('e2e.pdf');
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

  await page.locator('#nupMode').selectOption('2');
  await page.locator('#nupOrientation').selectOption('landscape');
  await expect(page.locator('#nupMode')).toHaveValue('2');
  await expect(page.locator('#nupOrientation')).toHaveValue('landscape');

  await page.locator('#undo').click();
  await expect(page.locator('#nupMode')).toHaveValue('2');
  await page.locator('#redo').click();
  await expect(page.locator('#nupMode')).toHaveValue('2');

  await page.locator('#export').click();
  await expect(page.locator('#statusText')).toContainText('PDF 匯出完成');
  await expect(page.locator('#export')).not.toHaveAttribute('aria-busy', 'true');
});

test('N-up controls accept portrait and landscape selections', async ({ page }) => {
  await page.goto('/');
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
