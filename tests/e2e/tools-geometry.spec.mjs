import { test, expect } from '@playwright/test';
import { installHelpers } from './helpers.mjs';

// Every tool is checked against PDF.js: what a viewer shows on the source page (its /Rotate
// and CropBox included) must come out in the right place on the output page.

async function openApp(page) {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
  await page.evaluate(installHelpers);
}

const SOURCES = [0, 90, 180, 270].flatMap(rotate => [{ rotate, crop: null }, { rotate, crop: [30, 60, 540, 760] }]);

test('page size fits rotated and cropped pages the way viewers show them', async ({ page }) => {
  await openApp(page);
  const failures = await page.evaluate(async sources => {
    const t = window.__t, failures = [];
    const { buildSizedPdf } = await import('/js/size.js');
    for (const s of sources) for (const paper of ['A4', 'A5']) for (const mode of ['contain', 'cover']) {
      const src = await t.markerPdf(s), ref = await t.markers(src);
      const got = await t.markers(await buildSizedPdf(new Uint8Array(src), { paper, mode }));
      const label = JSON.stringify({ ...s, paper, mode });
      const [W, H] = paper === 'A4' ? [595.28, 841.89] : [419.53, 595.28];
      if (Math.abs(got.width - W) > 0.5 || Math.abs(got.height - H) > 0.5 || got.rotate !== 0) failures.push(`${label}: page ${got.width}×${got.height} /Rotate ${got.rotate}`);
      const scale = mode === 'cover' ? Math.max(W / ref.width, H / ref.height) : Math.min(W / ref.width, H / ref.height);
      const ox = (W - ref.width * scale) / 2, oy = (H - ref.height * scale) / 2;
      for (const [name, [fx, fy]] of Object.entries(ref.pos)) {
        const want = [(ox + fx * ref.width * scale) / W, (oy + fy * ref.height * scale) / H];
        if (want.some(v => v < 0.02 || v > 0.98)) continue; // cut off in cover mode
        const have = got.pos[name];
        if (!have) failures.push(`${label}: "${name}" missing`);
        else if (Math.abs(have[0] - want[0]) > 0.01 || Math.abs(have[1] - want[1]) > 0.01) failures.push(`${label}: "${name}" at ${have.map(v => v.toFixed(3))}, expected ${want.map(v => v.toFixed(3))}`);
      }
    }
    return failures;
  }, SOURCES);
  expect(failures).toEqual([]);
});

test('crop cuts the rectangle the user drew on rotated and cropped pages', async ({ page }) => {
  await openApp(page);
  const failures = await page.evaluate(async sources => {
    const t = window.__t, failures = [];
    const { buildCroppedPdf } = await import('/js/crop.js');
    for (const s of sources) {
      const src = await t.markerPdf(s), ref = await t.markers(src);
      const rect = { x: 15, y: 25, w: ref.width - 40, h: ref.height - 60 };
      const got = await t.markers(await buildCroppedPdf(new Uint8Array(src), [{ index: 0, rect }]));
      const label = JSON.stringify(s);
      if (Math.abs(got.width - rect.w) > 0.5 || Math.abs(got.height - rect.h) > 0.5) failures.push(`${label}: size ${got.width}×${got.height}, expected ${rect.w}×${rect.h}`);
      for (const [name, [fx, fy]] of Object.entries(ref.pos)) {
        const want = [(fx * ref.width - rect.x) / rect.w, (fy * ref.height - rect.y) / rect.h], have = got.pos[name];
        if (want.some(v => v < 0 || v > 1)) continue; // outside the drawn rectangle
        if (!have) failures.push(`${label}: "${name}" missing`);
        else if (Math.abs(have[0] - want[0]) > 0.01 || Math.abs(have[1] - want[1]) > 0.01) failures.push(`${label}: "${name}" at ${have.map(v => v.toFixed(3))}, expected ${want.map(v => v.toFixed(3))}`);
      }
    }
    return failures;
  }, SOURCES);
  expect(failures).toEqual([]);
});

test('watermark placement lands where the preview shows it, at any angle, on rotated pages', async ({ page }) => {
  await openApp(page);
  const failures = await page.evaluate(async sources => {
    const t = window.__t, failures = [];
    const { pageFrame, placeOnPage } = await import('/js/pdf-geometry.js');
    const { PDFDocument, degrees, rgb } = window.PDFLib;
    const w = 200, h = 40;
    for (const s of sources) for (const angle of [0, 30, 90, 315]) {
      const doc = await PDFDocument.load(new Uint8Array(await t.markerPdf(s)));
      const p = doc.getPage(0), frame = pageFrame(p);
      const cx = frame.width * 0.6, cy = frame.height * 0.7;
      const at = placeOnPage(frame, cx, cy, w, h, angle);
      p.drawRectangle({ x: at.x, y: at.y, width: w, height: h, rotate: degrees(at.rotate), color: rgb(0, 0, 1) });
      const bytes = await doc.save();
      // Sample along the box's own axes, rotated clockwise on screen.
      const r = angle * Math.PI / 180, along = (u, v) => [cx + u * Math.cos(r) - v * Math.sin(r), cy + u * Math.sin(r) + v * Math.cos(r)];
      const pts = { center: along(0, 0), longAxis: along(w * 0.4, 0), otherEnd: along(-w * 0.4, 0), outside: along(0, h * 1.5) };
      const pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
      const pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 1, rotation: pg.rotate });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      await pdf.destroy();
      const blue = ([x, y]) => { const [rr, g, b] = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data; return b > 200 && rr < 60 && g < 60; };
      const label = JSON.stringify({ ...s, angle });
      for (const [name, pt] of Object.entries(pts)) if (blue(pt) !== (name !== 'outside')) failures.push(`${label}: ${name} ${blue(pt) ? 'covered' : 'not covered'}`);
    }
    return failures;
  }, SOURCES);
  expect(failures).toEqual([]);
});

test('page numbers sit upright at the chosen position on rotated and cropped pages', async ({ page }) => {
  await openApp(page);
  const failures = await page.evaluate(async sources => {
    const t = window.__t, failures = [];
    const { addPageNumbers, labelPosition } = await import('/js/pagenum.js');
    const font = await (await window.PDFLib.PDFDocument.create()).embedFont(window.PDFLib.StandardFonts.Helvetica);
    for (const s of sources) for (const pos of ['bottom-center', 'top-left', 'bottom-right']) {
      const out = await addPageNumbers(new Uint8Array(await t.markerPdf(s)), { start: 7, size: 12, fmt: 'page', pos });
      const pdf = await window.pdfjsLib.getDocument({ data: out }).promise;
      const pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 1, rotation: pg.rotate });
      const item = (await pg.getTextContent()).items.find(i => i.str === 'Page 7');
      await pdf.destroy();
      const label = JSON.stringify({ ...s, pos });
      if (!item) { failures.push(`${label}: label missing`); continue; }
      const m = window.pdfjsLib.Util.transform(vp.transform, item.transform);
      const want = labelPosition(pos, vp.width, vp.height, font.widthOfTextAtSize('Page 7', 12), 12);
      if (!(m[0] > 0 && Math.abs(m[1]) < 0.01)) failures.push(`${label}: text not upright (${m.slice(0, 4).map(v => v.toFixed(2))})`);
      if (Math.abs(m[4] - want.x) > 1 || Math.abs(m[5] - want.y) > 1) failures.push(`${label}: at ${m[4].toFixed(1)},${m[5].toFixed(1)}, expected ${want.x.toFixed(1)},${want.y.toFixed(1)}`);
    }
    return failures;
  }, SOURCES);
  expect(failures).toEqual([]);
});

test('compress keeps each page the size and orientation viewers show', async ({ page }) => {
  await openApp(page);
  const failures = await page.evaluate(async sources => {
    const t = window.__t, failures = [];
    const { buildCompressedPdf } = await import('/js/compress.js');
    for (const s of sources) {
      const src = await t.markerPdf(s), ref = await t.markers(src), refRed = await t.redQuadrants(src);
      const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(src) }).promise;
      const out = await buildCompressedPdf(doc, { quality: 0.8, dpi: 72 });
      await doc.destroy();
      const got = await t.markers(out), red = await t.redQuadrants(out), label = JSON.stringify(s);
      if (Math.abs(got.width - ref.width) > 0.5 || Math.abs(got.height - ref.height) > 0.5 || got.rotate !== 0) failures.push(`${label}: ${got.width}×${got.height} /Rotate ${got.rotate}, expected ${ref.width}×${ref.height}`);
      if (red.join() !== refRed.join()) failures.push(`${label}: red ${red}, expected ${refRed}`);
    }
    return failures;
  }, SOURCES);
  expect(failures).toEqual([]);
});

test('metadata cleaning also removes XMP and page metadata', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const { PDFDocument, PDFName } = window.PDFLib;
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.setTitle('Secret title'); doc.setAuthor('Someone'); doc.setCreator('Tool X');
    const xmp = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Someone</dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
    const stream = doc.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' });
    doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream));
    doc.getPage(0).node.set(PDFName.of('Metadata'), doc.context.register(doc.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' })));
    const { cleanMetadata } = await import('/js/metadata.js');
    const { bytes, removed } = await cleanMetadata(await doc.save());
    const pdf = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise;
    const meta = await pdf.getMetadata();
    await pdf.destroy();
    const text = new TextDecoder('latin1').decode(bytes);
    return { removed, title: meta.info.Title || '', author: meta.info.Author || '', xmp: Boolean(meta.metadata), leaked: text.includes('Someone') || text.includes('Secret title') };
  });
  expect(result.removed).toEqual(expect.arrayContaining(['Title', 'Author', 'XMP', '頁面資料 1 筆']));
  expect(result).toMatchObject({ title: '', author: '', xmp: false, leaked: false });
});

test('text extraction keeps lines and word spacing', async ({ page }) => {
  await openApp(page);
  const pages = await page.evaluate(async () => {
    const { PDFDocument, StandardFonts } = window.PDFLib;
    const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
    const p = doc.addPage();
    p.drawText('First line here', { x: 50, y: 700, size: 14, font });
    p.drawText('Second', { x: 50, y: 680, size: 14, font });
    p.drawText('line', { x: 110, y: 680, size: 14, font });
    const { pdfText } = await import('/js/text-extract.js');
    const pdf = await window.pdfjsLib.getDocument({ data: await doc.save() }).promise;
    try { return await pdfText(pdf); } finally { await pdf.destroy(); }
  });
  expect(pages).toEqual(['First line here\nSecond line']);
});

test('the busy lock holds until the tool finishes, not at the first status message', async ({ page }) => {
  await openApp(page);
  const states = await page.evaluate(async () => {
    const { bindActionState, toast } = await import('/js/core.js');
    const button = document.createElement('button');
    button.textContent = '輸出';
    document.body.append(button);
    let release, calls = 0;
    button.onclick = () => { calls++; return new Promise(r => { release = r; }); };
    bindActionState(button);
    const busy = () => button.getAttribute('aria-busy') === 'true' && button.disabled;
    button.click();
    const afterClick = busy();
    toast('處理中 1/3…');
    await new Promise(r => setTimeout(r, 50));
    const afterToast = busy();
    button.click(); // ignored while busy
    release();
    await new Promise(r => setTimeout(r, 0));
    const afterDone = busy();
    button.remove();
    return { afterClick, afterToast, afterDone, calls, label: button.textContent };
  });
  expect(states).toEqual({ afterClick: true, afterToast: true, afterDone: false, calls: 1, label: '輸出' });
});
