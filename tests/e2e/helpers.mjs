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
