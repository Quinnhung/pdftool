import zlib from 'node:zlib';
import { expect } from '@playwright/test';
import JSZip from 'jszip';
import pdfLib from 'pdf-lib';

const { PDFDocument, PDFName, StandardFonts, degrees } = pdfLib;

// 1×1 PNG used by the watermark image tests.
export const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

// A JPEG 2000 image, as many scanners write: 32 × 32 with the top-left quarter red.
export const JPX_QUADRANT = 'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAIAAAACAAAwcHAAAAAAAPY29scgEAAAAAABAAAAHwanAyY/9P/1EALwAAAAAAIAAAACAAAAAAAAAAAAAAACAAAAAgAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAABaQAB/5PPtAQAx9QEBy/H1AQHL4DPwAp+AFH4AYADGQMZBf9/z8AKfgBR+AGAAxkDGQX/f4DPwBp+ANB9QKAHoIji+F8HdT4cNpMJaJ4pv8/AGn4A0H1AoAegiOL4Xwd1Phw2kwlonim/gM/ALn4BcPtBwBcR/stoj5nz2M2XDGbHQsIbkl8YbmsWA90tGnHPz8AufgFw+0HAFxH+y2iPmfPYzZcMZsdCwhuSXxhuaxYD3S0acc+Az8A+fgHQ+0IAIW0ChEUmMQzFpfOQKgi/AMrSWYPPmE4PJfxFzo4k3VBZcj+y08/APn4B0PtCACFtAoRFJjEMxaXzkCoIvwDK0lmDz5hODyX8Rc6OJN1QWXI/stOAz8AyfgGwfUCAgv4OwmKOvAgNUmsXgv3voEJeuefD2wfSj4L/RF/PwDJ+AbB9QICC/g7CYo68CA1SaxeC/e+gQl6558PbB9KPgv9EX//Z';

// Small RGB gradient PNG, generated here so no binary fixture has to be committed.
export function makePngBytes(width = 32, height = 24) {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * stride + 1 + x * 3;
      raw[i] = Math.round((x * 255) / width);
      raw[i + 1] = Math.round((y * 255) / height);
      raw[i + 2] = 160;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// One-colour PNG (e.g. a watermark that is easy to find on a rendered page).
export function makeSolidPng(width, height, [r, g, b]) {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set([r, g, b], y * stride + 1 + x * 3);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

// A structurally valid PDF (A4 unless `sizes` says otherwise). The previous hand-written bytes
// had no xref table, so PDF.js rejected them with "Invalid PDF structure".
export async function makePdfBytes({ pages = 2, withImage = false, rotate = 0, sizes = null, title = '', author = '' } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const image = withImage ? await doc.embedPng(makePngBytes()) : null;
  for (let i = 1; i <= pages; i++) {
    const [w, h] = sizes?.[i - 1] ?? [595.28, 841.89];
    const page = doc.addPage([w, h]);
    page.drawText(`E2E page ${i}`, { x: 40, y: h - 60, size: 24, font });
    if (image) page.drawImage(image, { x: 40, y: h - 260, width: 192, height: 144 });
    if (rotate) page.setRotation(degrees(rotate));
  }
  if (title) doc.setTitle(title);
  if (author) doc.setAuthor(author);
  return Array.from(await doc.save());
}

// The home screen (#drop) appears first; the PDF engines load in the background shortly after.
// `picker`: keep the browser's 另存新檔 window (a real one cannot be operated from a test).
export const plainDownloads = page => page.addInitScript(() => { delete window.showSaveFilePicker; });
export async function openApp(page, { engine = true, picker = false } = {}) {
  if (!picker) await plainDownloads(page);
  await page.goto('/');
  await page.locator('#drop').waitFor();
  if (engine) await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
}

// Files can be dropped anywhere on the page.
export async function dropFiles(page, files) {
  await page.locator('#app > *').first().waitFor();
  await page.evaluate(files => {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(new File([new Uint8Array(f.bytes)], f.name, { type: f.type, lastModified: 1 }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, files.map(f => ({ name: f.name, type: f.type ?? 'application/pdf', bytes: Array.from(f.bytes) })));
}
export const dropFile = (page, _where, file) => dropFiles(page, [file]);

export async function addPdf(page, options = {}) {
  const { name = 'e2e.pdf', ...pdf } = options, pages = pdf.pages ?? 2;
  const before = await page.locator('.page').count();
  await dropFiles(page, [{ name, bytes: await makePdfBytes({ ...pdf, pages }) }]);
  await expect(page.locator('.page')).toHaveCount(before + pages);
}

// On phones and tablets 加工 and 輸出 open as a sheet from the bar; on wide screens they are always shown.
export async function openPanel(page, which) {
  const panel = page.locator(which === 'ops' ? '#opsPanel' : '#outPanel');
  if (await panel.isVisible()) return;
  await closePanel(page);
  await page.locator(which === 'ops' ? '#sheetOps' : '#sheetOut').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(panel).toBeVisible();
}
export async function closePanel(page) {
  const sheet = page.locator('#sheet');
  if (!(await sheet.isVisible())) return;
  await sheet.locator('.sheet-done').click();
  await expect(sheet).toBeHidden();
}

// Radio buttons are styled labels: click the label that wraps the input.
const OUTPUT_CHOICES = new Set(['fmt', 'layout', 'size', 'imgFmt', 'textFmt']);
export async function choose(page, name, value, root = page) {
  if (root === page && OUTPUT_CHOICES.has(name)) await openPanel(page, 'out');
  await root.locator(`label:has(> input[name="${name}"][value="${value}"])`).click();
}

export async function addOp(page, type) {
  await openPanel(page, 'ops');
  await page.locator('#addOp').click();
  await page.locator(`[data-add="${type}"]`).click();
  if (type !== 'meta') await expect(page.locator('#pvCanvas[data-page]')).toBeAttached();
}
export async function closeEditor(page, button = '#opDone') {
  await page.locator(button).click();
  await expect(page.locator('dialog.editor')).toHaveCount(0);
}

export async function exportFile(page) {
  await closePanel(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  await expect(page.locator('#export')).not.toHaveAttribute('aria-busy', 'true');
  return { name: download.suggestedFilename(), bytes };
}

export async function zipFiles(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const out = {};
  for (const entry of Object.values(zip.files)) if (!entry.dir) out[entry.name] = await entry.async('nodebuffer');
  return out;
}

// A PDF with an outline (with a child entry) and links: on page 1 to page 4 and to a website.
// Page n has the word `Target n` at the given place, where the outline leads.
export async function makeLinkedPdf({ pages: count = 5, rotate = 0, secret = '', label = 'Part' } = {}) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), ctx = doc.context, pages = [];
  const { PDFString, PDFHexString } = pdfLib;
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Target ${i}`, { x: 100, y: 500, size: 20, font });
    if (secret && i === 4) page.drawText(secret, { x: 60, y: 300, size: 14, font });
    if (rotate) page.setRotation(degrees(rotate));
    pages.push(page);
  }
  const link = (rect, extra) => ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...extra }));
  pages[0].node.set(PDFName.of('Annots'), ctx.obj([
    link([100, 495, 200, 520], { Dest: [pages[Math.min(4, count) - 1].ref, 'XYZ', 100, 520, null] }),
    link([100, 400, 200, 420], { A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/rules') } })
  ]));
  const root = ctx.nextRef(), a = ctx.nextRef(), child = ctx.nextRef(), b = ctx.nextRef(), dest = n => [pages[n - 1].ref, 'XYZ', 100, 520, null];
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: a, Last: b, Count: 3 }));
  ctx.assign(a, ctx.obj({ Title: PDFHexString.fromText(`${label} 一`), Parent: root, Next: b, First: child, Last: child, Count: 1, Dest: dest(1) }));
  ctx.assign(child, ctx.obj({ Title: PDFHexString.fromText('小節'), Parent: a, Dest: dest(3) }));
  ctx.assign(b, ctx.obj({ Title: PDFHexString.fromText(`${label} 二`), Parent: root, Prev: a, Dest: dest(count) }));
  doc.catalog.set(PDFName.of('Outlines'), root);
  return Array.from(await doc.save());
}

// Page count, sizes as shown (rounded), /Rotate, document information and image XObjects per page.
export async function pdfInfo(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const images = page => {
    const xobjects = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), pdfLib.PDFDict);
    if (!xobjects) return 0;
    return xobjects.keys().filter(key => xobjects.lookup(key)?.dict?.get(PDFName.of('Subtype'))?.toString() === '/Image').length;
  };
  return {
    pages: doc.getPageCount(),
    sizes: doc.getPages().map(p => { const { width, height } = p.getSize(); return [Math.round(width), Math.round(height)]; }),
    rotations: doc.getPages().map(p => p.getRotation().angle),
    images: doc.getPages().map(images),
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    creator: doc.getCreator() ?? ''
  };
}

// PDF.js-oracle helpers, run inside the page with page.evaluate(installHelpers).
export function installHelpers() {
  const CYCLE = ['TL', 'TR', 'BR', 'BL'];
  // pdf.js 6 frees documents through the loading task.
  const tasks = new WeakMap();
  const open = async bytes => { const task = window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) }); const doc = await task.promise; tasks.set(doc, task); return doc; };
  const close = doc => tasks.get(doc)?.destroy();
  window.__t = {
    open,
    close,
    ROTATIONS: [0, 90, 180, 270],
    MIRRORS: ['none', 'horizontal', 'vertical', 'both'],
    file: (bytes, name = 'src.pdf', type = 'application/pdf') => new File([new Uint8Array(bytes)], name, { type, lastModified: 1 }),
    mirrorPoint([x, y], mirror) {
      return [mirror === 'horizontal' || mirror === 'both' ? 1 - x : x, mirror === 'vertical' || mirror === 'both' ? 1 - y : y];
    },
    corner(corner, rotation, mirror) {
      let c = CYCLE[(CYCLE.indexOf(corner) + rotation / 90) % 4];
      if (mirror === 'horizontal' || mirror === 'both') c = { TL: 'TR', TR: 'TL', BR: 'BL', BL: 'BR' }[c];
      if (mirror === 'vertical' || mirror === 'both') c = { TL: 'BL', BL: 'TL', TR: 'BR', BR: 'TR' }[c];
      return c;
    },
    // A4 page: red top-left quadrant plus three text markers, then crop box and /Rotate.
    async markerPdf({ rotate = 0, crop = null, labels = null, pages = 1 } = {}) {
      const { PDFDocument, StandardFonts, degrees, rgb } = window.PDFLib;
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      for (let i = 1; i <= pages; i++) {
        const page = doc.addPage([595.28, 841.89]);
        page.drawRectangle({ x: 0, y: 420.95, width: 297.64, height: 420.94, color: rgb(1, 0, 0) });
        if (labels) page.drawText(labels[i - 1], { x: 60, y: 760, size: 18, font });
        else {
          page.drawText('TOPLEFT', { x: 60, y: 760, size: 18, font });
          page.drawText('BOTTOMRIGHT', { x: 400, y: 90, size: 18, font });
          page.drawText('CENTER', { x: 270, y: 420, size: 18, font });
        }
        if (crop) page.setCropBox(...crop);
        page.setRotation(degrees(rotate));
      }
      return Array.from(await doc.save());
    },
    // Where each text marker appears on screen, as fractions of the visible page.
    async markers(bytes, pageNumber = 1, rotation) {
      const doc = await open(bytes);
      try {
        const page = await doc.getPage(pageNumber);
        const vp = page.getViewport({ scale: 1, rotation: rotation ?? page.rotate });
        const { items } = await page.getTextContent();
        const pos = {};
        for (const item of items) {
          if (!item.str.trim()) continue;
          const point = [item.transform[4], item.transform[5]];
          window.pdfjsLib.Util.applyTransform(point, vp.transform); // pdf.js 6 transforms in place
          const [x, y] = point;
          pos[item.str] = [x / vp.width, y / vp.height];
        }
        return { pos, width: vp.width, height: vp.height, rotate: page.rotate, pages: doc.numPages };
      } finally {
        await close(doc);
      }
    },
    // Which quadrants of the rendered page are red.
    async redQuadrants(bytes, rotation) {
      const doc = await open(bytes);
      try {
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 0.5, rotation: rotation ?? page.rotate });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const red = (fx, fy) => {
          const [r, g, b] = ctx.getImageData(Math.floor(canvas.width * fx), Math.floor(canvas.height * fy), 1, 1).data;
          return r > 200 && g < 90 && b < 90;
        };
        return Object.entries({ TL: [0.25, 0.25], TR: [0.75, 0.25], BR: [0.75, 0.75], BL: [0.25, 0.75] }).filter(([, p]) => red(...p)).map(([k]) => k);
      } finally {
        await close(doc);
      }
    },
    // Colour of one point of a page as viewers show it (fractions of the visible page).
    async pixel(bytes, pageNumber, fx, fy) {
      const doc = await open(bytes);
      try {
        const page = await doc.getPage(pageNumber);
        const vp = page.getViewport({ scale: 0.5, rotation: page.rotate });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        return Array.from(ctx.getImageData(Math.floor(canvas.width * fx), Math.floor(canvas.height * fy), 1, 1).data.slice(0, 3));
      } finally {
        await close(doc);
      }
    },
    async texts(bytes) {
      const doc = await open(bytes);
      try {
        const out = [];
        for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map(item => item.str).filter(s => s.trim()));
        return out;
      } finally {
        await close(doc);
      }
    },
    async quadrantPng() {
      const canvas = document.createElement('canvas');
      canvas.width = 60;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 60, 40);
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, 30, 20);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }
  };
}
