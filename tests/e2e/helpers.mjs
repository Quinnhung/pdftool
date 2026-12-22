import zlib from 'node:zlib';
import { expect } from '@playwright/test';
import pdfLib from 'pdf-lib';

const { PDFDocument, StandardFonts } = pdfLib;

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

// A structurally valid A4 PDF. The previous hand-written bytes had no xref
// table, so PDF.js rejected them with "Invalid PDF structure".
export async function makePdfBytes({ pages = 2, withImage = false } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const image = withImage ? await doc.embedPng(makePngBytes()) : null;
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`E2E page ${i}`, { x: 72, y: 760, size: 24, font });
    if (image) page.drawImage(image, { x: 72, y: 520, width: 192, height: 144 });
  }
  return Array.from(await doc.save());
}

// Tools are lazy-loaded, so wait for the tool's drop zone before using it.
export async function openTool(page, tool, dropSelector) {
  await page.locator(`[data-tool="${tool}"]`).click();
  await page.locator(dropSelector).waitFor();
}

export async function dropFile(page, selector, { name, type = 'application/pdf', bytes }) {
  await page.locator(selector).waitFor();
  await page.evaluate(({ selector, name, type, bytes }) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(bytes)], name, { type, lastModified: 1 }));
    document.querySelector(selector).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, { selector, name, type, bytes });
}

// The watermark tool parses the PDF asynchronously; wait until it reports the file.
export async function addWatermarkPdf(page, name = 'e2e.pdf') {
  await dropFile(page, '#wmDrop', { name, bytes: await makePdfBytes({ pages: 1 }) });
  await expect(page.locator('#wmDrop')).toHaveClass(/has-file/);
  await expect(page.locator('#wmFile')).toContainText(name);
}

// On narrow screens the Organizer N-up settings sit behind a toggle.
export async function openNupControls(page) {
  await page.locator('#nupControls').waitFor({ state: 'attached' });
  const toggle = page.locator('#nupToggle');
  if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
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
