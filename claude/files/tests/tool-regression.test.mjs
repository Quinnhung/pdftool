import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';

const readTool = name => fs.readFile(new URL(`../js/${name}`, import.meta.url), 'utf8');
const readSource = name => fs.readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('crop geometry keeps coordinate and dimension bounds enforcement', async () => {
  const source = await readTool('crop.js');
  assert.match(source, /const clamp=\(v,min,max\)=>Math\.max\(min,Math\.min\(max,v\)\)/);
  assert.match(source, /const norm=\(x,y,w,h,pw,ph\)=>/);
  assert.match(source, /clamp\(x,0,pw\)/);
  assert.match(source, /clamp\(y,0,ph\)/);
  assert.match(source, /clamp\(w,1,pw-nx\)/);
  assert.match(source, /clamp\(h,1,ph-ny\)/);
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

test('page number keeps preview, six positions, formats and rotated-page placement', async () => {
  const source = await readTool('pagenum.js');
  for (const token of ['pnPreview', 'bottom-center', 'bottom-left', 'bottom-right', 'top-center', 'top-left', 'top-right']) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(source, /Page \$\{n\}/);
  assert.match(source, /export async function addPageNumbers/);
  assert.match(source, /pageFrame\(/);
  assert.doesNotMatch(source, /pnRotateWarning/);
});

test('page size keeps paper presets, contain/cover modes and draws pages as viewers show them', async () => {
  const source = await readTool('size.js');
  for (const token of ['A4', 'A3', 'A5', 'Letter', 'contain', 'cover', 'export async function buildSizedPdf', 'visualTransform', 'embedPages']) {
    assert.match(source, new RegExp(token));
  }
});

test('text and markdown share the CJK-aware text joiner', async () => {
  const { itemsToText } = await import('../js/text-extract.js');
  assert.equal(itemsToText([{ str: '環境', transform: [10,0,0,10,0,700] }, { str: '保護', transform: [10,0,0,10,20,700] }]), '環境保護');
  assert.equal(itemsToText([{ str: 'Hello', transform: [10,0,0,10,0,700] }, { str: 'world', transform: [10,0,0,10,40,700] }]), 'Hello world');
  assert.equal(itemsToText([{ str: 'Line 1', hasEOL: true, transform: [10,0,0,10,0,700] }, { str: 'Line 2', transform: [10,0,0,10,0,686] }]), 'Line 1\nLine 2');
  assert.equal(itemsToText([{ str: 'A', transform: [10,0,0,10,0,700] }, { str: 'B', transform: [10,0,0,10,0,680] }]), 'A\nB');
  assert.equal(itemsToText([{ str: '第 1 \u2fb4：第\u2f00\u2f8f', transform: [10,0,0,10,0,700] }]), '第 1 頁：第一行');
  assert.equal(itemsToText([{ str: '中文，標點。', transform: [10,0,0,10,0,700] }]), '中文，標點。');
  for (const name of ['text.js', 'markdown.js']) assert.match(await readTool(name), /pdfText\(/);
});

test('pdf.js engine loads the v6 legacy build and its matching worker', async () => {
  const engine = await fs.readFile(new URL('../src/pdf-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /pdfjs-dist\/legacy\/build\/pdf\.mjs/);
  assert.match(engine, /pdfjs-dist\/legacy\/build\/pdf\.worker\.min\.mjs\?url/);
  const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(Number(pkg.dependencies['pdfjs-dist'].split('.')[0]) >= 6);
});

test('tools open and free pdf.js documents through the shared helpers', async () => {
  for (const name of ['core.js', 'crop.js', 'organize-export-fix.js', 'pagenum.js', 'watermark-v285.js', 'watermark.js']) {
    const source = await readTool(name);
    if (name !== 'core.js') assert.match(source, /openPdf\(/, name);
    if (name !== 'core.js') assert.doesNotMatch(source, /\.destroy\?\.\(\)/, name);
  }
  assert.match(await readTool('core.js'), /loadingTasks\.get\(doc\)/);
});

test('organizer prunes PDF cache after destructive file removal', async () => {
  const source = await readTool('organize.js');
  assert.match(source, /import .*prunePDFCache/);
  assert.match(source, /state\.docs=\[\];state\.selected\.clear\(\);prunePDFCache\(\)/);
  assert.match(source, /state\.docs\.splice\(di,1\);state\.selected\.clear\(\);prunePDFCache\(\)/);
});

test('organizer renders thumbnails only near the viewport and cleans rendered PDF pages', async () => {
  const source = await readTool('organize.js');
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /rootMargin:'500px 0px'/);
  assert.match(source, /previewObserver\.observe\(c\)/);
  assert.match(source, /previewObserver\.unobserve\(c\)/);
  assert.match(source, /page\.cleanup\?\.\(\)/);
});

test('organizer export releases source PDF cache at last use', async () => {
  const source = await readTool('organize.js');
  assert.match(source, /const lastUse=new Map\(\)/);
  assert.ok(source.includes("lastUse.set(x.p.file.name+'|'+x.p.file.size+'|'+x.p.file.lastModified,i)"));
  assert.match(source, /if\(lastUse\.get\(k\)===i\)srcCache\.delete\(k\)/);
  assert.match(source, /srcCache\.clear\(\);download\(/);
});

test('organizer page cards defer offscreen layout work', async () => {
  const source = await readSource('src/styles.css');
  assert.match(source, /\.page\{[^}]*content-visibility:auto/);
  assert.match(source, /contain-intrinsic-size:320px 420px/);
});

test('shared file drop supports tool-specific accept types and single-file mode', async () => {
  const source = await readTool('core.js');
  assert.match(source, /export function bindDrop\(id,cb,accept='application\/pdf,image\/jpeg,image\/png',multiple=true\)/);
  assert.match(source, /const accepted=String\(accept\)\.split\(','\)/);
  assert.match(source, /valid=f=>accepted\.some/);
  assert.match(source, /const good=files\.filter\(valid\)/);
  assert.match(source, /檔案格式不符合此工具需求/);
  assert.match(source, /cb\(multiple\?good:good\.slice\(0,1\)\)/);
  assert.match(source, /pick\(multiple,accept,handleFiles\)/);
});

test('all PDF file-driven tools use the shared drop helper', async () => {
  const tools = [
    ['split.js','splitDrop'],
    ['compress.js','cpDrop'],
    ['size.js','szDrop'],
    ['image.js','imgDrop'],
    ['text.js','textDrop'],
    ['pagenum.js','pnDrop'],
    ['markdown.js','mdDrop'],
    ['metadata.js','metaDrop'],
    ['extract-images.js','exDrop'],
    ['crop.js','cropDrop'],
    ['watermark-v285.js','wmDrop']
  ];
  for (const [name,id] of tools) {
    const source = await readTool(name);
    assert.match(source, /bindDrop/);
    assert.match(source, new RegExp(`bindDrop\\('${id}'`));
  }
});

test('organizer integrates page mirror controls and vector transforms', async () => {
  const source = await readTool('organize.js');
  for (const token of ['mirrorH','mirrorV','mirrorB','mirrorReset','horizontal','vertical','both','xScale','yScale','target.drawPage','mirrorTransform','mirrorCss']) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(source, /state\.selected\.size/);
  assert.match(source, /p\.mirror='none'/);
});

test('organizer export keeps PDF pages as vectors and rasterises only as a fallback', async () => {
  const source = await readTool('organize-export-fix.js');
  assert.match(source, /export async function buildOrganizerPdf/);
  assert.match(source, /out\.copyPages\(/);
  assert.match(source, /out\.embedPages\(/);
  assert.match(source, /visualTransform/);
  assert.match(source, /preservedTransform/);
  assert.match(source, /raster:await openPdf\(/);
  assert.doesNotMatch(source, /mirrorCanvas/);
});

test('organizer export supports 1-up, 2-up and 4-up A4 layouts', async () => {
  const source = await readTool('organize-export-fix.js');
  for (const token of ['nupMode','nupOrientation','nupGap','nupMargin','A4','portrait','landscape','auto','gridFor','fitIntoCell','cols:2,rows:1','cols:1,rows:2','cols:2,rows:2']) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(source, /mode===1/);
  assert.match(source, /mode===2/);
  assert.match(source, /mode===4/);
  assert.match(source, /target\.drawPage\(/);
});

test('organizer UX groups page actions and disables selection-dependent actions', async () => {
  const source = await readTool('organize-ux.js');
  assert.match(source, /makeGroup\('選取'/);
  assert.match(source, /makeGroup\('排序'/);
  assert.match(source, /makeGroup\('頁面變形'/);
  assert.match(source, /makeGroup\('頁面管理'/);
  assert.match(source, /\['front','back','rot','mirrorH','mirrorV','mirrorB','mirrorReset','dup','exc'\]/);
  assert.match(source, /button\.disabled=count===0/);
  assert.match(source, /已選取，可直接套用頁面操作/);
});

test('app keeps mirror out of the top-level lazy tool registry and composes organizer UX layers', async () => {
  const source = await readTool('app.js');
  assert.doesNotMatch(source, /mirror:\(\)=>import\('\.\/mirror\.js'\)/);
  assert.match(source, /organize:\(\)=>Promise\.all\(\[import\('\.\/organize\.js'\),import\('\.\/organize-export-fix\.js'\),import\('\.\/organize-ux\.js'\)\]\)/);
  assert.match(source, /ux\.wrapOrganize\(fix\.wrapOrganize\(base\.renderOrganize\)\)/);
});

test('page mirror is integrated into the organizer rather than main navigation', async () => {
  const index = await readSource('index.html');
  const organize = await readTool('organize.js');
  assert.doesNotMatch(index, /data-tool="mirror"/);
  assert.match(index, /data-tool="organize"[^>]*>整理 \/ 合併<\/button>/);
  assert.match(organize, /水平鏡像/);
  assert.match(organize, /垂直鏡像/);
  assert.match(organize, /雙向鏡像/);
});
