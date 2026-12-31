// npm run manual:images [-- name …]    → guide/img/<name>.webp, and guide/img/shots.json (their sizes and where the rings go)
// Every picture of the guide (guide/index.html) and the manual (doc/manual), taken from the app itself.
import fs from 'node:fs';
import { buildSite, serve } from '../../tests/e2e/site.mjs';
import { openStudio, openApp, drop, choose, settle, take } from './studio.mjs';
import { makeSamples } from './samples.mjs';

const OUT = new URL('../../guide/img/', import.meta.url), only = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const studio = await openStudio(), doc = await makeSamples(studio.browser);
const file = new URL('shots.json', OUT), shots = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

async function save(name, page, options) {
  const { bytes, ...shot } = await take(studio, page, options);
  fs.writeFileSync(new URL(`${name}.webp`, OUT), bytes);
  shots[name] = shot;
  console.log(`${name}  ${shot.w}×${shot.h}  ${Math.round(bytes.length / 1024)} KB`);
}
// Each scene is one window of the app; with names on the command line only those that make them run.
const scenes = [];
const scene = (names, run) => scenes.push({ names, run });

// ---------- small steps ----------
async function addOp(page, type) { await page.locator('#addOp').click(); await page.locator(`#opMenu [data-add="${type}"]`).click(); }
// Into the margin of the page, clear of the text.
async function liftStamp(page) { const b = await page.locator('#wmBox').boundingBox(), at = [b.x + b.width / 2, b.y + b.height / 2]; await drag(page, at, [at[0], at[1] - 12]); await editor(page); }
// Downloads what is on the page and opens it in a new window, in 檢視.
async function reopen(page, name, size) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]), bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  const next = await openApp(studio, size);
  await drop(next, { name, bytes }); await next.locator('.page').first().waitFor(); await toView(next); return next;
}
const editor = async page => { await page.locator('dialog.editor #pvBusy[hidden]').waitFor({ state: 'attached' }); await settle(page, 900); };
async function toView(page) {
  await page.locator('#modes [data-view="view"]').click();
  await page.locator('.vw-page[data-i="0"] .vw-text').waitFor();
  await settle(page, 900);
}
// Where a piece of text is on the page. Chromium's PDFs come in many small pieces, so the letters are
// put together first (spaces do not count).
async function place(page, text, sheet = 0) {
  const box = await page.evaluate(({ text, sheet }) => {
    const letters = [];
    for (const span of document.querySelectorAll(`.vw-page[data-i="${sheet}"] .textLayer span`)) { const node = span.firstChild; if (node?.nodeType === 3) [...node.data].forEach((c, i) => { if (c.trim()) letters.push([c, node, i]); }); }
    const want = text.replace(/\s/g, ''), at = letters.map(l => l[0]).join('').indexOf(want);
    if (at < 0) return null;
    const range = document.createRange(), [, a, i] = letters[at], [, b, j] = letters[at + want.length - 1];
    range.setStart(a, i); range.setEnd(b, j + 1);
    const r = range.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, { text, sheet });
  if (!box) throw new Error(`Text not on the page: ${text}`);
  return box;
}
// Drag over a line of text.
async function dragOver(page, text, sheet = 0) {
  const b = await place(page, text, sheet);
  await drag(page, [b.x + 1, b.y + b.height / 2], [b.x + b.width - 1, b.y + b.height / 2]);
}
async function drag(page, a, b) { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); await settle(page, 120); }
// The upper part of the side bar.
const side = async page => { const b = await page.locator('#vwSide').boundingBox(); return [b.x, b.y, Math.ceil(b.width), 420]; };
const tool = (page, name) => page.locator(`.note-tools [data-tool="${name}"]`).click();
// Writes on the pad of the signing dialog.
async function signature(page) {
  const pad = await page.locator('.sign-pad canvas').boundingBox(), at = (x, y) => [pad.x + pad.width * x, pad.y + pad.height * y];
  for (const stroke of [[[.2, .42], [.24, .3], [.3, .34], [.27, .56], [.2, .72], [.19, .6], [.3, .5], [.37, .4]], [[.38, .62], [.42, .46], [.45, .62], [.49, .46], [.52, .62], [.56, .5]], [[.6, .3], [.58, .5], [.6, .66], [.66, .58], [.68, .44], [.62, .48], [.66, .64], [.78, .56], [.86, .46]], [[.3, .8], [.5, .76], [.8, .74]]]) {
    await page.mouse.move(...at(...stroke[0])); await page.mouse.down();
    for (let i = 1; i < stroke.length; i++) await page.mouse.move(...at(...stroke[i]), { steps: 9 });
    await page.mouse.up();
  }
}

// ---------- the start ----------
scene(['home'], async () => {
  const page = await openApp(studio, { height: 850 });
  await settle(page);
  await save('home', page, { marks: [['#drop', 'tl', 4, 4], ['.task', 'l'], ['#compare', 'l'], ['#theme', 'b'], ['#help', 'b']] });
});

// ---------- 整理頁面, 加工 ----------
scene(['organize', 'pages-bar'], async () => {
  const page = await openApp(studio, { height: 850 });
  await drop(page, doc.meeting, doc.budget, doc.plan);
  await page.locator('.page').nth(4).waitFor(); await settle(page, 1200);
  await page.locator('.page').nth(1).click(); await page.locator('.page').nth(2).click(); await settle(page, 300);
  await save('organize', page, { marks: [['#add', 't', 0, 6], ['.doc-actions', 'l', -2], ['.page.selected', 'tl'], ['#selbar', 'tl', 4, 0], ['#opsTitle', 'r', 56], ['#outTitle', 'r', 14], ['#summary', 'r', 12]] });
  await save('pages-bar', page, { clip: '#selbar', pad: 14 });
});
scene(['ops-list', 'op-number', 'op-text', 'op-stamp', 'op-size', 'op-crop'], async () => {
  const page = await openApp(studio, { width: 1160, height: 780 });
  await drop(page, doc.meeting, doc.budget);
  await page.locator('.page').nth(3).waitFor(); await settle(page, 900);

  await addOp(page, 'pagenum'); await editor(page);
  await page.locator('.editor-form select[name="fmt"]').selectOption('zhOf'); await page.locator('.editor-form input[name="size"]').fill('12'); await editor(page);
  await save('op-number', page, { clip: 'dialog.editor', pad: 0, marks: [['#pvCanvas', 'b', -64, -25], ['.spots', 'l', 2], ['.editor-form select[name="fmt"]', 'l', 2], ['.editor-form input[name="start"]', 'l', -11], ['.editor-form input[name="skipFirst"]', 'l', -4], ['.editor-form input[name="scope"] >> xpath=ancestor::div[1]', 'l', 2]] });
  await page.locator('#opDone').click();

  await addOp(page, 'watermark'); await editor(page);
  await page.locator('.editor-form input[name="text"]').fill('內部資料'); await page.locator('.editor-form input[name="size"]').fill('72');
  await page.locator('.editor-form input[name="opacity"]').fill('20'); await editor(page);
  await save('op-text', page, { clip: 'dialog.editor', pad: 0, marks: [['.editor-form .seg', 'l', 2], ['.editor-form input[name="text"]', 'l', 2], ['.editor-form .spots', 'l', 2], ['#wmBox', 'tr', -40, 30], ['#wmOnlyThis', 'l', -4]] });
  await page.locator('dialog.editor #opCancel').click();
  await addOp(page, 'watermark'); await editor(page); await choose(page, 'type', 'date');
  await page.locator('.editor-form input[name="stamp"]').fill('收件章'); await page.locator('.editor-form input[name="date"]').fill('2026-12-15'); await page.locator('.editor-form input[name="after"]').fill('管理組');
  await page.locator('.editor-form input[name="size"]').fill('64'); await editor(page); await liftStamp(page);
  await save('op-stamp', page, { clip: 'dialog.editor', pad: 0, marks: [['.editor-form .seg', 'l', 2], ['.editor-form input[name="stamp"]', 'l', 2], ['.editor-form input[name="date"]', 'l', 2], ['.editor-form select[name="shape"]', 'l', 2], ['#wmBox', 'l', 0]] });
  await page.locator('dialog.editor #opCancel').click();
  await addOp(page, 'watermark'); await editor(page);
  await page.locator('.editor-form input[name="text"]').fill('內部資料'); await page.locator('.editor-form input[name="size"]').fill('72'); await page.locator('#opDone').click();

  await addOp(page, 'size'); await editor(page);
  await page.locator('#pvNext').click(); await page.locator('#pvNext').click(); await page.locator('#pvNext').click(); await choose(page, 'orientation', 'portrait'); await editor(page);
  await save('op-size', page, { clip: 'dialog.editor', pad: 0, marks: [['.editor-form .seg >> nth=0', 'l', 2], ['.editor-form .seg >> nth=1', 'l', 2], ['.editor-form .seg >> nth=2', 'l', 2]] });
  await page.locator('#opDone').click();

  await addOp(page, 'crop'); await editor(page);
  await page.locator('.editor-form input[name="top"]').fill('18'); await page.locator('.editor-form input[name="bottom"]').fill('60'); await page.locator('.editor-form input[name="left"]').fill('14'); await page.locator('.editor-form input[name="right"]').fill('14'); await editor(page);
  await save('op-crop', page, { clip: 'dialog.editor', pad: 0, marks: [['#cropBox', 'l', 0], ['.editor-form .seg', 'l', 2], ['.editor-form input[name="top"]', 'l', -11], ['.quick-row', 'l', -4, -20], ['#cropResult', 'l', -4]] });
  await page.locator('dialog.editor #opCancel').click();

  await addOp(page, 'meta'); await settle(page, 200);
  await page.locator('[data-toggle="size"]').click(); await settle(page, 900);
  await save('ops-list', page, { clip: '#opsPanel', pad: 20, marks: [['[data-toggle="pagenum"]', 'tl', -2, -6], ['[data-edit="watermark"]', 'tl', 0, 0], ['[data-op="size"] .op-text', 'r', -30], ['#addOp', 'tl', 0, 2]] });
});

// ---------- 輸出 ----------
scene(['out-pdf', 'out-split', 'out-image', 'out-text'], async () => {
  const page = await openApp(studio, { width: 1180, height: 860 });
  await drop(page, doc.meeting, doc.budget, doc.plan);
  await page.locator('.page').nth(4).waitFor(); await settle(page, 900);
  await choose(page, 'layout', '2'); await settle(page, 200);
  await save('out-pdf', page, { clip: '#outPanel', pad: 20, marks: [['.formats .fmt', 'tl', 4, 2], ['input[name="layout"] >> xpath=ancestor::fieldset', 'tr', -16, 8], ['input[name="size"] >> xpath=ancestor::fieldset', 'tr', -16, 8], ['details.adv summary', 'r', -150]] });
  await choose(page, 'fmt', 'split'); await page.locator('#splitMethod').selectOption('ranges'); await page.locator('#splitRanges').fill('1-3; 4; 5'); await settle(page, 500);
  await page.locator('.ws-panel').evaluate(e => { e.scrollTop = 0; });
  await save('out-split', page, { marks: [['.fmt:nth-of-type(2)', 'tl', 4, 2], ['#splitMethod', 'l', 2], ['#splitRanges', 'l', 2], ['.page-group', 'r', 2, 0], ['#export', 'tl']] });
  await choose(page, 'fmt', 'image'); await settle(page, 200); await save('out-image', page, { clip: '#outOptions', pad: 10 });
  await choose(page, 'fmt', 'text'); await settle(page, 200); await save('out-text', page, { clip: '#outOptions', pad: 10 });
});
scene(['out-photo'], async () => {
  const page = await openApp(studio, { width: 1180, height: 860 });
  await drop(page, doc.receipt1, doc.receipt2);
  await page.locator('.page').nth(1).waitFor();
  await page.locator('#photoPage').selectOption('a4'); await page.locator('#photoSize').selectOption('large'); await settle(page, 1600);
  await page.locator('#photoOpts').scrollIntoViewIfNeeded(); await settle(page, 200);
  await save('out-photo', page, { marks: [['.page', 'tr'], ['#photoPage', 'l', 2], ['#photoSize', 'l', 2, -5], ['#photoStrip', 'l', -2, 6]] });
});

// ---------- 檢視 ----------
scene(['view', 'view-find', 'side-outline'], async () => {
  const page = await openApp(studio, { height: 820 });
  await drop(page, doc.old); await page.locator('.page').nth(1).waitFor(); await toView(page);
  await save('view', page, { marks: [['#modes', 'b'], ['#vwSideBtn', 'b'], ['.vw-num', 'b'], ['#vwZoom', 'b', 0, 6], ['#vwNotes', 'b'], ['#vwFindBtn', 'b'], ['#vwPrint', 'b'], ['#vwFull', 'b'], ['.vw-tabs', 'bl', 8, 18]] });
  await page.locator('.vw-tabs [data-tab="outline"]').click(); await settle(page, 400);
  await save('side-outline', page, { clip: await side(page) });
  await page.locator('#vwFindBtn').click(); await page.locator('#vwQuery').fill('點檢表'); await settle(page, 900);
  await save('view-find', page, { marks: [['#vwQuery', 'r', -30], ['#vwFindPrev', 'b', 14, -8], ['#vwHits li:nth-child(2)', 'r', -14], ['.vw-marks i.on', 'r', 0]] });
});

// ---------- 標註 ----------
scene(['notes-bar'], async () => {
  const page = await openApp(studio, { width: 1480, height: 700 });
  await drop(page, doc.meeting); await page.locator('.page').first().waitFor(); await toView(page);
  await page.locator('#vwNotes').click(); await tool(page, 'hl'); await settle(page, 300);
  const bar = await page.locator('.note-tools').boundingBox();
  await save('notes-bar', page, { clip: [0, bar.y - 3, Math.ceil(bar.x + bar.width) + 8, bar.height + 6] });
});
scene(['notes', 'notes-text', 'notes-memo', 'side-notes', 'sign', 'cover'], async () => {
  const page = await openApp(studio, { height: 860 });
  await drop(page, doc.meeting); await page.locator('.page').nth(2).waitFor(); await toView(page);
  await page.locator('#vwSideBtn').click();
  while (await page.locator('#vwZoom').textContent() !== '125%') await page.locator('#vwIn').click();
  await page.locator('#vwNotes').click(); await settle(page, 900);
  await tool(page, 'hl'); await dragOver(page, '本月共辦理教育訓練三場');
  await tool(page, 'ul'); await dragOver(page, '12 月 15 日起生效');
  await tool(page, 'st'); await dragOver(page, '總額不變');
  const line = await place(page, '二、討論事項');
  await tool(page, 'text'); await page.mouse.click(line.x + 230, line.y + line.height / 2 - 2); await page.keyboard.type('請各單位先準備數字'); await settle(page, 300);
  await save('notes-text', page, { clip: [line.x + 150, line.y - 78, 460, 150] });
  await page.keyboard.press('Escape');
  await tool(page, 'arrow'); await drag(page, [line.x + 224, line.y + line.height / 2], [line.x + line.width + 10, line.y + line.height / 2]);
  const row = await place(page, '王小明'), title = await place(page, '第 4 次部門會議紀錄');
  await tool(page, 'box'); await drag(page, [row.x - 12, row.y - 5], [row.x + 150, row.y + row.height + 5]);
  await tool(page, 'memo'); await page.mouse.click(title.x + title.width + 60, title.y + title.height / 2); await page.keyboard.type('紀錄請在兩天內寄給出席人員'); await settle(page, 300);
  const card = await page.locator('.note-card').boundingBox();
  await save('notes-memo', page, { clip: [card.x - 60, card.y - 30, card.width + 90, card.height + 50] });
  await page.keyboard.press('Escape'); await tool(page, 'cur'); await settle(page, 300);
  await page.locator('.note-text').first().click(); await settle(page, 300);
  await save('notes', page, { marks: [['.note-tools [data-tool="cur"]', 'b'], ['.note-tools [data-tool="text"]', 'b'], ['.note-tools [data-tool="hl"]', 'b'], ['.note-tools [data-tool="line"]', 'b'], ['.note-tools [data-tool="memo"]', 'b'], ['.note-tools [data-tool="sign"]', 'b'], ['.note-tools [data-tool="redact"]', 'b'], ['.note-float', 'tr']] });
  await page.keyboard.press('Escape'); await page.locator('#vwSideBtn').click();
  await page.locator('.vw-tabs [data-tab="notes"]').click(); await settle(page, 500);
  await save('side-notes', page, { clip: await side(page) });

  await tool(page, 'sign'); await page.locator('dialog.sign-dialog').waitFor(); await settle(page, 300);
  await signature(page);
  await settle(page, 200);
  await save('sign', page, { clip: 'dialog.sign-dialog', pad: 14, marks: [['.sign-modes', 'tl', 4, 0], ['.sign-pad', 'tl', 2, 4], ['.sign-row .note-colors', 'l', 4], ['[data-keep]', 'l', 0]] });
  // The page by itself, for the cover of the manual.
  await page.locator('dialog.sign-dialog [data-cancel]').click(); await page.setViewportSize({ width: 1240, height: 1240 }); await tool(page, 'cur');
  await page.locator('#vwWhole').click(); await settle(page, 1200);
  await save('cover', page, { clip: '.vw-page[data-i="0"]', pad: 0 });
});

scene(['redact'], async () => {
  const page = await openApp(studio, { height: 860 });
  await drop(page, doc.roster); await page.locator('.page').first().waitFor(); await toView(page);
  await page.locator('#vwSideBtn').click();
  while (await page.locator('#vwZoom').textContent() !== '125%') await page.locator('#vwIn').click();
  await page.locator('#vwNotes').click(); await settle(page, 900); await tool(page, 'redact');
  // One box over a column, from its first row to its last.
  for (const [first, last] of [['0900 000 001', '0900 000 006'], ['A000000001', 'A000000006']]) {
    const a = await place(page, first), b = await place(page, last);
    await drag(page, [a.x - 7, a.y - 5], [b.x + b.width + 7, b.y + b.height + 5]);
  }
  await settle(page, 300);
  await save('redact', page, { marks: [['.note-tools [data-tool="redact"]', 'b'], ['.note-redact >> nth=0', 'tr'], ['#vwSave', 'b']] });
});

// ---------- 表單 ----------
// Puts fields on the sign-up form, and fills them in.
async function fields(page) {
  // The empty cell right of a heading.
  const cell = async text => { const b = await place(page, text); await page.mouse.click(b.x + 210, b.y + b.height / 2); await settle(page, 150); };
  await tool(page, 'f-text'); for (const s of ['姓名', '單位', '分機', '到職日期', '課程名稱']) await cell(s);
  await tool(page, 'f-multi'); await cell('期望學到');
  // The box or circle printed in front of each choice.
  for (const [name, mark, list] of [['f-radio', '○', ['上午', '下午', '都可以']], ['f-check', '□', ['葷食', '素食', '不用餐']]]) {
    await tool(page, name);
    for (const s of list) { const b = await place(page, mark + s); await page.mouse.click(b.x + 7, b.y + b.height / 2); await settle(page, 200); }
  }
}
async function fillIn(page) {
  for (const [label, value] of [['姓名', '林小美'], ['單位', '資訊組'], ['分機', '215'], ['課程名稱', '試算表實務班']]) await page.locator('.vw-fields').getByLabel(label, { exact: true }).first().fill(value);
  await page.locator('.vw-fields input[type="radio"]').nth(1).check(); await page.locator('.vw-fields input[type="checkbox"]').nth(1).check();
}
scene(['form-make', 'form-set', 'form-fill'], async () => {
  const page = await openApp(studio, { height: 860 });
  await drop(page, doc.signup); await page.locator('.page').first().waitFor(); await toView(page);
  await page.locator('#vwSideBtn').click(); await page.locator('#vwWidth').click(); await settle(page, 700);
  await page.locator('#vwNotes').click(); await tool(page, 'fields'); await settle(page, 400);
  await fields(page);
  await tool(page, 'cur'); await settle(page, 200);
  await page.locator('.note-field').nth(1).click(); await settle(page, 300);
  await save('form-make', page, { marks: [['.note-tools [data-tool="f-text"]', 'b'], ['.note-tools [data-tool="f-check"]', 'b'], ['.note-tools [data-tool="f-choice"]', 'b'], ['.note-float', 'tl', 0, 0], ['.note-field >> nth=5', 'tr', -22, 22], ['.note-field >> nth=6', 'l', -3], ['.note-bar [data-act="done"]', 'b']] });
  await page.locator('.note-float [data-k="set"]').click(); await settle(page, 300);
  await save('form-set', page, { clip: '.note-card', pad: 14 });
  await page.keyboard.press('Escape');
  await page.locator('.note-bar [data-act="done"]').click(); await settle(page, 700);
  await fillIn(page);
  await page.locator('.vw-fields').getByLabel('課程名稱', { exact: true }).focus(); await settle(page, 500);
  await save('form-fill', page, { marks: [['.form-bar p span', 'r', 4], ['.vw-field >> nth=4', 'tr', 0, 0], ['.form-bar [data-form="next"]', 'b', 0, 2], ['.form-bar [data-form="clear"]', 'l'], ['#vwSave', 'tl', 2, 8]] });
});

// ---------- 比較 ----------
scene(['cmp-pick', 'cmp-result', 'cmp-excel', 'case-excel'], async () => {
  const page = await openApp(studio, { height: 800 });
  await page.locator('#compare').click(); await page.locator('#cmpStart').waitFor();
  await drop(page, doc.old, doc.new);
  await page.locator('#cmpStart:enabled').waitFor(); await settle(page, 900);
  await save('cmp-pick', page, { marks: [['.cmp-slot[data-slot="old"] .cmp-file', 'tr', -26, 26], ['.cmp-slot[data-slot="new"] .cmp-file', 'tr', -26, 26], ['#cmpSwap', 't', 0, 0], ['.cmp-ignore', 'tl', 0, 10], ['#cmpStart', 'tl', 0, 0]] });
  await page.locator('#cmpStart').click(); await page.locator('.cmp-item').nth(3).waitFor(); await settle(page, 900);
  await page.locator('.cmp-item').nth(2).click(); await settle(page, 1200);
  // In the margin of the page, level with the words.
  const beside = async pane => { const mark = await page.locator(`[data-pane="${pane}"] .cmp-marks .on`).first().boundingBox(), sheet = await page.locator(`[data-pane="${pane}"] .cmp-page`).first().boundingBox(); return [[sheet.x + 20, mark.y, 0, mark.height], 'c']; };
  await save('cmp-result', page, { marks: [['#cmpSum', 't', -40, 4], ['#cmpFilter', 'tl', 4, 0], ['.cmp-item[aria-current="true"]', 'tr', -4, 2], await beside('old'), await beside('new'), ['#cmpNext', 'r', 2], ['#cmpSet', 'tl', 0, 0], ['#cmpSave', 'tl', 0, 0]] });
  // The Excel file itself, shown as a sheet.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#cmpSave').click()]);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray()).toString('base64');
  const html = await page.evaluate(async data => {
    const zip = await window.JSZip.loadAsync(data, { base64: true }), xml = new DOMParser().parseFromString(await zip.file('xl/worksheets/sheet1.xml').async('string'), 'application/xml');
    const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const run = r => { const t = esc(r.querySelector('t').textContent); return r.querySelector('strike') ? `<s>${t}</s>` : r.querySelector('u') ? `<u>${t}</u>` : t; };
    const rows = [...xml.querySelectorAll('row')].map(row => [...row.querySelectorAll('c')].map(c => c.querySelector('r') ? [...c.querySelectorAll('r')].map(run).join('') : esc(c.querySelector('t, v')?.textContent || '')));
    return rows.map((cells, i) => `<tr><th>${i + 1}</th>${cells.map((c, k) => `<td class="${i ? (k === 1 ? { 修改: 'mod', 新增: 'add', 刪除: 'del' }[c] : k < 4 ? 'mid' : '') : 'head'}">${c}${i ? '' : '<i>▾</i>'}</td>`).join('')}</tr>`).join('');
  }, bytes);
  await save('cmp-excel', await excel(html, [34, 62, 66, 80, 80, 200, 230, 428]), { clip: '#x', pad: 0 });
  // The same file with two columns that somebody added.
  const own = ['確認人', '備註'], notes = [['陳小華', ''], ['陳小華', '第 4 次會議決議'], ['李小強', '第 4 次會議決議'], ['李小強', '依原廠手冊修正'], ['陳小華', '配合稽核要求'], ['陳小華', '改存電子檔'], ['', '']];
  await save('case-excel', await excel(html.replace(/<td class="[^"]*">[^<]*(?:<[^t][^<]*)*<\/td><\/tr>/g, '</tr>').split('</tr>').map((row, i) => row && row + (i ? notes[i - 1].map(n => `<td class="own">${n}</td>`) : own.map(n => `<td class="head own">${n}<i>▾</i></td>`)).join('')).join('</tr>'), [34, 62, 66, 80, 80, 200, 260, 120, 278]), { clip: '#x', pad: 0 });
});
async function excel(rows, widths) {
  const sheet = await studio.browser.newPage({ viewport: { width: 1180, height: 700 }, deviceScaleFactor: 2 });
  await sheet.setContent(`<!doctype html><style>body{margin:0;font:13px/1.55 "Noto Sans TC","Noto Sans CJK TC",sans-serif;background:#fff}#x{width:1180px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #cbd5e1;padding:5px 8px;vertical-align:top;text-align:left;font-weight:400}th{background:#f1f5f9;color:#475569;text-align:center}.head{background:#f1f5f9;font-weight:700}.head i{float:right;font-style:normal;color:#475569;border:1px solid #cbd5e1;background:#fff;padding:0 3px;font-size:11px;line-height:16px}.mid{text-align:center}.mod{background:#fef3c7;color:#92400e}.add{background:#dcfce7;color:#166534}.del{background:#fee2e2;color:#991b1b}.own{background:#eff6ff}.head.own{background:#dbeafe}s{color:#b91c1c}u{color:#15803d}.tabs{background:#e2e8f0;padding:0 12px;display:flex;gap:2px;border-top:1px solid #cbd5e1}.tabs b,.tabs span{padding:5px 16px}.tabs b{background:#fff;color:#15803d}</style>
    <div id="x"><table><colgroup>${widths.map(w => `<col style="width:${w}px">`).join('')}</colgroup><tr><th></th>${'ABCDEFGH'.slice(0, widths.length - 1).split('').map(c => `<th>${c}</th>`).join('')}</tr>${rows}</table><div class="tabs"><b>差異清單</b><span>摘要</span></div></div>`);
  return sheet;
}
// ---------- the worked examples of the manual ----------
// The rings carry the numbers of the steps; null: nothing to point at for that step.
scene(['case-merge-1', 'case-merge-4'], async () => {
  let page = await openApp(studio, { height: 900 });
  await drop(page, doc.meeting, doc.budget, doc.plan); await page.locator('.page').nth(4).waitFor(); await settle(page, 900);
  await addOp(page, 'size'); await editor(page); await page.locator('#opDone').click();
  await addOp(page, 'pagenum'); await editor(page); await page.locator('.editor-form select[name="fmt"]').selectOption('zhOf'); await page.locator('.editor-form input[name="size"]').fill('14'); await page.locator('#opDone').click();
  await page.locator('.page').first().click();
  await addOp(page, 'watermark'); await editor(page); await choose(page, 'type', 'date');
  await page.locator('.editor-form input[name="stamp"]').fill('收件章'); await page.locator('.editor-form input[name="date"]').fill('2026-12-15'); await page.locator('.editor-form input[name="after"]').fill('管理組'); await page.locator('.editor-form input[name="size"]').fill('64');
  await choose(page, 'scope', 'selected'); await editor(page); await liftStamp(page); await page.locator('#opDone').click();
  page = await reopen(page, '會議資料.pdf', { width: 1240, height: 1100 });
  await page.locator('#vwWhole').click(); await settle(page, 1200);
  const inPage = (i, x, y) => page.locator(`.vw-page[data-i="${i}"]`).boundingBox().then(b => [b.x + b.width * x, b.y + b.height * y, 0, 0]);
  await save('case-merge-1', page, { clip: '.vw-page[data-i="0"]', pad: 0, marks: [null, null, null, [await inPage(0, .36, .962), 'c'], [await inPage(0, .7, .06), 'c']] });
  await page.locator('.vw-num input').fill('4'); await page.keyboard.press('Enter'); await settle(page, 1200);
  await save('case-merge-4', page, { clip: '.vw-page[data-i="3"]', pad: 0, marks: [null, null, [await inPage(3, .06, .1), 'c']] });
});
scene(['case-photos'], async () => {
  let page = await openApp(studio, { width: 1180, height: 860 });
  await drop(page, doc.receipt1, doc.receipt2); await page.locator('.page').nth(1).waitFor();
  await choose(page, 'layout', '2'); await settle(page, 1200);
  page = await reopen(page, '12月單據.pdf', { width: 1180, height: 860 }); await settle(page, 900);
  await save('case-photos', page, { clip: '.vw-page[data-i="0"]', pad: 14 });
});
scene(['case-form-before', 'case-form-after'], async () => {
  const page = await openApp(studio, { height: 860 });
  await drop(page, doc.signup); await page.locator('.page').first().waitFor(); await toView(page);
  const part = async () => { const b = await page.locator('.vw-page[data-i="0"]').boundingBox(); return [b.x + 40, b.y + 40, b.width - 80, 480]; };
  await save('case-form-before', page, { clip: await part() });
  await page.locator('#vwNotes').click(); await tool(page, 'fields'); await settle(page, 400); await fields(page);
  await page.locator('.note-bar [data-act="done"]').click(); await settle(page, 700); await fillIn(page);
  await page.evaluate(() => document.activeElement.blur()); await settle(page, 400);
  await save('case-form-after', page, { clip: await part() });
});
scene(['case-sign'], async () => {
  const page = await openApp(studio, { height: 940 });
  await drop(page, doc.confirm); await page.locator('.page').first().waitFor(); await toView(page);
  await page.locator('#vwSideBtn').click();
  while (await page.locator('#vwZoom').textContent() !== '125%') await page.locator('#vwIn').click();
  await page.locator('#vwNotes').click(); await settle(page, 900);
  const write = async (after, text, dx) => { const b = await place(page, after); await tool(page, 'text'); await page.locator('.note-bar .note-colors button').nth(1).click(); await page.mouse.click(b.x + dx, b.y + b.height / 2); await page.keyboard.type(text); await page.keyboard.press('Escape'); await settle(page, 150); return [b.x + dx, b.y, 0, b.height]; };
  const people = await write('人數', '18 人', 160); await write('聯絡分機', '305', 170); await write('需要器材', '投影機、麥克風 2 支', 160); await write('日期：＿', '2026/12/18', 70);
  await tool(page, 'sign'); await page.locator('dialog.sign-dialog').waitFor(); await settle(page, 300); await signature(page); await page.locator('dialog.sign-dialog [data-use]').click(); await settle(page, 500);
  const line = await place(page, '借用人簽名'), box = await page.locator('.note-sign').first().boundingBox();
  await drag(page, [box.x + box.width / 2, box.y + box.height / 2], [line.x + 285, line.y - 4]); await page.keyboard.press('Escape'); await tool(page, 'cur'); await settle(page, 400);
  const signed = await page.locator('.note-sign').first().boundingBox();
  await save('case-sign', page, { marks: [null, [[people[0] + 90, people[1], 0, people[3]], 'c'], [[signed.x, signed.y, signed.width, signed.height], 'tr'], ['#vwSave', 'b']] });
});

// ---------- 說明, with 檢查更新: only the built site stores itself, so this one is taken there ----------
scene(['app-update'], async () => {
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')), dir = await buildSite(`V${version}`), site = await serve(dir);
  try {
    const page = await openApp(studio, { height: 640, url: site.url });
    await page.locator('#help').click(); await page.locator('[data-update-note]').filter({ hasText: '已經存到' }).waitFor(); await settle(page, 300);
    const about = await page.locator('.about').boundingBox(), dialog = await page.locator('dialog[open]').boundingBox();
    await save('app-update', page, { clip: [dialog.x - 14, about.y - 34, dialog.width + 28, dialog.y + dialog.height - about.y + 33], marks: [['.about p', 'l'], ['[data-update]', 'r'], ['[data-update-note]', 'l']] });
  } finally { await site.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- phones ----------
const PHONE = { width: 390, height: 780, phone: true };
scene(['phone-pages', 'phone-out', 'phone-notes'], async () => {
  const page = await openApp(studio, PHONE);
  await drop(page, doc.meeting, doc.budget); await page.locator('.page').nth(3).waitFor(); await settle(page, 1200);
  await page.locator('.page').first().tap(); await settle(page, 300);
  await save('phone-pages', page, { marks: [['#selbar', 'tl', 10, 0], ['#sheetOps', 't'], ['#sheetOut', 't'], ['#export', 't']] });
  await page.locator('#clearSel').tap();
  await page.locator('#sheetOut').tap(); await settle(page, 400); await save('phone-out', page);
  await page.locator('.sheet-done').tap(); await settle(page, 200); await toView(page);
  await page.locator('#vwNotes').tap(); await settle(page, 400);
  await tool(page, 'hl'); await dragOver(page, '本月共辦理教育訓練三場'); await settle(page, 300);
  await save('phone-notes', page);
});
scene(['phone-cmp-one'], async () => {
  const page = await openApp(studio, PHONE);
  await page.locator('#compare').tap(); await page.locator('#cmpStart').waitFor(); await drop(page, doc.old, doc.new);
  await page.locator('#cmpStart:enabled').waitFor(); await page.locator('#cmpStart').tap(); await page.locator('.cmp-item').first().waitFor(); await settle(page, 700);
  await page.locator('.cmp-item').nth(2).tap(); await settle(page, 1300); await save('phone-cmp-one', page);
});

try {
  for (const s of scenes) if (!only.length || s.names.some(n => only.includes(n))) await s.run();
} finally {
  const names = Object.keys(shots).sort();
  fs.writeFileSync(file, `{\n${names.map(n => ` ${JSON.stringify(n)}: ${JSON.stringify(shots[n])}`).join(',\n')}\n}\n`);
  // guide/index.html holds the same numbers: room for a picture before it is loaded, and its rings.
  const page = new URL('../../guide/index.html', import.meta.url);
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/<img src="\.\/img\/([\w-]+)\.webp" width="\d+" height="\d+"(?: data-rings="[^"]*")?/g, (all, name) => {
    const s = shots[name]; if (!s) return all;
    return `<img src="./img/${name}.webp" width="${s.w}" height="${s.h}"${s.rings.length ? ` data-rings="${s.rings.map(r => r.join()).join(' ')}"` : ''}`;
  }));
  await studio.close();
}
