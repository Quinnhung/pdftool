import assert from 'node:assert/strict';
import test from 'node:test';

import { parseSplitGroup } from '../js/split.js';
import { normalizeAngle, rotationPlacement } from '../js/organize.js';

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

test('organizer rotation normalizes arbitrary angles', () => {
  assert.equal(normalizeAngle(0), 0);
  assert.equal(normalizeAngle(360), 0);
  assert.equal(normalizeAngle(-90), 270);
  assert.equal(normalizeAngle(450), 90);
});

test('organizer rotation placement swaps dimensions for quarter turns', () => {
  assert.deepEqual(rotationPlacement(600, 800, 0), { width: 600, height: 800, x: 0, y: 0, rotate: 0 });
  assert.deepEqual(rotationPlacement(600, 800, 90), { width: 800, height: 600, x: 800, y: 0, rotate: 90 });
  assert.deepEqual(rotationPlacement(600, 800, 180), { width: 600, height: 800, x: 600, y: 800, rotate: 180 });
  assert.deepEqual(rotationPlacement(600, 800, 270), { width: 800, height: 600, x: 0, y: 600, rotate: 270 });
});
