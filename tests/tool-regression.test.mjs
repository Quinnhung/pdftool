import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';

import { clamp, norm } from '../js/crop.js';

const readTool = name => fs.readFile(new URL(`../js/${name}`, import.meta.url), 'utf8');

test('crop geometry clamps coordinates and dimensions to page bounds', () => {
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(150, 0, 100), 100);
  assert.deepEqual(norm(-20, 40, 900, 900, 600, 800), {
    x: 0, y: 40, w: 600, h: 760
  });
});

test('crop exposes fixed-ratio presets and PDF/image output controls', async () => {
  const source = await readTool('crop.js');
  for (const token of ['a4:[595.28,841.89]', 'square:[1,1]', 'ratio16_9:[16,9]', 'ratio4_3:[4,3]']) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(source, /option value="pdf"/);
  assert.match(source, /option value="jpg"/);
  assert.match(source, /option value="png"/);
});

test('watermark keeps stamp, rotation, opacity and per-page controls', async () => {
  const source = await readTool('watermark-v285.js');
  assert.match(source, /日期章/);
  assert.match(source, /旋轉/);
  assert.match(source, /透明度/);
  assert.match(source, /逐頁設定位置/);
  assert.match(source, /45/);
  assert.match(source, /wmPresetSave/);
});

test('page number keeps preview, six positions, formats and rotate warning', async () => {
  const source = await readTool('pagenum.js');
  for (const token of ['pnPreview', 'bottom-center', 'bottom-left', 'bottom-right', 'top-center', 'top-left', 'top-right']) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(source, /Page \$\{n\}/);
  assert.match(source, /pnRotateWarning/);
});

test('page size keeps paper presets, contain/cover modes and rotate normalization', async () => {
  const source = await readTool('size.js');
  for (const token of ['A4', 'A3', 'A5', 'Letter', 'contain', 'cover', 'setRotation\(PDFLib\.degrees\(0\)\)']) {
    assert.match(source, new RegExp(token));
  }
  assert.match(source, /rot===90\|\|rot===270/);
});
