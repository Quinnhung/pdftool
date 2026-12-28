import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { addPdf, dropFiles, JPX_QUADRANT, makePdfBytes, plainDownloads } from './helpers.mjs';
import { writeSiteFiles } from '../../scripts/site-files.mjs';
import { buildSite, serve } from './site.mjs';

// The site stored on the visitor's computer, and how it gets a new version (public/sw.js, js/update.js).
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')), NOW = `V${version}`, NEXT = 'V99.0.0';
let now, next, site;
test.beforeAll(async () => { test.setTimeout(120_000); now = await buildSite(NOW); next = await buildSite(NEXT); });
test.afterAll(() => { for (const dir of [now, next]) if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
test.beforeEach(async () => { site = await serve(now); });
test.afterEach(() => site.close());

const stored = (page, version = NOW) => expect.poll(() => page.evaluate(async version => {
  for (const name of await caches.keys()) if (name.startsWith(`qu-pdf-app-${version}-`)) return !!await (await caches.open(name)).match('./stored-files.json') && (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated';
  return false;
}, version), { timeout: 20_000 }).toBe(true);
async function firstVisit(page) {
  await plainDownloads(page);
  await page.goto(site.url);
  await page.locator('#drop').waitFor();
  await stored(page);
}
// The same page as an installed app: it does not ask the site for new versions.
const asApp = page => page.addInitScript(() => {
  const real = window.matchMedia.bind(window);
  window.matchMedia = query => (query.includes('display-mode: standalone') ? { matches: true, media: query, addEventListener() {}, removeEventListener() {} } : real(query));
});
// The app shows a PDF in 檢視 first.
async function openInApp(page, pages) {
  await dropFiles(page, [{ name: 'e2e.pdf', bytes: await makePdfBytes({ pages }) }]);
  await expect(page.locator('.vw-page')).toHaveCount(pages);
}
// The built files of a version, as they are below /assets/.
const built = dir => fs.readdirSync(`${dir}/assets`, { recursive: true }).map(String).filter(name => /\.\w+$/.test(name));
const one = (dir, name) => built(dir).find(file => new RegExp(`(^|/)${name}-[^/]+\\.js$`).test(file));
// The version a page runs, found without touching it; and the version that will answer the next one.
const scriptOf = dir => /assets\/[^"]*main-[^"]+\.js/.exec(fs.readFileSync(`${dir}/index.html`, 'utf8'))[0];
const runs = (page, dir) => expect.poll(() => page.locator('script[type="module"]').getAttribute('src').catch(() => ''), { timeout: 20_000 }).toBe(`./${scriptOf(dir)}`);
const answers = (page, version) => expect.poll(() => page.evaluate(async () => {
  const worker = (await navigator.serviceWorker.getRegistration()).active, { port1, port2 } = new MessageChannel();
  return new Promise(resolve => { port1.onmessage = event => resolve(event.data); worker.postMessage('version', [port2]); });
}), { timeout: 20_000 }).toBe(version);
const browserChecks = page => page.evaluate(() => navigator.serviceWorker.getRegistration().then(registration => registration.update()));
const running = async page => { await page.locator('#help').click(); const text = await page.locator('dialog[open] .about p').first().textContent(); await page.getByRole('button', { name: '知道了' }).click(); return text.split(' ').pop(); };
const button = page => page.locator('dialog[open] [data-update]');
const note = page => page.locator('dialog[open] [data-update-note]');
async function askForUpdate(page) { await page.locator('#help').click(); await expect(note(page)).toContainText('已經存到這台裝置'); await button(page).click(); }

test('opening asks the site for nothing but its version, so a check cannot get in the way', async ({ page }) => {
  await firstVisit(page);
  site.askForProof();
  site.requests();
  await page.goto(site.url);
  await addPdf(page, { pages: 3 });
  await page.waitForTimeout(1500);
  expect([...new Set(site.requests())].filter(url => url !== '/sw.js')).toEqual([]);
  // The guide too. Its short address and old links with a file name also work.
  for (const address of ['guide/', 'guide', 'guide/index.html#sign']) {
    await page.goto(site.url + address);
    await expect(page.locator('h1')).toHaveText('詳細說明');
  }
  expect([...new Set(site.requests())].filter(url => url !== '/sw.js')).toEqual([]);
});

test('a PDF opened from Windows arrives, also when the site wants a check and has a new version', async ({ page }) => {
  await asApp(page);
  await firstVisit(page);
  site.publish(next);
  site.askForProof();
  await page.addInitScript(bytes => {
    const file = { kind: 'file', name: '合約.pdf', getFile: async () => new File([new Uint8Array(bytes)], '合約.pdf', { type: 'application/pdf' }) };
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: consumer => consumer({ files: [file] }) } });
  }, await makePdfBytes({ pages: 2 }));
  await page.goto(site.url);
  await expect(page.locator('.vw-page')).toHaveCount(2);
  await expect(page.locator('#docTitle')).toHaveText('合約.pdf');
});

test('without a network everything is there: every file of the site, scans, comparing, the guide', async ({ page, context }) => {
  await firstVisit(page);
  await context.setOffline(true);
  await page.goto(site.url);
  const files = fs.readdirSync(now, { recursive: true }).map(String).filter(name => fs.statSync(`${now}/${name}`).isFile() && !/^(sw\.js|_headers|404\.html|test-plan\.html|\.vite.*)$|index\.html$|LICENSE|\.pdf$/.test(name));
  expect(files.length).toBeGreaterThan(200);
  expect(await page.evaluate(names => Promise.all(names.map(name => fetch(`./${name}`).then(r => (r.ok ? '' : name), () => name))).then(all => all.filter(Boolean)), files)).toEqual([]);
  // A scan in JPEG 2000: its decoder is a file that is loaded when it is needed. Without it the page would stay white.
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
  const scan = await page.evaluate(async b64 => {
    const L = window.PDFLib, doc = await L.PDFDocument.create(), pg = doc.addPage([200, 200]);
    const image = doc.context.register(doc.context.stream(Uint8Array.from(atob(b64), c => c.charCodeAt(0)), { Type: 'XObject', Subtype: 'Image', Width: 32, Height: 32, Filter: 'JPXDecode' }));
    pg.node.setXObject(L.PDFName.of('Im0'), image);
    pg.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(200, 0, 0, 200, 0, 0), L.drawObject('Im0'), L.popGraphicsState());
    return Array.from(await doc.save());
  }, JPX_QUADRANT);
  await dropFiles(page, [{ name: 'scan.pdf', bytes: scan }]);
  await expect(page.locator('.page')).toHaveCount(1);
  await page.locator('#modes [data-view="view"]').click();
  await expect.poll(() => page.evaluate(() => {
    const canvas = document.querySelector('.vw-page canvas');
    return canvas && [...canvas.getContext('2d').getImageData(canvas.width / 4, canvas.height / 4, 1, 1).data].slice(0, 3);
  })).toEqual([255, 0, 0]);
  const guide = await context.newPage();
  await guide.goto(`${site.url}guide/`);
  await expect(guide.locator('h1')).toHaveText('詳細說明');
  expect(await guide.evaluate(async () => { const all = [...document.images]; all.forEach(i => { i.loading = 'eager'; }); await Promise.all(all.map(i => i.decode())); return all.length; })).toBeGreaterThan(20);
});

test('a page nobody has used yet moves to a new version by itself; one in use stays', async ({ page }) => {
  await firstVisit(page);
  site.publish(next);
  site.requests();
  // In use: a click, and then a document, before the new version is there.
  await page.goto(site.url);
  await page.locator('#homeTitle').click();
  await addPdf(page, { pages: 2 });
  await stored(page, NEXT);
  await expect(page.locator('.page')).toHaveCount(2);
  // Only what changed was loaded again. The pages come with sw.js.
  const loaded = new Set(site.requests());
  expect(loaded.has(`/${scriptOf(next)}`)).toBe(true);
  expect([...loaded].filter(url => url.startsWith('/pdfjs/') || url.endsWith('.webp') || url.endsWith('/'))).toEqual([]);
  await page.locator('#help').click();
  await expect(note(page)).toContainText(`新版 ${NEXT} 已經下載好。存好手上的檔案`);
  await page.getByRole('button', { name: '知道了' }).click();
  await page.goto(site.url);
  expect(await running(page)).toBe(NEXT);
  // Not used: back to the other version, without a click.
  await page.goto('about:blank');
  site.publish(now);
  await page.goto(site.url);
  await runs(page, now);
  await expect(page.locator('#drop')).toBeVisible();
});

test('檢查更新 in the app: up to date, then a new version, and only when asked', async ({ page }) => {
  await asApp(page);
  await firstVisit(page);
  await askForUpdate(page);
  await expect(note(page)).toHaveText('已經是最新版。');
  site.publish(next);
  await button(page).click();
  await expect(note(page)).toHaveText(`新版 ${NEXT} 已經下載好。`, { timeout: 20_000 });
  await page.getByRole('button', { name: '換成新版' }).click();
  await expect(page.locator('#statusText')).toHaveText(`已經換成新版 ${NEXT}`);
  expect(await running(page)).toBe(NEXT);
});

test('the app, opened without a file and left alone, moves on when the browser finds a new version', async ({ page }) => {
  await asApp(page);
  await page.addInitScript(() => Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: consumer => consumer({ files: [] }) } }));
  await firstVisit(page);
  site.publish(next);
  await browserChecks(page);
  await expect(page.locator('#statusText')).toHaveText(`已經換成新版 ${NEXT}`, { timeout: 20_000 });
  // Not twice in a row, or a site that is just being updated could keep the page loading again and again.
  site.publish(now);
  await browserChecks(page);
  await answers(page, NOW);
  await page.waitForTimeout(800);
  await runs(page, next);
});

test('檢查更新 with a document open: the document stays, the next window has the new version', async ({ page, context }) => {
  await asApp(page);
  await firstVisit(page);
  await openInApp(page, 2);
  site.publish(next);
  await askForUpdate(page);
  await expect(note(page)).toContainText('關掉這個視窗再打開，就是新版', { timeout: 20_000 });
  // The longest message, and still nothing to scroll.
  expect(await page.locator('dialog[open]').evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: '知道了' }).click();
  await expect(page.locator('.vw-page')).toHaveCount(2);
  // Files of the version this window runs, which the site no longer has.
  const old = built(now).filter(name => /\.m?js$/.test(name) && !fs.existsSync(`${next}/assets/${name}`));
  expect(old.length).toBeGreaterThan(1);
  expect(await page.evaluate(names => Promise.all(names.map(async name => (await fetch(`./assets/${name}`)).headers.get('content-type'))), old)).toEqual(old.map(() => 'application/javascript'));
  const other = await context.newPage();
  await other.goto(site.url);
  await other.locator('#drop').waitFor();
  expect(await running(other)).toBe(NEXT);
});

test('檢查更新 when the site wants a check first: one window to confirm, then it goes on by itself', async ({ page }) => {
  await asApp(page);
  await firstVisit(page);
  await openInApp(page, 2);
  site.publish(next);
  site.askForProof();
  await askForUpdate(page);
  await expect(note(page)).toHaveText('網站要先確認你是真人，才能更新。');
  const [confirm] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: '打開網站' }).click()]);
  await expect(confirm).toHaveTitle('Just a moment...');
  await expect(note(page)).toContainText(`新版 ${NEXT} 已經下載好`, { timeout: 20_000 });
  await expect(page.locator('.vw-page')).toHaveCount(2);
  // The window has nothing left to do. Where the browser does not let it close, it says so.
  if (!confirm.isClosed()) await expect(confirm.locator('#statusText')).toHaveText('已經連上網站，可以關掉這個視窗。');
});

test('檢查更新 long after the last proof of being human: the files are let through, the pages come along with sw.js', async ({ page }) => {
  await asApp(page);
  await firstVisit(page);
  // One of the files was asked for too early, and the wrong answer is still kept somewhere on the way.
  site.publish(next, { [`/assets/${one(next, 'workspace')}`]: 'kept' });
  site.askForProof('pages');
  await askForUpdate(page);
  await expect(note(page)).toHaveText(`新版 ${NEXT} 已經下載好。`, { timeout: 20_000 });
  await page.getByRole('button', { name: '換成新版' }).click();
  await expect(page.locator('#statusText')).toHaveText(`已經換成新版 ${NEXT}`);
  expect(await running(page)).toBe(NEXT);
  await openInApp(page, 2);
  // The pages are the ones of the site, with the same security headers.
  for (const [address, file] of [['', 'index.html'], ['guide/', 'guide/index.html']]) {
    const answer = await page.evaluate(async url => { const r = await fetch(url); return [await r.text(), r.headers.get('content-security-policy')]; }, site.url + address);
    expect(answer).toEqual([fs.readFileSync(`${next}/${file}`, 'utf8'), /Content-Security-Policy: (.*)/.exec(fs.readFileSync(`${next}/_headers`, 'utf8'))[1]]);
  }
});

test('檢查更新 when some files are held back: it does not get stuck, and one window to confirm is enough', async ({ page }) => {
  // New headers belong to every file, so everything is loaded again, also what the site does not let through.
  const all = fs.mkdtempSync(path.join(os.tmpdir(), 'qu-pdf-site-'));
  fs.cpSync(next, all, { recursive: true });
  fs.writeFileSync(`${all}/_headers`, fs.readFileSync(`${all}/_headers`, 'utf8').replace('/*\n', '/*\n  X-Changed: yes\n'));
  fs.copyFileSync('public/sw.js', `${all}/sw.js`);
  writeSiteFiles(all, 'V99.1.0');
  await asApp(page);
  await firstVisit(page);
  // One file stays out of reach even then. The message names it, instead of asking to confirm again and again.
  site.publish(all, { '/pdfjs/cmaps/UniCNS-UCS2-H.bcmap': 'forbidden' });
  site.askForProof('pages');
  await askForUpdate(page);
  await expect(note(page)).toHaveText('網站要先確認你是真人，才能更新。', { timeout: 20_000 });
  await page.getByRole('button', { name: '打開網站' }).click();
  await expect(note(page)).toHaveText('新版沒有下載完成，現在的版本可以繼續用。（403 ./pdfjs/cmaps/UniCNS-UCS2-H.bcmap）', { timeout: 20_000 });
  site.publish(all);
  await page.getByRole('button', { name: '再試一次' }).click();
  await expect(note(page)).toHaveText('新版 V99.1.0 已經下載好。', { timeout: 20_000 });
  fs.rmSync(all, { recursive: true });
});

test('檢查更新 without a network, and when the new version is only half there', async ({ page, context }) => {
  await asApp(page);
  await firstVisit(page);
  await askForUpdate(page);
  await expect(note(page)).toHaveText('已經是最新版。');
  await context.setOffline(true);
  await button(page).click();
  await expect(note(page)).toContainText('現在連不上網站');
  await context.setOffline(false);
  site.publish(now, { '/sw.js': 'error' });
  await button(page).click();
  await expect(note(page)).toContainText('現在連不上網站');
  // One file is not there yet.
  const late = one(next, 'app');
  site.publish(next, { [`/assets/${late}`]: 'missing' });
  site.requests();
  await button(page).click();
  await expect(note(page)).toHaveText(`新版沒有下載完成，現在的版本可以繼續用。（404 ./assets/${late}）`, { timeout: 20_000 });
  expect(await page.locator('dialog[open]').evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(0);
  await page.reload();
  expect(await running(page)).toBe(NOW);
  // Complete now. What was loaded the first time is not loaded again.
  site.publish(next);
  const before = site.requests();
  await askForUpdate(page);
  await expect(note(page)).toHaveText(`新版 ${NEXT} 已經下載好。`, { timeout: 20_000 });
  expect(site.requests().filter(url => before.includes(url) && !url.includes(late) && url !== '/sw.js')).toEqual([]);
});

test('a damaged copy is noticed at the start, and loaded again without asking', async ({ page, context }) => {
  await firstVisit(page);
  await page.evaluate(async () => {
    const store = await caches.open((await caches.keys())[0]), app = (await store.keys()).find(request => /\/app-[^/]+\.js$/.test(request.url));
    await store.put(app, new Response('damaged(', { headers: { 'Content-Type': 'text/javascript' } }));
  });
  // A window of its own that does not use what this one still has in memory. This one stays open.
  const other = await context.newPage(), devtools = await context.newCDPSession(other), errors = [];
  other.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await devtools.send('Network.enable');
  await devtools.send('Network.setCacheDisabled', { cacheDisabled: true });
  await other.goto(site.url);
  await expect(other.locator('#drop')).toBeVisible({ timeout: 20_000 });
  expect(errors.join()).toContain('初始化失敗');
  await stored(other);
  site.askForProof();
  await other.goto(site.url);
  await expect(other.locator('#drop')).toBeVisible();
});

test('a wrong copy that is kept on the way does not stop the program from starting', async ({ page }) => {
  // What people saw after V4.10.2: the start page in place of a script, every time.
  site.publish(now, { [`/assets/${one(now, 'app')}`]: 'kept', [`/assets/${one(now, 'workspace')}`]: 'kept' });
  await plainDownloads(page);
  await page.goto(site.url);
  await expect(page.locator('#drop')).toBeVisible({ timeout: 20_000 });
  await stored(page);
  await addPdf(page, { pages: 2 });
});

test('a file that is not there: one try without asking, then a message, and 重新載入 works once it is there', async ({ page }) => {
  site.publish(now, { [`/assets/${one(now, 'app')}`]: 'missing' });
  await plainDownloads(page);
  await page.goto(site.url);
  await expect(page.locator('.boot-error')).toContainText('工作台載入失敗', { timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(site.requests().filter(url => /^\/(\?online)?$/.test(url))).toEqual(['/', '/?online']);
  site.publish(now);
  await page.getByRole('button', { name: '重新載入' }).click();
  await expect(page.locator('#drop')).toBeVisible({ timeout: 20_000 });
  await addPdf(page, { pages: 1 });
});

test('an address that does not exist says so, and no answer is to be kept for long', async ({ page }) => {
  const file = await page.request.get(`${site.url}assets/v2/nothing.js`);
  expect([file.status(), file.headers()['cache-control']]).toEqual([404, 'public, max-age=0, must-revalidate']);
  expect((await page.goto(`${site.url}nothing/here`)).status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('找不到這一頁');
  await page.getByRole('link', { name: '回到 PDF 工作台' }).click();
  await expect(page.locator('#drop')).toBeVisible();
});
