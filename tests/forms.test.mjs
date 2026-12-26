import assert from 'node:assert/strict';
import test from 'node:test';
import pdfLib from 'pdf-lib';

globalThis.PDFLib = pdfLib;
const { layoutField, shownText, isOn, isChanged, fieldValue, emptyValue, ownFields } = await import('../js/forms.js');
const { takeFields } = await import('../js/forms-pdf.js');

const wide = s => [...s].reduce((n, c) => n + (/[\u2E80-\uFFEF]/.test(c) ? 1 : 0.5), 0);
const field = more => ({ kind: 'text', w: 100, h: 24, line: 1, size: 12, align: 0, color: '#000000', options: [], ...more });

test('a value is placed in its field: size, line breaks, alignment and one letter per box', () => {
  const one = layoutField(field(), '管理課', wide);
  assert.equal(one.size, 12); assert.equal(one.parts.length, 1); assert.equal(one.parts[0].x, 3);
  assert.equal(layoutField(field({ align: 2 }), '管理課', wide).parts[0].x, 3 + 94 - 36);
  // Too long for the field: smaller, not cut off.
  const long = layoutField(field(), '一二三四五六七八九十', wide);
  assert.ok(long.size < 12 && long.size * 10 <= 94.01);
  // The size is chosen from the height when the form leaves it open.
  assert.equal(layoutField(field({ size: 0 }), 'A', wide).size, 16);
  const many = layoutField(field({ multi: true, h: 60 }), '一二三四五六七八九十\n第二行', wide);
  assert.deepEqual(many.parts.map(p => p.text), ['一二三四五六七', '八九十', '第二行']);
  const comb = layoutField(field({ comb: true, maxLen: 5 }), 'QP01', wide);
  assert.equal(comb.cell, 20); assert.deepEqual(comb.parts.map(p => p.x + 3), [10, 30, 50, 70]);
  assert.equal(layoutField(field({ password: true }), 'abc', wide).parts[0].text, '•••');
});

test('values: lists show their text, boxes are on for their own value, changes are noticed', () => {
  const list = field({ kind: 'choice', name: 'y', value: '1', options: [{ exportValue: '1', displayValue: '一年' }, { exportValue: '3', displayValue: '三年' }] });
  assert.equal(shownText(list, '3'), '三年'); assert.equal(shownText({ ...list, many: true }, ['1', '3']), '一年\n三年');
  assert.equal(isOn({ on: 'rev' }, 'rev'), true); assert.equal(isOn({ on: 'rev' }, 'new'), false); assert.equal(isOn({ on: 'Off' }, 'Off'), false);
  assert.equal(isChanged({}, list), false); assert.equal(isChanged({ fill: { y: '1' } }, list), false); assert.equal(isChanged({ fill: { y: '3' } }, list), true);
  assert.equal(fieldValue({ fill: { other: 'x' } }, list), '1');
  assert.deepEqual([emptyValue(list), emptyValue({ kind: 'check' }), emptyValue({ kind: 'choice', many: true })], ['', 'Off', []]);
});

test('fields made here: in points of the source page, in reading order', () => {
  // Made while the 500 × 700 page was shown at half its size (加工: 頁面尺寸), y down.
  const m = [2, 0, 0, -2, 0, 700], note = (id, rect) => ({ id, type: 'field', kind: 'text', name: id, size: 12, line: 1, border: '#000000', m, rect });
  const list = ownFields({ notes: [note('c', [10, 100, 50, 10]), { type: 'box', m }, note('b', [90, 21, 50, 10]), note('a', [10, 20, 50, 10])] });
  assert.deepEqual(list.map(f => f.name), ['a', 'b', 'c']);
  assert.deepEqual([list[0].m, list[0].w, list[0].h, list[0].size], [[1, 0, 0, -1, 20, 660], 100, 20, 24]);
});

test('fields are taken off a page; links and signature fields stay', async () => {
  const pdf = await pdfLib.PDFDocument.create(), page = pdf.addPage([200, 300]);
  pdf.getForm().createTextField('a.b').addToPage(page, { x: 10, y: 10, width: 50, height: 20 });
  page.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9] })));
  page.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: [0, 0, 9, 9] })));
  takeFields(pdf, [0, 0]);
  assert.equal(page.node.Annots().size(), 2);
});
