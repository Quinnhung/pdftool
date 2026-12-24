import { test, expect } from '@playwright/test';

// pdf.js 6 loads image decoders (wasm), CJK CMaps and standard fonts from URLs at run time.
// These tests open documents through the app's own openPdf() so a missing or blocked asset fails here.

const JPX_QUADRANT = 'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAIAAAACAAAwcHAAAAAAAPY29scgEAAAAAABAAAAHwanAyY/9P/1EALwAAAAAAIAAAACAAAAAAAAAAAAAAACAAAAAgAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAABaQAB/5PPtAQAx9QEBy/H1AQHL4DPwAp+AFH4AYADGQMZBf9/z8AKfgBR+AGAAxkDGQX/f4DPwBp+ANB9QKAHoIji+F8HdT4cNpMJaJ4pv8/AGn4A0H1AoAegiOL4Xwd1Phw2kwlonim/gM/ALn4BcPtBwBcR/stoj5nz2M2XDGbHQsIbkl8YbmsWA90tGnHPz8AufgFw+0HAFxH+y2iPmfPYzZcMZsdCwhuSXxhuaxYD3S0acc+Az8A+fgHQ+0IAIW0ChEUmMQzFpfOQKgi/AMrSWYPPmE4PJfxFzo4k3VBZcj+y08/APn4B0PtCACFtAoRFJjEMxaXzkCoIvwDK0lmDz5hODyX8Rc6OJN1QWXI/stOAz8AyfgGwfUCAgv4OwmKOvAgNUmsXgv3voEJeuefD2wfSj4L/RF/PwDJ+AbB9QICC/g7CYo68CA1SaxeC/e+gQl6558PbB9KPgv9EX//Z';

async function openApp(page) {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
}

test('JPEG 2000 images (common in scanned PDFs) render', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async b64 => {
    const { PDFDocument, PDFName } = window.PDFLib;
    const jpx = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const doc = await PDFDocument.create();
    const pg = doc.addPage([200, 200]);
    const image = doc.context.register(doc.context.stream(jpx, { Type: 'XObject', Subtype: 'Image', Width: 32, Height: 32, Filter: 'JPXDecode' }));
    pg.node.setXObject(PDFName.of('Im0'), image);
    pg.pushOperators(window.PDFLib.pushGraphicsState(), window.PDFLib.concatTransformationMatrix(200, 0, 0, 200, 0, 0), window.PDFLib.drawObject('Im0'), window.PDFLib.popGraphicsState());
    const { openPdf, closePdf } = await import('/js/core.js');
    const pdf = await openPdf(await doc.save());
    try {
      const p = await pdf.getPage(1), vp = p.getViewport({ scale: 1 });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      await p.render({ canvasContext: ctx, viewport: vp }).promise;
      const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
      return { topLeft: at(50, 50), bottomRight: at(150, 150) };
    } finally { closePdf(pdf); }
  }, JPX_QUADRANT);
  expect(result.topLeft[0]).toBeGreaterThan(200);
  expect(result.topLeft[1]).toBeLessThan(60);
  expect(result.bottomRight).toEqual([255, 255, 255]);
});

// Black-and-white scans: 64 × 64 with the top-left quarter black, as CCITT group 4 and as JBIG2
// (a generic region coded with MMR, which is group 4 again inside JBIG2 segments).
const G4_QUADRANT = 'JqDV///////////////4/////4AIAIA=';
const JBIG2_QUADRANT = 'AAAAADAAAQAAABMAAABAAAAAQAAAAAAAAAAAAAAAAAAAAScAAQAAACkAAABAAAAAQAAAAAAAAAAAAAEmoNX///////////////j/////gAgAgA==';
for (const [kind, b64, filter] of [
  ['CCITT group 4', G4_QUADRANT, { Filter: 'CCITTFaxDecode', DecodeParms: { K: -1, Columns: 64, Rows: 64, BlackIs1: false } }],
  ['JBIG2', JBIG2_QUADRANT, { Filter: 'JBIG2Decode' }]
]) {
  test(`${kind} black-and-white scans render`, async ({ page }) => {
    await openApp(page);
    const result = await page.evaluate(async ([b64, filter]) => {
      const L = window.PDFLib, data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const doc = await L.PDFDocument.create(), pg = doc.addPage([200, 200]);
      const image = doc.context.register(doc.context.stream(data, { Type: 'XObject', Subtype: 'Image', Width: 64, Height: 64, ColorSpace: 'DeviceGray', BitsPerComponent: 1, ...filter }));
      pg.node.setXObject(L.PDFName.of('Im0'), image);
      pg.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(200, 0, 0, 200, 0, 0), L.drawObject('Im0'), L.popGraphicsState());
      const { openPdf, closePdf } = await import('/js/core.js');
      const pdf = await openPdf(await doc.save());
      try {
        const p = await pdf.getPage(1), vp = p.getViewport({ scale: 1 });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width; canvas.height = vp.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        await p.render({ canvasContext: ctx, viewport: vp }).promise;
        const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
        return { topLeft: at(50, 50), topRight: at(150, 50), bottomRight: at(150, 150) };
      } finally { closePdf(pdf); }
    }, [b64, filter]);
    expect(result.topLeft).toEqual([0, 0, 0]);
    expect(result.topRight).toEqual([255, 255, 255]);
    expect(result.bottomRight).toEqual([255, 255, 255]);
  });
}

test('Chinese text in a non-embedded CNS font is extracted (needs the CJK CMaps)', async ({ page }) => {
  await openApp(page);
  const text = await page.evaluate(async () => {
    const { PDFDocument, PDFName, PDFString } = window.PDFLib;
    const doc = await PDFDocument.create();
    const ctx = doc.context;
    const cid = ctx.obj({ Type: 'Font', Subtype: 'CIDFontType0', BaseFont: 'MSung-Light', CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('CNS1'), Supplement: 0 }, FontDescriptor: ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'MSung-Light', Flags: 6, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 880, Descent: -120, CapHeight: 880, StemV: 93 })) });
    const font = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'MSung-Light-UniCNS-UCS2-H', Encoding: 'UniCNS-UCS2-H', DescendantFonts: [ctx.register(cid)] }));
    const pg = doc.addPage([300, 200]);
    pg.node.setFontDictionary(PDFName.of('F1'), font);
    const content = ctx.stream('BT /F1 24 Tf 20 100 Td <74B058838A189304> Tj ET');
    pg.node.set(PDFName.of('Contents'), ctx.register(content));
    const { openPdf, closePdf } = await import('/js/core.js');
    const { pdfText } = await import('/js/text-extract.js');
    const pdf = await openPdf(await doc.save({ useObjectStreams: false }));
    try { return (await pdfText(pdf))[0]; } finally { closePdf(pdf); }
  });
  expect(text).toBe('環境記錄');
});
