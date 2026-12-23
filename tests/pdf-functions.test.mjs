import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { parseSplitGroup, splitGroups } from '../js/split.js';
import { PAGE_NUMBER_FORMATS, labelPosition, pageNumberText } from '../js/pagenum.js';
import { WATERMARK_DEFAULTS, deletePreset, presetToSettings, readPresets, savePreset, watermarkCenter } from '../js/watermark.js';
import { MM, cropRectsFromMargins } from '../js/crop.js';
import { APPLY_ORDER, OP_DEFAULTS, newOp, opProblem, opSummary, scopeIndices, scopeText } from '../js/ops.js';
import { downloadLabel, keptPages, opsApply, outputGroups, outputName } from '../js/pipeline.js';

const store = new Map();
globalThis.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
beforeEach(() => store.clear());

test('split parser handles single pages, lists, ranges and duplicates', () => {
  assert.deepEqual(parseSplitGroup('1,3,5', 6), [1, 3, 5]);
  assert.deepEqual(parseSplitGroup('1-3,3,5-4', 6), [1, 2, 3, 4, 5]);
  assert.equal(parseSplitGroup('   ', 6), null);
});

test('split parser rejects invalid or out-of-range pages', () => {
  assert.throws(() => parseSplitGroup('0', 6), /超出範圍/);
  assert.throws(() => parseSplitGroup('7', 6), /超出範圍/);
  assert.throws(() => parseSplitGroup('2-x', 6), /無法解析/);
});

test('拆成多個 PDF: every N pages, ranges, odd/even and halves', () => {
  assert.deepEqual(splitGroups('every', 5, { n: 2 }), [[0, 1], [2, 3], [4]]);
  assert.deepEqual(splitGroups('every', 3, { n: 0 }), [[0], [1], [2]]);
  assert.deepEqual(splitGroups('ranges', 8, { ranges: '1-3; 5,7；8' }), [[0, 1, 2], [4, 6], [7]]);
  assert.deepEqual(splitGroups('ranges', 8, { ranges: '1，3\n2-2' }), [[0, 2], [1]]);
  assert.deepEqual(splitGroups('oddEven', 5), [[0, 2, 4], [1, 3]]);
  assert.deepEqual(splitGroups('oddEven', 1), [[0]]);
  assert.deepEqual(splitGroups('halves', 5), [[0, 1, 2], [3, 4]]);
  assert.deepEqual(splitGroups('every', 0), []);
  assert.throws(() => splitGroups('ranges', 4, { ranges: ' ; ' }), /請輸入/);
  assert.throws(() => splitGroups('ranges', 4, { ranges: '1-9' }), /超出範圍/);
});

test('page number labels use ASCII only (they are drawn with a standard PDF font)', () => {
  assert.equal(pageNumberText('n', 3, 12), '3');
  assert.equal(pageNumberText('of', 3, 12), '3 / 12');
  assert.equal(pageNumberText('dash', 3, 12), '- 3 -');
  assert.equal(pageNumberText('page', 3, 12), 'Page 3');
  for (const [fmt, sample] of PAGE_NUMBER_FORMATS) {
    assert.match(pageNumberText(fmt, 1, 12), /^[\x20-\x7e]+$/);
    assert.match(sample, /^[\x20-\x7e]+$/);
  }
  assert.deepEqual(labelPosition('top-left', 600, 800, 20, 10), { x: 18, y: 28 });
  assert.deepEqual(labelPosition('bottom-right', 600, 800, 20, 10), { x: 562, y: 782 });
  assert.deepEqual(labelPosition('bottom-center', 600, 800, 20, 10), { x: 290, y: 782 });
});

test('加工 run in a fixed order: crop, page size, watermark, page numbers', () => {
  assert.deepEqual(APPLY_ORDER, ['crop', 'size', 'watermark', 'pagenum']);
  const op = newOp('pagenum');
  op.settings.ids.push('p1');
  op.settings.start = 9;
  assert.deepEqual(OP_DEFAULTS.pagenum.ids, []);
  assert.equal(OP_DEFAULTS.pagenum.start, 1);
  assert.equal(op.on, true);
});

test('scope: all pages, the chosen pages, and page numbers that skip the cover', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(scopeIndices('watermark', { scope: 'all', ids: [] }, ids), null);
  assert.deepEqual(scopeIndices('watermark', { scope: 'selected', ids: ['d', 'b', 'gone'] }, ids), [1, 3]);
  assert.deepEqual(scopeIndices('pagenum', { scope: 'all', skipFirst: true }, ids), [1, 2, 3]);
  assert.deepEqual(scopeIndices('pagenum', { scope: 'selected', ids: ['a', 'c'], skipFirst: true }, ids), [2]);
  assert.equal(scopeIndices('size', { scope: 'selected', ids: ['a'] }, ids), null); // page size always covers every page
  assert.equal(scopeText('crop', { scope: 'all' }, ids), '全部頁面');
  assert.equal(scopeText('crop', { scope: 'selected', ids: ['a', 'b'] }, ids), '選取的 2 頁');
  assert.equal(scopeText('crop', { scope: 'selected', ids: ['gone'] }, ids), '選取的頁面已不在文件中');
});

test('the 加工 list summarises settings in plain words and flags what cannot run', () => {
  const ids = ['a', 'b'];
  assert.equal(opSummary('pagenum', { ...OP_DEFAULTS.pagenum, skipFirst: true }, ids), '下方置中 · 1 · 從 1 開始 · 第 1 頁不加 · 全部頁面');
  assert.match(opSummary('watermark', { ...OP_DEFAULTS.watermark, text: '機密' }, ids), /^「機密」 · 中央 · 全部頁面$/);
  assert.match(opSummary('watermark', { ...OP_DEFAULTS.watermark, type: 'image' }, ids), /尚未選擇/);
  assert.match(opSummary('watermark', { ...OP_DEFAULTS.watermark, type: 'date', date: '2026-01-02' }, ids), /收件章 2026-01-02/);
  assert.equal(opSummary('size', OP_DEFAULTS.size, ids), 'A4 · 方向跟著頁面 · 保持比例');
  assert.equal(opSummary('crop', OP_DEFAULTS.crop, ids), '上 10、右 10、下 10、左 10 mm · 全部頁面');
  assert.equal(opProblem('watermark', { ...WATERMARK_DEFAULTS, text: '  ' }), '還沒輸入浮水印文字');
  assert.equal(opProblem('watermark', { ...WATERMARK_DEFAULTS, type: 'image' }), '還沒選擇浮水印圖片');
  assert.equal(opProblem('watermark', { ...WATERMARK_DEFAULTS, type: 'image', imageBytes: new Uint8Array(4) }), '');
  assert.equal(opProblem('pagenum', OP_DEFAULTS.pagenum), '');
});

test('watermark positions keep the turned watermark inside the page', () => {
  assert.deepEqual(watermarkCenter('center', 600, 800, 100, 40, -45), { x: 300, y: 400 });
  assert.deepEqual(watermarkCenter('top-left', 600, 800, 100, 40, 0), { x: 80, y: 50 });
  assert.deepEqual(watermarkCenter('bottom-right', 600, 800, 100, 40, 0), { x: 520, y: 750 });
  const turned = watermarkCenter('top-left', 600, 800, 100, 40, 90); // 40 wide, 100 tall once turned
  assert.ok(Math.abs(turned.x - 50) < 1e-6 && Math.abs(turned.y - 80) < 1e-6, JSON.stringify(turned));
  assert.deepEqual(watermarkCenter('top-left', 600, 800, 900, 40, 0), { x: 300, y: 50 }); // too wide: centred across
});

test('saved watermark styles round-trip and styles saved by the old tool still load', () => {
  const style = { ...WATERMARK_DEFAULTS, type: 'date', stamp: '收文', after: '第 3 科', pos: 'middle-right', stampTextColor: '#123456', stampBorderColor: '#654321', imageWidth: 33 };
  assert.equal(savePreset('收文章', style), true);
  const loaded = presetToSettings(readPresets()['收文章']);
  for (const key of ['type', 'stamp', 'after', 'pos', 'stampTextColor', 'stampBorderColor', 'imageWidth']) assert.equal(loaded[key], style[key], key);
  // Written by the previous watermark tool (no v2 block).
  const legacy = presetToSettings({ wmType: 'text', wmText: 'DRAFT', wmPos: 'top', wmTC: '#ff0000', wmSize: '36', wmOpacity: '0.5', wmRotate: '30' });
  assert.deepEqual([legacy.type, legacy.text, legacy.pos, legacy.textColor, legacy.size, legacy.opacity, legacy.rotate], ['text', 'DRAFT', 'top-center', '#ff0000', 36, 0.5, 30]);
  assert.equal(presetToSettings({ wmPos: 'custom' }).pos, 'center');
  deletePreset('收文章');
  assert.deepEqual(readPresets(), {});
});

test('crop margins are millimetres on the page as shown, and always keep 10% of it', () => {
  const frames = [{ width: 595.28, height: 841.89 }, { width: 595.28, height: 841.89 }];
  const [first, second] = cropRectsFromMargins(frames, { top: 10, right: 5, bottom: 0, left: 20 }, [0]);
  assert.ok(Math.abs(first.rect.x - 20 * MM) < 1e-9 && Math.abs(first.rect.y - 10 * MM) < 1e-9);
  assert.ok(Math.abs(first.rect.w - (595.28 - 25 * MM)) < 1e-9 && Math.abs(first.rect.h - (841.89 - 10 * MM)) < 1e-9);
  assert.deepEqual(second.rect, { x: 0, y: 0, w: 595.28, h: 841.89 });
  const [tiny] = cropRectsFromMargins([frames[0]], { left: 400, right: 400, top: 0, bottom: 0 });
  assert.ok(Math.abs(tiny.rect.w - 59.528) < 1e-6, String(tiny.rect.w));
});

test('outputs: kept pages, download labels, file names and which outputs take 加工', () => {
  const docs = [{ name: 'a', pages: [{ id: 1, keep: true }, { id: 2, keep: false }] }, { name: 'b', pages: [{ id: 3, keep: true }] }];
  assert.deepEqual(keptPages(docs).map(p => p.id), [1, 3]);
  assert.equal(outputName(docs), 'merged');
  assert.equal(outputName([docs[0]]), 'a');
  assert.deepEqual(outputGroups({ splitMethod: 'every', splitN: 2 }, 5), [[0, 1], [2, 3], [4]]);
  assert.equal(downloadLabel({ fmt: 'pdf' }), '下載 PDF');
  assert.equal(downloadLabel({ fmt: 'split' }, { groups: 3 }), '下載 3 個 PDF（ZIP）');
  assert.equal(downloadLabel({ fmt: 'split' }, { groups: 1 }), '下載 PDF');
  assert.equal(downloadLabel({ fmt: 'image' }, { count: 4 }), '下載 4 張圖片（ZIP）');
  assert.equal(downloadLabel({ fmt: 'image' }, { count: 1 }), '下載圖片');
  assert.equal(downloadLabel({ fmt: 'text', textFmt: 'md' }), '下載 Markdown');
  assert.equal(downloadLabel({ fmt: 'embed' }), '下載內嵌圖片（ZIP）');
  assert.deepEqual(['pdf', 'split', 'image', 'text', 'embed'].map(opsApply), [true, true, true, false, false]);
});
