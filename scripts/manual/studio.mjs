// Taking pictures of the app: opens it, hands it files, and works out where the numbered rings go.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

export async function openStudio() {
  const server = await createServer({ server: { port: 5199, strictPort: true, hmr: false }, logLevel: 'error' });
  await server.listen();
  // CHROMIUM: path of a browser to use instead of the one Playwright downloads. LANGUAGE: dates the way they are written in Taiwan.
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--lang=zh-TW'], env: { ...process.env, LANGUAGE: 'zh_TW' } });
  const desk = await browser.newPage();
  await desk.setContent('<!doctype html><title>desk</title>');
  return { browser, desk, url: 'http://localhost:5199/', async close() { await browser.close(); await server.close(); } };
}

// The app in a window of the given size. `ready`: wait until the engines are there.
export async function openApp(studio, { width = 1240, height = 800, phone = false, scale = 2, url = studio.url } = {}) {
  const context = await studio.browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone, locale: 'zh-TW', reducedMotion: 'reduce', colorScheme: 'light' });
  const page = await context.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  // The short messages that come and go would only cover something.
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>#status:not(.toast-error){display:none!important}</style>')));
  await page.goto(url);
  await page.waitForFunction(() => window.PDFLib && window.pdfjsLib);
  return page;
}

export async function drop(page, ...files) {
  await page.evaluate(files => {
    const data = new DataTransfer();
    for (const f of files) data.items.add(new File([Uint8Array.from(atob(f.data), c => c.charCodeAt(0))], f.name, { type: f.type, lastModified: 1 }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, files.map(f => ({ name: f.name, type: f.type || 'application/pdf', data: f.bytes.toString('base64') })));
}
export const choose = (page, name, value) => page.locator(`label:has(> input[name="${name}"][value="${value}"])`).click();
export const settle = (page, ms = 700) => page.waitForTimeout(ms);

const boxOf = async (page, target) => {
  if (Array.isArray(target)) return target;                       // [x, y, width, height]
  const b = await (typeof target === 'string' ? page.locator(target).first() : target.first()).boundingBox();
  if (!b) throw new Error(`Not on screen: ${target}`);
  return [b.x, b.y, b.width, b.height];
};
// Where a ring goes: a part of the box it points at, and how far from there (corners: half on the box).
const SPOT = { tl: [0, 0, -6, -6], t: [.5, 0, 0, -19], tr: [1, 0, 6, -6], l: [0, .5, -19, 0], c: [.5, .5, 0, 0], r: [1, .5, 19, 0], bl: [0, 1, -6, 6], b: [.5, 1, 0, 19], br: [1, 1, 6, 6] };

// → { bytes (webp), w, h, rings } in CSS pixels. The rings are not drawn on the picture: the guide and
// the manual put them on top, so that they stay the same size however small the picture is shown.
// clip: what to show (a selector, several, or a box), with `pad` around it. marks: [target, spot, dx, dy].
export async function take(studio, page, { clip = null, pad = 16, marks = [], quality = .9 } = {}) {
  const size = page.viewportSize(), scale = await page.evaluate(() => devicePixelRatio);
  let area = [0, 0, size.width, size.height];
  if (clip) {
    const plain = Array.isArray(clip) && typeof clip[0] === 'number', all = plain ? [clip] : await Promise.all([].concat(clip).map(c => boxOf(page, c))), p = plain ? 0 : pad;
    const l = Math.max(0, Math.min(...all.map(b => b[0])) - p), t = Math.max(0, Math.min(...all.map(b => b[1])) - p);
    area = [l, t, Math.min(size.width, Math.max(...all.map(b => b[0] + b[2])) + p) - l, Math.min(size.height, Math.max(...all.map(b => b[1] + b[3])) + p) - t].map(Math.round);
  }
  const [left, top, w, h] = area, rings = [], inside = (v, max) => Math.round(Math.max(15, Math.min(max - 15, v)));
  for (const mark of marks) {
    if (!mark) { rings.push(null); continue; }              // no ring for this number
    const [target, spot = 'tl', dx = 0, dy = 0] = mark;
    const b = await boxOf(page, target), [fx, fy, ox, oy] = SPOT[spot];
    rings.push([inside(b[0] + b[2] * fx + ox + dx - left, w), inside(b[1] + b[3] * fy + oy + dy - top, h)]);
  }
  const png = await page.screenshot({ clip: { x: left, y: top, width: w, height: h } });
  const data = await studio.desk.evaluate(async ({ png, w, h, quality }) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(image, 0, 0);
    return c.toDataURL('image/webp', quality).split(',')[1];
  }, { png: png.toString('base64'), w: w * scale, h: h * scale, quality });
  return { bytes: Buffer.from(data, 'base64'), w, h, rings };
}
