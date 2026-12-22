import { test, expect } from '@playwright/test';

// Acceptance round 1 (#14): a plain embedded JPEG must come out, as the original file.

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
});

test('JPEG images come out byte-for-byte, other images as PNG, reused images once', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 120; canvas.height = 80;
    const g = canvas.getContext('2d');
    g.fillStyle = '#c33'; g.fillRect(0, 0, 120, 80); g.fillStyle = '#36c'; g.fillRect(60, 0, 60, 80);
    const blob = type => new Promise(r => canvas.toBlob(r, type, 0.9)).then(b => b.arrayBuffer()).then(b => new Uint8Array(b));
    const jpeg = await blob('image/jpeg'), png = await blob('image/png');
    const doc = await window.PDFLib.PDFDocument.create();
    const j = await doc.embedJpg(jpeg), p = await doc.embedPng(png);
    for (let i = 0; i < 2; i++) doc.addPage([400, 400]).drawImage(j, { x: 20, y: 200, width: 120, height: 80 }); // same JPEG twice
    doc.getPage(1).drawImage(p, { x: 20, y: 20, width: 120, height: 80 });
    const bytes = await doc.save();
    const { openPdf, closePdf } = await import('/js/core.js');
    const { collectImages } = await import('/js/extract-images.js');
    const pdf = await openPdf(bytes.slice());
    try {
      const files = await collectImages(bytes, pdf);
      const first = files.find(f => f.name.endsWith('.jpg'));
      const same = first && first.data.length === jpeg.length && first.data.every((v, i) => v === jpeg[i]);
      return { names: files.map(f => f.name), same };
    } finally { closePdf(pdf); }
  });
  expect(result).toEqual({ names: ['page-001-image-01.jpg', 'page-002-image-01.png'], same: true });
});

test('wrapped JPEGs: ASCII85 keeps the original, other wrappers fall back to decoded pixels', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 90; canvas.height = 60;
    const g = canvas.getContext('2d');
    g.fillStyle = '#2a7'; g.fillRect(0, 0, 90, 60);
    const jpeg = new Uint8Array(await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9)).then(b => b.arrayBuffer()));
    // ASCII85-encode (what ReportLab does).
    let a85 = '';
    for (let i = 0; i < jpeg.length; i += 4) {
      const chunk = jpeg.slice(i, i + 4), n = chunk.length, padded = new Uint8Array(4); padded.set(chunk);
      let v = ((padded[0] << 24) | (padded[1] << 16) | (padded[2] << 8) | padded[3]) >>> 0, digits = [];
      for (let k = 0; k < 5; k++) { digits.unshift(String.fromCharCode(33 + (v % 85))); v = Math.floor(v / 85); }
      a85 += digits.slice(0, n + 1).join('');
    }
    a85 += '~>';
    const { PDFDocument, PDFName } = window.PDFLib;
    const doc = await PDFDocument.create(), ctx = doc.context;
    const img = dict => ({ Type: 'XObject', Subtype: 'Image', Width: 90, Height: 60, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, ...dict });
    const wrapped = ctx.register(ctx.stream(a85, img({ Filter: ['ASCII85Decode', 'DCTDecode'] })));
    const flate = ctx.flateStream(jpeg, img({}));
    flate.dict.set(PDFName.of('Filter'), ctx.obj(['FlateDecode', 'DCTDecode']));
    const flateRef = ctx.register(flate);
    for (const [name, ref] of [['A', wrapped], ['B', flateRef]]) {
      const pg = doc.addPage([200, 200]);
      pg.node.setXObject(PDFName.of(name), ref);
      pg.pushOperators(window.PDFLib.pushGraphicsState(), window.PDFLib.concatTransformationMatrix(90, 0, 0, 60, 10, 10), window.PDFLib.drawObject(name), window.PDFLib.popGraphicsState());
    }
    const bytes = await doc.save();
    const { openPdf, closePdf } = await import('/js/core.js');
    const { collectImages } = await import('/js/extract-images.js');
    const pdf = await openPdf(bytes.slice());
    try {
      const files = await collectImages(bytes, pdf);
      const jpg = files.find(f => f.name.endsWith('.jpg')), png = files.find(f => f.name.endsWith('.png'));
      const bmp = png && await createImageBitmap(png.data);
      return { names: files.map(f => f.name), original: jpg && jpg.data.length === jpeg.length && jpg.data.every((v, i) => v === jpeg[i]), size: bmp && [bmp.width, bmp.height] };
    } finally { closePdf(pdf); }
  });
  expect(result).toEqual({ names: ['page-001-image-01.jpg', 'page-002-image-01.png'], original: true, size: [90, 60] });
});

test('decoded pixels without an ImageBitmap still become images (RGB and 1-bit)', async ({ page }) => {
  const pixels = await page.evaluate(async () => {
    const { toCanvas } = await import('/js/extract-images.js');
    const K = window.pdfjsLib.ImageKind;
    const rgb = toCanvas({ width: 2, height: 1, kind: K.RGB_24BPP, data: new Uint8Array([255, 0, 0, 0, 0, 255]) });
    const bw = toCanvas({ width: 2, height: 1, kind: K.GRAYSCALE_1BPP, data: new Uint8Array([0b10000000]) });
    const px = (c, x) => Array.from(c.getContext('2d').getImageData(x, 0, 1, 1).data);
    return [px(rgb, 0), px(rgb, 1), px(bw, 0), px(bw, 1)];
  });
  expect(pixels).toEqual([[255, 0, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255], [0, 0, 0, 255]]);
});

test('JPEGs that pdf.js decodes to a VideoFrame (WebCodecs) are not lost', async ({ page }) => {
  const size = await page.evaluate(async () => {
    if (typeof VideoFrame === 'undefined') return 'no-webcodecs';
    const { toCanvas } = await import('/js/extract-images.js');
    const src = document.createElement('canvas');
    src.width = 64; src.height = 40;
    src.getContext('2d').fillRect(0, 0, 64, 40);
    const frame = new VideoFrame(src, { timestamp: 0 });
    try { const c = toCanvas({ bitmap: frame }); return [c.width, c.height]; } finally { frame.close(); }
  });
  if (size !== 'no-webcodecs') expect(size).toEqual([64, 40]);
});
