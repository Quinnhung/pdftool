import assert from 'node:assert/strict';
import test from 'node:test';

import { applyMatrix, drawOptions, multiply, normalizeRotation, preservedTransform, rotationMatrix, rotatedSize, visibleBox, visualTransform } from '../js/pdf-geometry.js';

const ROTATIONS = [0, 90, 180, 270];
const MIRRORS = ['none', 'horizontal', 'vertical', 'both'];
const CYCLE = ['TL', 'TR', 'BR', 'BL']; // clockwise order of a box's corners

// Independent model: turning a page clockwise moves each corner one step along CYCLE;
// a horizontal mirror swaps left/right, a vertical mirror swaps top/bottom.
function expectedCorner(corner, rotation, mirror) {
  let c = CYCLE[(CYCLE.indexOf(corner) + rotation / 90) % 4];
  if (mirror === 'horizontal' || mirror === 'both') c = { TL: 'TR', TR: 'TL', BR: 'BL', BL: 'BR' }[c];
  if (mirror === 'vertical' || mirror === 'both') c = { TL: 'BL', BL: 'TL', TR: 'BR', BR: 'TR' }[c];
  return c;
}
const cornerPoint = (corner, w, h) => ({ TL: [0, h], TR: [w, h], BR: [w, 0], BL: [0, 0] })[corner];
const close = (actual, expected, message) => actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-9, `${message}: got ${actual}, expected ${expected}`));

test('normalizeRotation folds any angle into 0/90/180/270', () => {
  assert.equal(normalizeRotation(-90), 270);
  assert.equal(normalizeRotation(450), 90);
  assert.equal(normalizeRotation('180'), 180);
  assert.equal(normalizeRotation(undefined), 0);
  assert.deepEqual(rotatedSize(600, 800, 90), [800, 600]);
  assert.deepEqual(rotatedSize(600, 800, 180), [600, 800]);
});

test('visualTransform puts every corner where a rotated, then mirrored page shows it', () => {
  const w = 600, h = 800;
  for (const rotation of ROTATIONS) {
    for (const mirror of MIRRORS) {
      const t = visualTransform(w, h, rotation, mirror);
      assert.deepEqual([t.width, t.height], rotatedSize(w, h, rotation));
      for (const corner of CYCLE) {
        close(applyMatrix(t.matrix, ...cornerPoint(corner, w, h)), cornerPoint(expectedCorner(corner, rotation, mirror), t.width, t.height), `${corner} r=${rotation} ${mirror}`);
      }
    }
  }
});

test('preservedTransform shows the same result once the viewer applies /Rotate', () => {
  const w = 595, h = 842;
  for (const rotation of ROTATIONS) {
    for (const mirror of MIRRORS) {
      const p = preservedTransform(w, h, rotation, mirror);
      assert.deepEqual([p.width, p.height, p.rotation], [w, h, rotation]);
      close(multiply(rotationMatrix(w, h, rotation), p.matrix), visualTransform(w, h, rotation, mirror).matrix, `r=${rotation} ${mirror}`);
    }
  }
});

test('drawOptions rebuilds the same matrix through translate → rotate → scale', () => {
  for (const rotation of ROTATIONS) {
    for (const mirror of MIRRORS) {
      const m = visualTransform(300, 500, rotation, mirror).matrix;
      const scale = 0.5, dx = 12, dy = 34;
      const o = drawOptions(m, scale, dx, dy);
      const rad = (o.rotate * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const rebuilt = [o.xScale * cos, o.xScale * sin, -o.yScale * sin, o.yScale * cos, o.x, o.y];
      close(rebuilt, [m[0] * scale, m[1] * scale, m[2] * scale, m[3] * scale, m[4] * scale + dx, m[5] * scale + dy], `r=${rotation} ${mirror}`);
    }
  }
});

test('visibleBox clips the CropBox to the MediaBox like PDF viewers do', () => {
  const media = { x: 0, y: 0, width: 600, height: 800 };
  assert.deepEqual(visibleBox(media), { left: 0, bottom: 0, right: 600, top: 800, width: 600, height: 800 });
  assert.deepEqual(visibleBox(media, { x: 50, y: 100, width: 400, height: 500 }), { left: 50, bottom: 100, right: 450, top: 600, width: 400, height: 500 });
  assert.deepEqual(visibleBox(media, { x: 500, y: -20, width: 300, height: 120 }), { left: 500, bottom: 0, right: 600, top: 100, width: 100, height: 100 });
  assert.deepEqual(visibleBox(media, { x: 900, y: 900, width: 10, height: 10 }), { left: 0, bottom: 0, right: 600, top: 800, width: 600, height: 800 });
});
