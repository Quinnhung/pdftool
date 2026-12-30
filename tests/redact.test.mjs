import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import pdfLib from 'pdf-lib';
import { setUpPage } from './canvas-page.mjs';

// 遮蔽, checked on the finished downloads. All data is made up.
const { createCanvas, loadImage } = await setUpPage();
const { runExport, processPages } = await import('../js/pipeline.js');
const { drawMarks, fieldMode } = await import('../js/forms.js');
const { newOp } = await import('../js/ops.js');
const { uncoveredCopies, withoutHidden } = await import('../js/redact.js');
const { namesIn } = await import('../js/redact-pdf.js');
const { outputNotes } = await import('../js/panel-output.js');
const { PDFDocument, PDFName, PDFString, PDFHexString, PDFDict, PDFArray, PDFRawStream, PDFRef, StandardFonts, decodePDFRawStream, degrees } = pdfLib;

const SECRET = 'SECRET-A123456789', name = s => PDFName.of(s);

// ---------- made-up files ----------
let seq = 0;
const asFile = (bytes, type = 'application/pdf', as = 'made.pdf') => new File([bytes], as, { type, lastModified: ++seq });

// Four pages that share one list of fonts and pictures, as many programs write them. Page 1 holds the
// secret in every place a page can; pages 2–4 have text of their own.
async function secretPdf({ rotate = 0 } = {}) {
  const pdf = await PDFDocument.create(), ctx = pdf.context, font = await pdf.embedFont(StandardFonts.Helvetica), text = s => PDFHexString.fromText(s);
  const pages = Array.from({ length: 4 }, () => pdf.addPage([400, 500]));
  const form = pdf.getForm();
  const id = form.createTextField('person.id'), other = form.createTextField('note');
  id.setText(SECRET); other.setText('KEEP-FIELD');
  id.addToPage(pages[0], { x: 40, y: 300, width: 200, height: 24 }); id.addToPage(pages[2], { x: 40, y: 300, width: 200, height: 24 });
  other.addToPage(pages[1], { x: 40, y: 300, width: 200, height: 24 });
  id.acroField.dict.set(name('DV'), text(SECRET));
  form.updateFieldAppearances(font);
  // A picture and a drawing that only page 1 shows, in the list of all pages.
  const photo = ctx.register(ctx.stream(Buffer.concat([Buffer.from(SECRET), Buffer.alloc(3 * 20 * 20 - SECRET.length, 90)]), { Type: 'XObject', Subtype: 'Image', Width: 20, Height: 20, ColorSpace: 'DeviceRGB', BitsPerComponent: 8 }));
  const drawing = ctx.register(ctx.stream(`BT /F1 12 Tf 10 10 Td (${SECRET}) Tj ET`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 30], Resources: { Font: { F1: font.ref } } }));
  const shared = ctx.register(ctx.stream('0.5 g 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10], PieceInfo: { Maker: { Private: text(SECRET) } } }));
  const resources = ctx.register(ctx.obj({ Font: { F1: font.ref }, XObject: { Photo: photo, Drawing: drawing, Shared: shared }, ExtGState: {} }));
  pages.forEach((page, i) => {
    const lines = i ? `BT /F1 14 Tf 40 440 Td (PUBLIC-${i + 1}) Tj ET q 1 0 0 1 300 40 cm /Shared Do Q`
      : `BT /F1 14 Tf 40 440 Td (${SECRET}) Tj 0 -40 Td (OPEN-1) Tj ET q 60 0 0 60 40 200 cm /Photo Do Q q 1 0 0 1 40 150 cm /Drawing Do Q`;
    page.node.set(name('Resources'), resources);
    page.node.set(name('Contents'), ctx.register(ctx.flateStream(lines)));
    if (rotate) page.setRotation(degrees(rotate));
  });
  const annot = (page, o) => page.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', ...o })));
  annot(pages[0], { Subtype: 'Link', Rect: [40, 430, 200, 455], A: { S: 'URI', URI: PDFString.of(`https://example.com/${SECRET}`) } });
  annot(pages[0], { Subtype: 'Text', Rect: [300, 430, 320, 450], Contents: text(SECRET) });
  annot(pages[1], { Subtype: 'Link', Rect: [40, 430, 200, 455], A: { S: 'URI', URI: PDFString.of('https://example.com/keep') } });
  annot(pages[1], { Subtype: 'Link', Rect: [40, 400, 200, 420], Dest: [pages[0].ref, 'Fit'] });
  // An answer to a mark of page 1, and actions that lead to the field itself.
  annot(pages[1], { Subtype: 'Text', Rect: [300, 430, 320, 450], Contents: text('ANSWER'), IRT: pages[0].node.Annots().get(2), P: pages[1].ref });
  annot(pages[1], { Subtype: 'Link', Rect: [40, 380, 200, 395], A: { S: 'ResetForm', Fields: [id.ref] } });
  other.acroField.dict.set(name('AA'), ctx.obj({ C: { S: 'SubmitForm', Fields: [id.ref] } }));
  // Outline, document information, XMP, tagged text.
  const root = ctx.nextRef(), entry = ctx.register(ctx.obj({ Title: text(SECRET), Parent: root, Dest: [pages[1].ref, 'Fit'] }));
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: entry, Last: entry, Count: 1 }));
  pdf.catalog.set(name('Outlines'), root);
  pdf.setTitle(SECRET); pdf.setAuthor(SECRET);
  pdf.catalog.set(name('Metadata'), ctx.register(ctx.stream(`<x>${SECRET}</x>`, { Type: 'Metadata', Subtype: 'XML' })));
  const tag = ctx.register(ctx.obj({ Type: 'StructElem', S: 'P', Pg: pages[0].ref, ActualText: text(SECRET) }));
  pdf.catalog.set(name('StructTreeRoot'), ctx.register(ctx.obj({ Type: 'StructTreeRoot', K: [tag] })));
  return asFile(await pdf.save({ updateFieldAppearances: false }));
}

let ids = 0;
const pagesOf = (file, count = 4) => Array.from({ length: count }, (_, i) => ({ id: `p${++ids}`, file, sourceIndex: i, rotation: 0, mirror: 'none', keep: true }));
// Boxes over what page 1 of secretPdf shows, in points of the page as it stands in the file.
const box = (x, y, w, h) => ({ id: `b${++ids}`, type: 'redact', m: [1, 0, 0, 1, 0, 0], rect: [x, y, w, h] });
const cover = () => [box(36, 432, 170, 22), box(36, 296, 210, 32), box(36, 146, 220, 118), box(296, 426, 30, 30)];
const doc = (pages, as = 'made') => [{ name: as, pages }];
const output = more => ({ fmt: 'pdf', size: 'orig', layout: 1, orientation: 'auto', gap: 8, margin: 12, normalize: true, photoPage: 'fit', photoSize: 'orig', photoStrip: true, imgFmt: 'png', imgDpi: 144, textFmt: 'txt', splitMethod: 'every', splitN: 2, ...more });
const bytesOf = async r => new Uint8Array(await r.blob.arrayBuffer());

// ---------- looking for the secret ----------
// The file and everything in it: each stream unpacked, each string and name as text.
async function everything(bytes) {
  const parts = [Buffer.from(bytes)], pdf = await PDFDocument.load(bytes, { updateMetadata: false }), seen = new Set();
  const read = o => {
    if (!o || seen.has(o)) return;
    seen.add(o);
    if (o instanceof PDFString || o instanceof PDFHexString) { parts.push(Buffer.from(o.decodeText()), Buffer.from(o.asBytes())); return; }
    if (o instanceof PDFName) { parts.push(Buffer.from(o.asString())); return; }
    if (o instanceof PDFArray) { o.asArray().forEach(read); return; }
    if (o instanceof PDFDict) { for (const [k, v] of o.entries()) { read(k); read(v); } return; }
    if (o instanceof PDFRawStream) {
      read(o.dict); parts.push(Buffer.from(o.contents));
      try { parts.push(Buffer.from(decodePDFRawStream(o).decode())); } catch { /* a JPEG */ }
    }
  };
  for (const [, o] of pdf.context.enumerateIndirectObjects()) read(o);
  return parts;
}
const utf16 = s => Buffer.from([...s].flatMap(c => [0, c.charCodeAt(0)]));
function forms(secret) {
  const plain = Buffer.from(secret), wide = utf16(secret), hex = b => [b.toString('hex'), b.toString('hex').toUpperCase()].map(h => Buffer.from(h));
  return [plain, wide, Buffer.from(secret, 'utf16le'), ...hex(plain), ...hex(wide), Buffer.from(plain.toString('base64').slice(0, 20))];
}
async function holds(bytes, secret = SECRET) {
  const parts = await everything(bytes);
  return forms(secret).some(f => parts.some(p => p.includes(f)));
}
async function read(bytes, fn) {
  const task = pdfjsLib.getDocument({ data: bytes.slice() }), pdf = await task.promise;
  try { return await fn(pdf); } finally { await task.destroy(); }
}
const pageInfo = bytes => read(bytes, async pdf => {
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i), marks = await page.getAnnotations();
    out.push({ text: (await page.getTextContent()).items.map(t => t.str).join(''), marks: marks.map(m => m.subtype), values: marks.filter(m => m.fieldName).map(m => [m.fieldName, m.fieldValue]), urls: marks.filter(m => m.url).map(m => m.url) });
  }
  return out;
});
async function picture(bytes, index = 0, scale = 2) {
  return read(bytes, async pdf => {
    const page = await pdf.getPage(index + 1), vp = page.getViewport({ scale }), c = createCanvas(Math.round(vp.width), Math.round(vp.height));
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c;
  });
}
// All pixels of a rectangle [x, y, w, h] are black (up to `slack` of 255, for JPEG).
function allBlack(c, [x, y, w, h], slack = 0) {
  const { data } = c.getContext('2d').getImageData(Math.ceil(x), Math.ceil(y), Math.floor(w), Math.floor(h));
  for (let i = 0; i < data.length; i += 4) if (data[i] > slack || data[i + 1] > slack || data[i + 2] > slack) return false;
  return data.length > 0;
}

test('the made-up file does hold the secret in every place, so the other tests mean something', async () => {
  const file = await secretPdf(), bytes = new Uint8Array(await file.arrayBuffer()), info = await pageInfo(bytes);
  assert.ok(await holds(bytes));
  assert.match(info[0].text, /SECRET-A123456789/);
  assert.deepEqual(info[2].values, [['person.id', SECRET]]);
  // Without a box the download is as before: text, outline, fields and links are kept.
  const plain = await runExport(doc(pagesOf(file)), output(), {});
  assert.ok(await holds(await bytesOf(plain)));
  assert.match((await pageInfo(await bytesOf(plain)))[0].text, /SECRET/);
});

async function redacted(more = {}, { rotate, change = p => p, ops = {} } = {}) {
  const pages = pagesOf(await secretPdf({ rotate }));
  pages[0].notes = cover();
  return runExport(doc(change(pages)), output(more), ops);
}

test('PDF: nothing of the secret is left, other pages keep text, links and fields', async () => {
  const result = await redacted(), bytes = await bytesOf(result), info = await pageInfo(bytes);
  assert.equal(await holds(bytes), false);
  assert.deepEqual([info[0].text, info[0].marks], ['', []]);
  assert.deepEqual(info.slice(1).map(p => p.text.match(/PUBLIC-\d/)?.[0]), ['PUBLIC-2', 'PUBLIC-3', 'PUBLIC-4']);
  assert.deepEqual(info[1].values, [['note', 'KEEP-FIELD']]);
  assert.deepEqual(info[2].values, [['person.id', '']]);
  assert.ok(info[1].urls.includes('https://example.com/keep'));
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  assert.equal(pdf.catalog.has(name('Outlines')), false);
  assert.equal(pdf.catalog.has(name('Metadata')), false);
  assert.equal(pdf.getTitle(), undefined);
  assert.ok(result.notes.includes('已遮蔽 1 頁。傳出去之前，請打開下載的檔案逐頁看過'));
});

test('a page with a black box is one picture: there is no black shape to select or take away', async () => {
  const drawn = await read(await bytesOf(await redacted()), async pdf => (await (await pdf.getPage(1)).getOperatorList()).fnArray), { OPS } = pdfjsLib;
  assert.equal(drawn.filter(f => f === OPS.paintImageXObject).length, 1);
  assert.deepEqual(drawn.filter(f => ![OPS.paintImageXObject, OPS.save, OPS.restore, OPS.transform, OPS.dependency].includes(f)), []);
});

test('printing (檢視): the black is in the drawn page, and the same field on another page is empty', async () => {
  const pages = pagesOf(await secretPdf()); pages[0].notes = cover();
  const shown = await withoutHidden(pages), file = new Uint8Array(await pages[0].file.arrayBuffer());
  // As js/viewer.js prints: the page and its marks on one canvas.
  const print = index => read(file, async pdf => {
    const page = await pdf.getPage(index + 1), vp = page.getViewport({ scale: 2 }), c = createCanvas(800, 1000), g = c.getContext('2d'), mode = fieldMode(shown[index]);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1000);
    await page.render({ canvasContext: g, viewport: vp, ...mode }).promise;
    await drawMarks(g, shown[index], vp.transform, mode);
    return c;
  });
  const first = await print(0), third = await print(2);
  for (const { rect: [x, y, w, h] } of cover()) assert.ok(allBlack(first, [x * 2, (500 - y - h) * 2, w * 2, h * 2]));
  assert.ok(third.getContext('2d').getImageData(44 * 2, (500 - 320) * 2, 180 * 2, 16 * 2).data.every((v, i) => i % 4 === 3 || v > 200));
});

test('what stands beside the boxes is still shown, and the boxes are solid black', async () => {
  const bytes = await bytesOf(await redacted()), c = await picture(bytes, 0, 4);
  for (const { rect: [x, y, w, h] } of cover()) assert.ok(allBlack(c, [(x - 1) * 4, (500 - y - h - 1) * 4, (w + 2) * 4, (h + 2) * 4]), `box at ${x}, ${y}`);
  // OPEN-1 at 40, 400.
  const { data } = c.getContext('2d').getImageData(40 * 4, (500 - 412) * 4, 50 * 4, 14 * 4);
  assert.ok(data.some((v, i) => i % 4 === 0 && v < 100) && data.some((v, i) => i % 4 === 0 && v > 200));
});

for (const [label, more, options] of [
  ['多頁一張', { layout: 4 }], ['平衡', { size: 'mid' }], ['最小', { size: 'min' }],
  ['旋轉', {}, { change: ps => { ps.forEach(p => { p.rotation = 90; }); return ps; } }],
  ['鏡像', {}, { change: ps => { ps.forEach(p => { p.mirror = 'horizontal'; }); return ps; } }],
  ['檔案本身有旋轉', {}, { rotate: 270 }], ['保留原方向', { normalize: false }, { rotate: 90 }],
  ['加工', {}, { ops: { pagenum: newOp('pagenum'), watermark: newOp('watermark'), size: newOp('size'), crop: newOp('crop') } }]
]) test(`PDF（${label}）: nothing of the secret is left`, async () => {
  const bytes = await bytesOf(await redacted(more, options));
  assert.equal(await holds(bytes), false);
  const info = await pageInfo(bytes);
  if (!more.layout) assert.equal(info[0].marks.length, 0);
  assert.doesNotMatch(info.map(p => p.text).join(), /SECRET|OPEN-1/);
});

test('拆分: every part is clean, also the ones without a black box', async () => {
  const zip = await JSZip.loadAsync(await bytesOf(await redacted({ fmt: 'split', splitN: 1 }))), parts = await Promise.all(Object.values(zip.files).map(f => f.async('uint8array')));
  assert.equal(parts.length, 4);
  for (const p of parts) {
    assert.equal(await holds(p), false);
    const pdf = await PDFDocument.load(p, { updateMetadata: false });
    assert.equal(pdf.catalog.has(name('Outlines')), false); assert.equal(pdf.getAuthor(), undefined);
  }
  assert.match((await pageInfo(parts[1]))[0].text, /PUBLIC-2/);
});

test('圖片, 抓文字 and 內嵌圖片', async () => {
  const images = await JSZip.loadAsync(await bytesOf(await redacted({ fmt: 'image' }))), first = await loadImage(await images.file('made_p001.png').async('nodebuffer')), c = createCanvas(first.width, first.height);
  c.getContext('2d').drawImage(first, 0, 0);
  for (const { rect: [x, y, w, h] } of cover()) assert.ok(allBlack(c, [x * 2, (500 - y - h) * 2, w * 2, h * 2]));
  // The field on another page is empty there too.
  const emptied = await loadImage(await images.file('made_p003.png').async('nodebuffer')), d = createCanvas(emptied.width, emptied.height);
  d.getContext('2d').drawImage(emptied, 0, 0);
  const { data } = d.getContext('2d').getImageData(44 * 2, (500 - 320) * 2, 180 * 2, 16 * 2);
  assert.ok(data.every((v, i) => i % 4 === 3 || v > 200));

  const text = await (await redacted({ fmt: 'text' })).blob.text();
  assert.doesNotMatch(text, /SECRET|OPEN-1/); assert.match(text, /PUBLIC-2/);
  const only = pagesOf(await secretPdf()).slice(0, 1); only[0].notes = cover();
  await assert.rejects(runExport(doc(only), output({ fmt: 'text' }), {}), /遮蔽過的頁面會變成影像/);

  const embedded = await JSZip.loadAsync(await bytesOf(await redacted({ fmt: 'embed' })));
  for (const f of Object.values(embedded.files)) {
    const bytes = await f.async('nodebuffer'), im = await loadImage(bytes);
    assert.ok(!bytes.includes(SECRET));
    // The 20 × 20 picture that was on the page is not one of them.
    assert.ok(im.width > 100 && im.height > 100, f.name);
  }
});

test('photos: the boxes are in the pixels and the small preview inside the file is gone', async () => {
  const c = createCanvas(800, 600), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#c00'; g.fillRect(200, 100, 200, 60);
  const jpeg = await c.encode('jpeg', 95), exif = Buffer.concat([Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0', 'latin1'), Buffer.from(SECRET), jpeg.subarray(0, 4000)]);
  const app1 = Buffer.alloc(4); app1.writeUInt16BE(0xffe1); app1.writeUInt16BE(exif.length + 2, 2);
  const photo = asFile(Buffer.concat([jpeg.subarray(0, 2), app1, exif, jpeg.subarray(2)]), 'image/jpeg', 'photo.jpg');
  // 800 × 600 pixels are 841.89 points wide at most: here one point is one pixel.
  for (const photoStrip of [true, false]) for (const photoPage of ['fit', 'a4']) {
    const [page] = pagesOf(photo, 1); page.notes = [box(195, 600 - 165, 210, 70)];
    const bytes = await bytesOf(await runExport(doc([page]), output({ photoStrip, photoPage }), {}));
    assert.equal(await holds(bytes), false);
    const shown = await picture(bytes, 0, 1), { data } = shown.getContext('2d').getImageData(0, 0, shown.width, shown.height);
    let red = 0, dark = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i] > 90 && data[i + 1] < 60) red++; if (data[i] < 20) dark++; }
    assert.equal(red, 0); assert.ok(dark > 8000);
  }
});

test('a page whose drawing cannot be read becomes a picture as well, with its look kept', async () => {
  const file = await secretPdf(), pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }), ctx = pdf.context;
  // The name of the picture stands inside a text: it could mean anything.
  pdf.getPage(3).node.set(name('Contents'), ctx.register(ctx.stream('BT /F1 14 Tf 40 440 Td (PUBLIC-4 /Photo) Tj ET')));
  const pages = pagesOf(asFile(await pdf.save({ updateFieldAppearances: false }))); pages[0].notes = cover();
  const result = await runExport(doc(pages), output(), {}), bytes = await bytesOf(result), info = await pageInfo(bytes);
  assert.equal(await holds(bytes), false);
  assert.equal(info[3].text, ''); assert.match(info[1].text, /PUBLIC-2/);
  assert.ok(result.notes.some(n => /另有 1 頁和遮蔽頁共用內容/.test(n)));
});

test('a box stays where it was drawn: turned, mirrored, resized, cropped and four on a sheet', async () => {
  // A red mark; after the box is drawn over it no red may be left and the black must be there.
  const pdf = await PDFDocument.create(), page = pdf.addPage([200, 250]);
  page.drawRectangle({ x: 60, y: 165, width: 45, height: 20, color: pdfLib.rgb(1, 0, 0) });
  page.drawRectangle({ x: 150, y: 30, width: 20, height: 20, color: pdfLib.rgb(0, 0, 1) });
  const file = asFile(await pdf.save());
  const crop = newOp('crop'), size = newOp('size');
  for (const rotation of [0, 90, 180, 270]) for (const mirror of ['none', 'horizontal', 'vertical']) for (const [more, ops] of [[{}, {}], [{ layout: 4 }, {}], [{ layout: 2 }, {}], [{ size: 'min' }, {}], [{}, { crop, size }]]) {
    const [p] = pagesOf(file, 1); Object.assign(p, { rotation, mirror, notes: [box(59, 164, 47, 22)] });
    const c = await picture(await bytesOf(await runExport(doc([p]), output(more), ops)), 0, 2), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    let red = 0, black = 0, blue = 0;
    for (let i = 0; i < data.length; i += 4) { const [r, g, b] = [data[i], data[i + 1], data[i + 2]]; if (r > 120 && g < 90 && b < 90) red++; if (r < 25 && g < 25 && b < 25) black++; if (b > 150 && r < 90) blue++; }
    const label = JSON.stringify([rotation, mirror, more, Object.keys(ops)]);
    assert.equal(red, 0, label); assert.ok(black > 100, label); assert.ok(blue > 20, label);
    // The black is only as large as the box with its margin: about 3.3 times the blue square.
    assert.ok(black / blue > 2.6 && black / blue < 4.2, `${label} ${black / blue}`);
  }
});

test('copies made before the box was drawn are pointed out, and what is shown on screen is not burned in', async () => {
  const file = await secretPdf(), pages = [...pagesOf(file), ...pagesOf(file, 1)]; pages[0].notes = cover();
  assert.deepEqual(uncoveredCopies(pages), [4]);
  assert.deepEqual(uncoveredCopies(pagesOf(file)), []);
  assert.match(outputNotes(output(), {}, { redacted: 1, uncovered: [4], emptied: true }).join(''), /第 5 頁.*沒有遮蔽.*有 1 頁遮蔽.*目錄和文件資訊.*同名/);
  assert.doesNotMatch(outputNotes(output({ fmt: 'image' }), {}, { redacted: 1 }).join(''), /目錄/);
  const shown = await processPages(pages, {}, { redact: false });
  assert.match((await pageInfo(shown.bytes))[0].text, /SECRET/);
  assert.equal(pages[2].hidden, undefined);
  const hidden = await withoutHidden(pages);
  assert.ok(hidden[2].hidden.names.has('person.id')); assert.equal(hidden[0], pages[0]);
});

test('names in a drawing are read by what they are used for', () => {
  const bytes = s => new Uint8Array(Buffer.from(s, 'latin1')), of = s => Object.fromEntries([...namesIn(bytes(s)).used].map(([k, v]) => [k, [...v]]));
  assert.deepEqual(of('/A#42 Do BT /F1 12 Tf (x \\) /No Do) Tj ET /G gs /P scn /S sh /CS0 cs'), { XObject: ['AB'], Font: ['F1'], ExtGState: ['G'], Pattern: ['P'], Shading: ['S'], ColorSpace: ['CS0'] });
  assert.deepEqual(of('/OC /MC0 BDC EMC % /X Do\n<2F58> Tj'), { Properties: ['MC0'] });
  assert.deepEqual(of('BI /W 1 /H 1 /CS /C1 ID \x00/X Do\xff EI /Y Do').XObject, ['Y']);
  assert.throws(() => namesIn(bytes('(open')));
});
