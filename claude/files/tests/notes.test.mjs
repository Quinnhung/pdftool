import assert from 'node:assert/strict';
import test from 'node:test';
import pdfLib from 'pdf-lib';

globalThis.PDFLib = pdfLib;
const { applyMatrix } = await import('../js/pdf-geometry.js');
const { layoutText, mapBox, moveNote, noteBox, noteMatrix, newMatrix, notesStamp, viewOfPlace } = await import('../js/notes.js');
const { addNotes, flattenAnnotations } = await import('../js/notes-pdf.js');
const { movePlaces } = await import('../js/navigation.js');

const wide = s => [...s].reduce((n, c) => n + (/[\u2E80-\uFFEF]/.test(c) ? 1 : 0.5), 0);
const lines = (text, w) => layoutText({ text, w, size: 10 }, wide).lines;

test('typed text wraps between words and between Chinese characters', () => {
  assert.deepEqual(lines('一二三四五六', 40), ['一二三四', '五六']);
  assert.deepEqual(lines('two copies', 40), ['two', 'copies']);
  assert.deepEqual(lines('第一行\n\n第三行', 100), ['第一行', '', '第三行']);
  // A mark never starts a line, an opening bracket never ends one.
  assert.deepEqual(lines('一二三四，五', 40), ['一二三', '四，五']);
  assert.deepEqual(lines('一二三「四五', 40), ['一二三', '「四五']);
  // Longer than a line on its own.
  assert.deepEqual(lines('abcdefghij', 20), ['abcd', 'efgh', 'ij']);
  assert.equal(lines('一二三四五六', 0).length, 1);
});

test('a note made on a turned page stays upright there and moves the way it is dragged', () => {
  // A 500 × 700 page shown turned by 90°: source (x, y) → shown (y, x), y down.
  const view = [0, 1, 1, 0, 0, 0], note = { type: 'box', m: newMatrix(view), rect: [100, 50, 80, 40], width: 2 };
  assert.deepEqual(mapBox(noteMatrix(note, view), noteBox(note)).map(Math.round), [100, 50, 80, 40]);
  assert.deepEqual(mapBox(noteMatrix(moveNote(note, view, 7, -3), view), note.rect).map(Math.round), [107, 47, 80, 40]);
});

test('the stamp follows the list of notes, so undo restores it', () => {
  const page = {}, first = [{ id: 'a' }];
  assert.equal(notesStamp(page), 0);
  page.notes = first; const one = notesStamp(page);
  page.notes = [...first]; assert.notEqual(notesStamp(page), one);
  page.notes = first; assert.equal(notesStamp(page), one);
  page.notes = []; assert.equal(notesStamp(page), 0);
});

test('the visible part of a page is followed through cropping and sheets', () => {
  const start = [{ page: {}, sheet: 0, matrix: [1, 0, 0, 1, 0, 0], width: 500, height: 700 }];
  const [cropped] = movePlaces(start, () => ({ scale: 1, x: -50, y: -100, width: 400, height: 500 }));
  assert.deepEqual(cropped.clip, [0, 0, 400, 500]);
  const [sheet] = movePlaces([cropped], () => ({ scale: 0.5, x: 20, y: 30, width: 595, height: 842 }));
  assert.deepEqual(sheet.clip, [20, 562, 200, 250]);
  // The top left corner of the cropped page is at that corner of the clip.
  assert.deepEqual(applyMatrix(viewOfPlace(sheet), 50, 600), [20, 562]);
});

const annots = page => { const a = page.node.Annots(); return a ? a.asArray().map(r => page.node.context.lookup(r)) : []; };
const numbers = (d, key) => d.lookup(pdfLib.PDFName.of(key)).asArray().map(n => Math.round(n.asNumber()));
const type = d => d.get(pdfLib.PDFName.of('Subtype')).toString();
const m = [1, 0, 0, -1, 0, 700]; // as made on an upright 500 × 700 page

test('marks, lines and boxes become annotations at the right place; cropped ones are left out', async () => {
  const pdf = await pdfLib.PDFDocument.create(); pdf.addPage([500, 700]);
  const notes = [
    { type: 'hl', m, color: '#FDE047', rects: [[100, 50, 80, 20], [60, 80, 40, 20]] },
    { type: 'arrow', m, color: '#DC2626', width: 2, a: [10, 10], b: [110, 60] },
    { type: 'box', m, color: '#1D4ED8', width: 2, rect: [200, 300, 50, 60] },
    { type: 'line', m, color: '#1D4ED8', width: 2, a: [600, 10], b: [650, 60] }
  ];
  await addNotes(pdf, [{ page: { notes }, sheet: 0, matrix: [1, 0, 0, 1, 0, 0], width: 500, height: 700 }]);
  const list = annots(pdf.getPage(0));
  assert.deepEqual(list.map(type), ['/Highlight', '/Line', '/Square']);
  assert.deepEqual(numbers(list[0], 'Rect'), [60, 600, 180, 650]);
  assert.deepEqual(numbers(list[0], 'QuadPoints'), [100, 650, 180, 650, 100, 630, 180, 630, 60, 620, 100, 620, 60, 600, 100, 600]);
  assert.deepEqual(numbers(list[1], 'L'), [10, 690, 110, 640]);
  assert.equal(list[1].lookup(pdfLib.PDFName.of('LE')).toString(), '[ /None /OpenArrow ]');
  assert.deepEqual(numbers(list[2], 'Rect'), [198, 338, 252, 402]);
  const again = await pdfLib.PDFDocument.load(await pdf.save());
  assert.equal(annots(again.getPage(0)).length, 3);
});

test('notes land on the right spot of a page that keeps its /Rotate', async () => {
  const pdf = await pdfLib.PDFDocument.create(), page = pdf.addPage([500, 700]);
  page.setRotation(pdfLib.degrees(90));
  // Shown 700 × 500; the shown point (x, y down) is the page's (y, x).
  await addNotes(pdf, [{ page: { notes: [{ type: 'box', m: [0, 1, 1, 0, 0, 0], color: '#DC2626', width: 2, rect: [100, 50, 80, 40] }] }, sheet: 0, matrix: [0, -1, 1, 0, 0, 500], width: 700, height: 500 }]);
  assert.deepEqual(numbers(annots(page)[0], 'Rect'), [48, 98, 92, 182]);
});

test('annotations are drawn into a page before it is embedded in another one', async () => {
  const pdf = await pdfLib.PDFDocument.create(), page = pdf.addPage([500, 700]);
  await addNotes(pdf, [{ page: { notes: [{ type: 'hl', m, color: '#FDE047', rects: [[100, 50, 80, 20]] }] }, sheet: 0, matrix: [1, 0, 0, 1, 0, 0], width: 500, height: 700 }]);
  flattenAnnotations(page); flattenAnnotations(page);
  const forms = page.node.Resources().lookup(pdfLib.PDFName.of('XObject')).keys();
  assert.equal(forms.length, 1);
  await pdf.save();
});

test('an empty page can be embedded too', async () => {
  const pdf = await pdfLib.PDFDocument.create(), page = pdf.addPage([200, 300]);
  page.node.delete(pdfLib.PDFName.of('Contents'));
  flattenAnnotations(page);
  const out = await pdfLib.PDFDocument.create();
  await out.embedPage(page);
  await out.save();
});
