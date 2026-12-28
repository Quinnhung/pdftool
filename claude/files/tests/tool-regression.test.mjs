import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';

const readTool = name => fs.readFile(new URL(`../js/${name}`, import.meta.url), 'utf8');
const readSource = name => fs.readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('the home screen loads only the shell; the workspace and PDF engines load on demand', async () => {
  const app = await readTool('app.js');
  const staticImports = [...app.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]);
  assert.deepEqual(staticImports.sort(), ['../src/start-over.js', './core.js', './icons.js', './update.js']);
  assert.match(app, /import\('\.\/workspace\.js'\)/);
  assert.match(app, /import\('\.\.\/src\/pdf-engine\.js'\)/);
  const index = await readSource('index.html');
  assert.doesNotMatch(index, /data-tool=/);
  assert.doesNotMatch(index, /test-plan/); // the checklist page is reached by its URL only
  assert.match(index, /<main id="app">/);
});

test('the home screen offers the six task shortcuts', async () => {
  const app = await readTool('app.js');
  for (const id of ['merge', 'compress', 'images', 'photos', 'stamp', 'text']) assert.match(app, new RegExp(`id:'${id}'`));
  assert.match(app, /state\.pendingAddOp=!!t\.addOp/);
});

test('one broken file does not stop the others from loading', async () => {
  const app = await readTool('app.js');
  assert.match(app, /for\(const f of supported\)\{\s*try\{docs\.push\(\.\.\.await readFiles\(\[f\]\)\)\}/);
  assert.match(app, /無法讀取：/);
});

test('text extraction keeps the CJK-aware joiner', async () => {
  const { itemsToText } = await import('../js/text-extract.js');
  assert.equal(itemsToText([{ str: '環境', transform: [10,0,0,10,0,700] }, { str: '保護', transform: [10,0,0,10,20,700] }]), '環境保護');
  assert.equal(itemsToText([{ str: 'Hello', transform: [10,0,0,10,0,700] }, { str: 'world', transform: [10,0,0,10,40,700] }]), 'Hello world');
  assert.equal(itemsToText([{ str: 'Line 1', hasEOL: true, transform: [10,0,0,10,0,700] }, { str: 'Line 2', transform: [10,0,0,10,0,686] }]), 'Line 1\nLine 2');
  assert.equal(itemsToText([{ str: 'A', transform: [10,0,0,10,0,700] }, { str: 'B', transform: [10,0,0,10,0,680] }]), 'A\nB');
  assert.equal(itemsToText([{ str: '第 1 \u2fb4：第\u2f00\u2f8f', transform: [10,0,0,10,0,700] }]), '第 1 頁：第一行');
  // Chrome-made PDFs with Noto CJK: radicals from the supplement block too (⻑ 長, ⻘ 青, ⻝ 食, ⻚ 页)
  assert.equal(itemsToText([{ str: '\u2ed1方形、\u2ed8色、\u2edd物、\u2eda面', transform: [10,0,0,10,0,700] }]), '長方形、青色、食物、页面');
  assert.equal(itemsToText([{ str: '中文，標點。', transform: [10,0,0,10,0,700] }]), '中文，標點。');
  assert.match(await readTool('pipeline.js'), /pdfText\(doc\)/);
});

test('pdf.js engine loads the v6 legacy build and its matching worker', async () => {
  const engine = await fs.readFile(new URL('../src/pdf-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /pdfjs-dist\/legacy\/build\/pdf\.mjs/);
  assert.match(engine, /pdfjs-dist\/legacy\/build\/pdf\.worker\.min\.mjs\?url/);
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(Number(pkg.dependencies['pdfjs-dist'].split('.')[0]) >= 6);
});

test('pdf.js documents are opened and freed through the shared helpers', async () => {
  for (const name of ['build-pages.js', 'pipeline.js', 'panel-ops.js']) {
    const source = await readTool(name);
    assert.match(source, /openPdf\(/, name);
    assert.match(source, /closePdf\(/, name);
    assert.doesNotMatch(source, /\.destroy\?\.\(\)/, name);
  }
  assert.match(await readTool('core.js'), /loadingTasks\.get\(doc\)/);
  // pdf.js takes ownership of the data it is given: the editor preview hands it a copy.
  assert.match(await readTool('panel-ops.js'), /openPdf\(bytes\.slice\(\)\)/);
});

test('page thumbnails render only near the viewport and free rendered pages', async () => {
  const source = await readTool('workspace.js');
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /rootMargin:'600px 0px'/);
  assert.match(source, /previewObserver\?\.unobserve\(entry\.target\)/);
  assert.match(source, /page\.cleanup\?\.\(\)/);
  assert.match(source, /renderTask\?\.cancel|task\?\.cancel\?\.\(\)/);
  // With 加工 switched on, thumbnails come from the same steps as the download.
  assert.match(source, /await processPages\(kept,state\.ops,/);
  assert.match(source, /const THUMB_LIMIT=\d+/);
});

test('the workspace prunes the PDF cache whenever files or pages leave it', async () => {
  const source = await readTool('workspace.js');
  for (const fn of ['deleteSelected', 'clearAll', 'removeFile']) {
    const body = source.slice(source.indexOf(`function ${fn}(`), source.indexOf('\n}', source.indexOf(`function ${fn}(`)));
    assert.match(body, /prunePDFCache\(\)/, fn);
    assert.match(body, /checkpoint\(\)/, fn); // and can be undone
  }
});

test('page actions include every mirror mode and the keyboard shortcuts', async () => {
  const source = await readTool('workspace.js');
  for (const id of ['rot', 'mirror', 'mirrorH', 'mirrorV', 'mirrorB', 'mirrorReset', 'dup', 'exc', 'front', 'back', 'del', 'clearSel', 'all', 'add', 'clear', 'undo', 'redo', 'export', 'summary', 'pages']) {
    assert.match(source, new RegExp(`id="${id}"`), id);
  }
  const onKey = source.slice(source.indexOf('function onKey('));
  for (const token of ["e.key==='Delete'", "e.key==='Backspace'", "k==='z'", "k==='y'", "k==='a'", "k==='escape'", "dialog[open]", 'input,textarea,select']) {
    assert.ok(onKey.includes(token), token);
  }
});

test('the built pages keep PDF content as vectors and rasterises only as a fallback', async () => {
  const source = await readTool('build-pages.js');
  assert.match(source, /export async function buildPages/);
  assert.match(source, /out\.copyPages\(/);
  assert.match(source, /out\.embedPages\(/);
  assert.match(source, /visualTransform/);
  assert.match(source, /preservedTransform/);
  assert.match(source, /raster:await openPdf\(/);
  assert.doesNotMatch(source, /mirrorCanvas/);
});

test('N-up output supports 1, 2 and 4 pages per A4 sheet', async () => {
  const source = await readTool('build-pages.js');
  for (const token of ['A4', 'portrait', 'landscape', 'auto', 'gridFor', 'fitIntoCell', 'cols:2,rows:1', 'cols:1,rows:2', 'cols:2,rows:2']) {
    assert.ok(source.includes(token), token);
  }
  assert.match(source, /mode===2/);
  assert.match(source, /mode===4/);
  assert.match(source, /target\.drawPage\(/);
});

test('the pipeline applies 加工 before N-up and compression, and clears document information last', async () => {
  const source = await readTool('pipeline.js');
  const pdf = source.slice(source.indexOf("if(output.fmt==='pdf'){"), source.indexOf("if(output.fmt==='split'){"));
  const order = ['nUp(', 'compress(', 'finishPdf('].map(token => pdf.indexOf(token));
  assert.ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2], String(order));
  // Compression never makes the file bigger, unless the pages have to be pictures to be rid of what was cut off.
  assert.match(pdf, /smaller=small\.length<bytes\.length/);
  assert.match(pdf, /if\(smaller\|\|cutsOff\(ops\)\)bytes=small/);
  assert.match(source, /for\(const type of APPLY_ORDER\)/);
});

test('page size keeps paper presets, fit modes and draws pages as viewers show them', async () => {
  const source = await readTool('size.js');
  for (const token of ['A4', 'A3', 'A5', 'Letter', 'contain', 'cover', "orientation==='auto'", 'export async function buildSizedPdf', 'visualTransform', 'embedPages']) {
    assert.ok(source.includes(token), token);
  }
});

test('page cards defer offscreen layout work', async () => {
  const source = await readSource('src/styles.css');
  assert.match(source, /\.page\{[^}]*content-visibility:auto/);
  assert.match(source, /contain-intrinsic-size:150px 230px/);
});
