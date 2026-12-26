import test from 'node:test';
import assert from 'node:assert/strict';
import { buildText, compare, findEdits, findHeaders, matches, words } from '../js/compare-core.js';
import { xlsxFiles, xlsxName } from '../js/compare-xlsx.js';

const ALL = { header: true, space: true, width: true, letters: true };
// A page is a list of lines, 20 pt apart, below a header and above a footer with the page number.
const doc = (pages, { version = 2, frame = true } = {}) => pages.map((lines, i) => {
  const at = (s, x, y, size = 12) => ({ s, x, y, size, eol: true });
  return { w: 595, h: 842, items: [
    ...(frame ? [at(`文件編號 QP-01　第 ${version} 版`, 50, 40, 9), at(`第 ${i + 1} 頁，共 ${pages.length} 頁`, 450, 40, 9)] : []),
    ...lines.map((s, k) => at(s, 50, 90 + k * 20)),
    ...(frame ? [at(`- ${i + 1} -`, 290, 810, 9)] : [])
  ] };
});
const brief = r => r.changes.map(c => [c.kind, c.oldText, c.newText, c.old.page + 1, c.new.page + 1]);
const OLD = [
  ['4. 文件審查', '各部門應指定專人，每年審查一次所屬文', '件，確認仍然適用。'],
  ['5. 文件發行', '核准後的文件由管理課編號發行。', '作廢文件應加蓋「作廢」章。紙本正本由管理課保存五年。'],
  ['分發後應於三個工作天內完成簽收。', '表單編號規則改為QP-01，舊編號停用。', '本程序書自 2025 年 6 月 1 日起實施。']
];
const NEW = [
  ['4. 文件審查', '各部門應指定專人，每半年審查一次所屬', '文件，確認仍然適用。'],
  ['5. 文件發行', '核准後的文件由管理課編號發行，並於系統留存電子檔。', '作廢文件應加蓋「作廢」章。'],
  ['分發後應於五個工作天內完成簽收。', '外來文件由收文單位登錄。'],
  ['表單編號規則改為QP-01A，舊編號停用。', '本程序書自 2026 年 12 月 1 日起實施。']
];

test('finds every edit between two versions, in whole words, with its pages', () => {
  assert.deepEqual(brief(compare(doc(OLD), doc(NEW, { version: 3 }))), [
    ['mod', '每年', '每半年', 1, 1],
    ['add', '', '，並於系統留存電子檔', 2, 2],
    ['del', '紙本正本由管理課保存五年。', '', 2, 2],
    ['mod', '三個', '五個', 3, 3],
    ['add', '', '外來文件由收文單位登錄。', 3, 3],
    ['mod', 'QP-01', 'QP-01A', 3, 4],
    ['mod', '2025 年 6 月 1 日', '2026 年 12 月 1 日', 3, 4]
  ]);
});
test('the context leads into the words that changed', () => {
  const [first] = compare(doc(OLD), doc(NEW)).changes;
  assert.ok(first.before.endsWith('各部門應指定專人，'));
  assert.equal(first.after, '審查一次所屬文件，確認仍然適用。');
});
test('an edit points at the letters on the page', () => {
  const a = doc(OLD), [first, second] = compare(a, doc(NEW)).changes;
  assert.equal(first.old.parts.map(p => a[p.page].items[p.item].s.slice(p.from, p.to)).join(''), '每年');
  assert.deepEqual([second.old.parts.length, a[1].items[second.old.point.item].s.slice(0, second.old.point.at)], [0, '核准後的文件由管理課編號發行']);
});
test('headers, footers and page numbers are left out, and compared when asked', () => {
  const a = doc(OLD), b = doc(OLD, { version: 3 });
  assert.deepEqual(findHeaders(a).map(s => s.size), [3, 3, 3]);
  assert.equal(compare(a, b).changes.length, 0);
  const seen = brief(compare(a, b, { ...ALL, header: false }));
  assert.equal(seen.length, 3);
  assert.deepEqual(seen[0].slice(0, 3), ['mod', '2', '3']);
});
test('the first lines of the text are not taken for a header', () => {
  const pages = [['甲部門負責編號。', '內容一'], ['乙部門負責分發。', '內容二'], ['丙部門負責保存。', '內容三']];
  assert.deepEqual(findHeaders(doc(pages, { frame: false })).map(s => s.size), [0, 0, 0]);
});
for (const [key, from, to] of [['width', '編號，第１版（草案）', '編號,第1版(草案)'], ['letters', '依 ISO 9001 辦理', '依 iso 9001 辦理'], ['space', '文件 管制', '文件管制']]) {
  test(`${key}: ignored by default, a difference when switched off`, () => {
    const a = doc([[from]], { frame: false }), b = doc([[to]], { frame: false });
    assert.equal(compare(a, b).changes.length, 0);
    assert.ok(compare(a, b, { ...ALL, [key]: false }).changes.length > 0);
  });
}
test('a sentence replaced by another one is one change', () => {
  const page = x => doc([['作廢文件應加蓋戳章。', x, '本程序自公布日起實施。']], { frame: false });
  assert.deepEqual(brief(compare(page('紙本由管理課保存。'), page('電子檔留存於系統！'))).map(c => c[0]), ['mod']);
});
test('a moved paragraph is one deletion and one addition', () => {
  const p = ['第一段說明適用範圍。', '第二段說明各單位的權責分工。', '第三段說明文件的保存年限。', '第四段說明附件清單。'];
  assert.deepEqual(brief(compare(doc([p], { frame: false }), doc([[p[1], p[2], p[3], p[0]]], { frame: false }))).map(c => c[0]).sort(), ['add', 'del']);
});
test('empty pages and files without text do not break it', () => {
  const none = [{ w: 595, h: 842, items: [] }], some = doc([['有文字。']], { frame: false });
  assert.deepEqual(compare(none, none).changes, []);
  assert.deepEqual(brief(compare(none, some)), [['add', '', '有文字。', 1, 1]]);
  assert.deepEqual(brief(compare(some, none)), [['del', '有文字。', '', 1, 1]]);
});
test('English is compared word by word, even with spaces ignored', () => {
  const a = [['Every department reviews its documents yearly.', 'Paper is kept five years. Copies are stamped.']], b = [['Every department reviews its', 'documents monthly. Paper is kept five', 'years. Staff are trained. Copies are stamped.']];
  assert.deepEqual(brief(compare(doc(a), doc(b))).map(c => c.slice(0, 3)), [['mod', 'yearly', 'monthly'], ['add', '', 'Staff are trained.']]);
});
test('words keep numbers, codes and dates whole', () => {
  assert.deepEqual(words('自2026年12月1日，QP-01A共50%'), ['自', '2026年12月1日', '，', 'qp-01a'.toUpperCase(), '共', '50%']);
});
// Whatever the texts are, putting the edits into the old one has to give the new one.
test('the edits always turn the old text into the new text', () => {
  let seed = 11;
  const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, letters = '甲乙丙丁一二。，A1 ';
  for (let t = 0; t < 400; t++) {
    const a = Array.from({ length: rnd(120) }, () => letters[rnd(letters.length)]), b = [...a];
    for (let k = rnd(8); k > 0; k--) { const at = rnd(b.length + 1); b.splice(at, rnd(12), ...Array.from({ length: rnd(12) }, () => letters[rnd(letters.length)])); }
    const A = buildText(doc([[a.join('')]], { frame: false })), B = buildText(doc([[b.join('')]], { frame: false }));
    let out = [], i = 0, j = 0;
    for (const [p, q, r, s] of findEdits(A, B).edits) {
      assert.equal(p - i, r - j); // what lies between two edits is the same text
      out.push(...A.norm.slice(i, p), ...B.norm.slice(r, s)); i = q; j = s;
    }
    out.push(...A.norm.slice(i));
    assert.equal(out.join(''), B.norm.join(''));
  }
});
test('matching finds the longest common part', () => {
  assert.deepEqual(matches([1, 2, 3, 4], [2, 4, 9]), [[1, 0], [3, 1]]);
  assert.deepEqual(matches([], [1]), []);
});
test('two texts with nothing in common finish quickly', () => {
  const make = base => doc(Array.from({ length: 40 }, (_, p) => Array.from({ length: 30 }, (_, l) => Array.from({ length: 30 }, (_, k) => String.fromCodePoint(base + (p * 977 + l * 31 + k * 7) % 3000)).join(''))), { frame: false });
  const t = Date.now(), r = compare(make(0x4e00), make(0x6e00));
  assert.ok(r.alike < 0.4);
  assert.ok(Date.now() - t < 8000);
});

const info = changes => ({ changes, oldFile: { name: 'a&b.pdf', pages: 3, blank: [2] }, newFile: { name: 'c.pdf', pages: 4, blank: [] }, ignore: { ...ALL, letters: false }, time: new Date(2026, 11, 26, 9, 5) });
test('the Excel file lists every change and stays valid XML', () => {
  const { changes } = compare(doc(OLD), doc(NEW)), files = xlsxFiles(info(changes)), sheet = files['xl/worksheets/sheet1.xml'];
  assert.equal(sheet.match(/<row /g).length, changes.length + 1);
  assert.match(sheet, /<autoFilter ref="A1:G8"\/>/);
  assert.match(sheet, /state="frozen"/);
  assert.match(sheet, /<strike\/>[^]*?每年<\/t>/);
  assert.match(sheet, /<u\/>[^]*?每半年<\/t>/);
  assert.match(files['xl/worksheets/sheet2.xml'], /a&amp;b\.pdf（3 頁）[^]*2026-12-26 09:05[^]*共 7 處：修改 4、新增 2、刪除 1[^]*舊版第 2 頁/);
});
test('odd letters cannot break the Excel file', () => {
  const x = { n: 1, kind: 'mod', old: { page: 0 }, new: { page: 0, after: true }, oldText: '<a>&"\u0001\ud800', newText: '_x000D_' + '長'.repeat(40000), before: '', after: '' };
  const sheet = xlsxFiles(info([x]))['xl/worksheets/sheet1.xml'];
  assert.match(sheet, /&lt;a&gt;&amp;&quot;<\/t>/);
  assert.match(sheet, /_x005F_x000D_/);
  assert.match(sheet, /1 之後/);
  assert.ok(Math.max(...[...sheet.matchAll(/<c [^]*?<\/c>/g)].map(m => m[0].replace(/<[^>]+>/g, '').length)) < 32767);
});
test('the name of the Excel file', () => {
  assert.equal(xlsxName('文件管制程序書_第2版.pdf', '文件管制程序書_第3版.PDF'), '比較_文件管制程序書_第2版_第3版.xlsx');
  assert.equal(xlsxName('old.pdf', 'new.pdf'), '比較_old_new.xlsx');
  assert.equal(xlsxName('a.pdf', 'a.pdf'), '比較_a.xlsx');
});
