import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestName } from '../js/save-file.js';

test('the suggested name never equals an opened file', () => {
  assert.equal(suggestName('merged.pdf', ['a.pdf', 'b.pdf']), 'merged.pdf');
  assert.equal(suggestName('規章.pdf', ['規章.pdf']), '規章_修改.pdf');
  assert.equal(suggestName('規章_修改.pdf', ['規章_修改.pdf']), '規章_修改2.pdf');
  assert.equal(suggestName('規章_修改2.pdf', ['規章_修改2.pdf']), '規章_修改3.pdf');
  assert.equal(suggestName('A.PDF', ['a.pdf']), 'A_修改.PDF');
  assert.equal(suggestName('規章.txt', ['規章.pdf']), '規章.txt');
  assert.equal(suggestName('a.pdf', ['a.pdf', 'a_修改.pdf']), 'a_修改2.pdf');
});
