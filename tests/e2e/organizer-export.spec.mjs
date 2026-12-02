import { test, expect } from '@playwright/test';
import { dropFile, makePngBytes } from './helpers.mjs';

// The export is checked against PDF.js: wherever PDF.js shows a marker on the source page
// (with the page's /Rotate plus the user's rotation, then mirrored), the exported page must
// show the same marker in the same place.

async function openOrganizer(page) {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
  await page.evaluate(installHelpers);
}

// Runs inside the page.
function installHelpers() {
  const CYCLE = ['TL', 'TR', 'BR', 'BL'];
  const open = bytes => window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  window.__t = {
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
          const [x, y] = window.pdfjsLib.Util.applyTransform([item.transform[4], item.transform[5]], vp.transform);
          pos[item.str] = [x / vp.width, y / vp.height];
        }
        return { pos, width: vp.width, height: vp.height, rotate: page.rotate, pages: doc.numPages };
      } finally {
        await doc.destroy();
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
        await doc.destroy();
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

test('1-up export keeps text and page size and matches PDF.js for every /Rotate, rotation, mirror and Rotate mode', async ({ page }) => {
  test.setTimeout(120_000);
  await openOrganizer(page);
  const failures = await page.evaluate(async () => {
    const t = window.__t, failures = [];
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const cases = [];
    for (const srcRot of t.ROTATIONS) for (const userRot of t.ROTATIONS) for (const mirror of t.MIRRORS) for (const normalize of [true, false]) cases.push({ srcRot, userRot, mirror, normalize, crop: null });
    for (const srcRot of t.ROTATIONS) for (const userRot of [0, 90]) for (const mirror of ['none', 'horizontal']) for (const normalize of [true, false]) cases.push({ srcRot, userRot, mirror, normalize, crop: [30, 60, 540, 760] });
    const sources = new Map();
    for (const c of cases) {
      const key = `${c.srcRot}|${c.crop}`;
      if (!sources.has(key)) sources.set(key, await t.markerPdf({ rotate: c.srcRot, crop: c.crop }));
      const src = sources.get(key);
      const ref = await t.markers(src, 1, (c.srcRot + c.userRot) % 360);
      const { bytes, rasterPages } = await buildOrganizerPdf({ pages: [{ file: t.file(src), sourceIndex: 0, rotation: c.userRot, mirror: c.mirror }], normalize: c.normalize });
      const got = await t.markers(bytes);
      const label = JSON.stringify(c);
      if (rasterPages) failures.push(`${label}: unexpectedly rasterised`);
      if (Math.abs(got.width - ref.width) > 0.5 || Math.abs(got.height - ref.height) > 0.5) failures.push(`${label}: size ${got.width}×${got.height}, expected ${ref.width}×${ref.height}`);
      const wantRotate = c.normalize ? 0 : (c.srcRot + c.userRot) % 360;
      if (got.rotate !== wantRotate) failures.push(`${label}: /Rotate ${got.rotate}, expected ${wantRotate}`);
      for (const [name, point] of Object.entries(ref.pos)) {
        const want = t.mirrorPoint(point, c.mirror), have = got.pos[name];
        if (!have) failures.push(`${label}: text "${name}" missing`);
        else if (Math.abs(have[0] - want[0]) > 0.01 || Math.abs(have[1] - want[1]) > 0.01) failures.push(`${label}: "${name}" at ${have.map(v => v.toFixed(3))}, expected ${want.map(v => v.toFixed(3))}`);
      }
    }
    return { failures, cases: cases.length };
  });
  expect(failures.cases).toBe(160);
  expect(failures.failures).toEqual([]);
});

test('2-up and 4-up place pages in reading order and auto-pick the better sheet orientation', async ({ page }) => {
  await openOrganizer(page);
  const result = await page.evaluate(async () => {
    const t = window.__t;
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const src = await t.markerPdf({ pages: 5, labels: ['P1', 'P2', 'P3', 'P4', 'P5'] });
    const file = t.file(src);
    const pages = [0, 1, 2, 3, 4].map(i => ({ file, sourceIndex: i, rotation: i === 1 ? 90 : 0, mirror: 'none' }));
    const summary = async (mode) => {
      const { bytes, sheet } = await buildOrganizerPdf({ pages, mode, orientation: 'auto' });
      const first = await t.markers(bytes, 1), out = { sheet, pages: first.pages, size: [Math.round(first.width), Math.round(first.height)], pos: {} };
      for (let n = 1; n <= first.pages; n++) Object.assign(out.pos, Object.fromEntries(Object.entries((await t.markers(bytes, n)).pos).map(([k, v]) => [k, [n, ...v.map(x => (x < 0.5 ? 'low' : 'high'))]])));
      return out;
    };
    return { two: await summary(2), four: await summary(4) };
  });
  // Each label sits near the top-left of its source page; P2 is turned 90° (its corner moves to the top-right of its cell).
  expect(result.two).toEqual({ sheet: 'landscape', pages: 3, size: [842, 595], pos: { P1: [1, 'low', 'low'], P2: [1, 'high', 'low'], P3: [2, 'low', 'low'], P4: [2, 'high', 'low'], P5: [3, 'low', 'low'] } });
  expect(result.four).toEqual({ sheet: 'portrait', pages: 2, size: [595, 842], pos: { P1: [1, 'low', 'low'], P2: [1, 'high', 'low'], P3: [1, 'low', 'high'], P4: [1, 'high', 'high'], P5: [2, 'low', 'low'] } });
});

test('image pages and the raster fallback follow the same rotation and mirror rules', async ({ page }) => {
  test.setTimeout(120_000);
  await openOrganizer(page);
  const failures = await page.evaluate(async () => {
    const t = window.__t, failures = [];
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const png = await t.quadrantPng();
    for (const rotation of t.ROTATIONS) for (const mirror of t.MIRRORS) for (const normalize of [true, false]) {
      const { bytes } = await buildOrganizerPdf({ pages: [{ file: t.file(png, 'q.png', 'image/png'), sourceIndex: 0, rotation, mirror }], normalize });
      const want = [t.corner('TL', rotation, mirror)], have = await t.redQuadrants(bytes);
      const size = await t.markers(bytes), wantSize = rotation % 180 ? [40, 60] : [60, 40];
      if (JSON.stringify(have) !== JSON.stringify(want)) failures.push(`image r=${rotation} ${mirror} normalize=${normalize}: red at ${have}, expected ${want}`);
      if (Math.round(size.width) !== wantSize[0] || Math.round(size.height) !== wantSize[1]) failures.push(`image r=${rotation} ${mirror}: size ${size.width}×${size.height}`);
    }
    for (const srcRot of t.ROTATIONS) {
      const src = await t.markerPdf({ rotate: srcRot });
      for (const userRot of [0, 90]) for (const mirror of t.MIRRORS) {
        const ref = await t.markers(src, 1, (srcRot + userRot) % 360);
        const refRed = await t.redQuadrants(src, (srcRot + userRot) % 360);
        const { bytes, rasterPages } = await buildOrganizerPdf({ pages: [{ file: t.file(src), sourceIndex: 0, rotation: userRot, mirror }], forceRaster: true });
        const have = await t.redQuadrants(bytes), size = await t.markers(bytes);
        const want = refRed.map(c => t.corner(c, 0, mirror));
        const label = `raster src=${srcRot} user=${userRot} ${mirror}`;
        if (rasterPages !== 1) failures.push(`${label}: rasterPages=${rasterPages}`);
        if (JSON.stringify(have) !== JSON.stringify(want)) failures.push(`${label}: red at ${have}, expected ${want}`);
        if (Math.abs(size.width - ref.width) > 0.5 || Math.abs(size.height - ref.height) > 0.5) failures.push(`${label}: size ${size.width}×${size.height}, expected ${ref.width}×${ref.height}`);
      }
    }
    return failures;
  });
  expect(failures).toEqual([]);
});

test('Organizer thumbnails show the PDF page /Rotate and the rotation of image pages', async ({ page }) => {
  await openOrganizer(page);
  const rotated = await page.evaluate(async () => {
    const { PDFDocument, degrees } = window.PDFLib;
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]).setRotation(degrees(90));
    return Array.from(await doc.save());
  });
  await dropFile(page, '#drop', { name: 'rotated.pdf', bytes: rotated });
  await expect(page.locator('.page')).toHaveCount(1);
  const size = index => page.locator('.page canvas').nth(index).evaluate(c => [c.width, c.height]);
  await expect.poll(async () => { const [w, h] = await size(0); return h !== 150 && w > h; }).toBe(true);

  await dropFile(page, '#drop', { name: 'wide.png', type: 'image/png', bytes: Array.from(makePngBytes(32, 24)) });
  await expect(page.locator('.page')).toHaveCount(2);
  await page.locator('.page').nth(1).click();
  await page.locator('#rot').click();
  await expect(page.locator('.page').nth(1)).toContainText('90°');
  await expect.poll(async () => { const [w, h] = await size(1); return w === 24 && h === 32; }).toBe(true);
});
