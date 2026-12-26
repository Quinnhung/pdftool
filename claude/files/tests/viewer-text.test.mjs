import test from 'node:test';
import assert from 'node:assert/strict';
import { findInPage, indexPage, matchParts, snippet } from '../js/viewer-text.js';

const item = (str, hasEOL = false) => ({ str, hasEOL });
const found = (ix, q) => findInPage(ix, q).map(([a, b]) => ix.raw.slice(a, b));

test('search finds a word that continues on the next line or in the next piece of text', () => {
  const ix = indexPage([item('分發後應於五個工'), item('', true), item('作天內完成簽收。')]);
  assert.deepEqual(found(ix, '工作天'), ['工\n作天']);
  const [m] = findInPage(ix, '工作天');
  assert.deepEqual(matchParts(ix, m), [{ item: 0, from: 7, to: 8 }, { item: 2, from: 0, to: 2 }]);
});

test('search ignores case, width, spaces and look-alike radicals', () => {
  const ix = indexPage([item('表單 ＱＰ-01a，第 ⻑ 頁 ⾴尾')]);
  assert.deepEqual(found(ix, 'qp-01A'), ['ＱＰ-01a']);
  assert.deepEqual(found(ix, '第長頁'), ['第 ⻑ 頁']);
  assert.deepEqual(found(ix, '頁尾'), ['⾴尾']);
  assert.deepEqual(found(ix, ' ，'), ['，']);
});

test('characters that become longer or need two code units keep their place', () => {
  const ix = indexPage([item('ﬁne 𠮷野家 ㈱')]);
  assert.deepEqual(found(ix, 'fine'), ['ﬁne']);
  assert.deepEqual(found(ix, '𠮷野'), ['𠮷野']);
  assert.deepEqual(found(ix, '𠮷'), ['𠮷']);
  assert.deepEqual(found(ix, '(株)'), ['㈱']);
});

test('an empty search finds nothing; overlapping matches count once', () => {
  const ix = indexPage([item('aaaa')]);
  assert.deepEqual(findInPage(ix, ' '), []);
  assert.equal(findInPage(ix, 'aa').length, 2);
});

test('a result shows the words around it', () => {
  const ix = indexPage([item('甲乙丙丁戊己庚辛壬癸'), item('', true), item('子丑寅卯')]);
  const [m] = findInPage(ix, '癸子');
  assert.deepEqual(snippet(ix, m, 3), { before: '…庚辛壬', match: '癸 子', after: '丑寅卯' });
});
