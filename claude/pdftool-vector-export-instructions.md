# pdftool 修改指令：整理 / 合併改為向量匯出（給 ChatGPT 執行）

> 目標 repo：**Quinnhung/pdftool**，基準：`main` 的 commit `838ce11`（PR #2 合併後）。
> 這些修改已在另一個環境完整驗證：單元測試 32 項、build、bundle check、E2E 42 項（桌面＋手機）全部通過；新的匯出測試以 PDF.js 為基準比對 160 種旋轉／鏡像組合。

## 執行規則（請嚴格遵守）

1. 從 `main` 建立新分支 **`feat/organizer-vector-export`**，所有修改提交到這個分支；完成後開 Pull Request 到 `main`。**不要直接改 main，也不要自己合併 PR。**
2. 只修改下面列出的 8 個檔案。不要重新排版、不要調整縮排、不要把壓縮成一行的程式碼展開、不要「順便」優化其他地方。
3. 「找到／換成」：「找到」的文字必須**逐字**相符（含全形標點、空白、換行）。找不到或出現不只一次時，請**停止並回報**，不要猜測或改寫。標示「行內文字」的只取代那一段，同一行其他內容保持不變。
4. 「新增檔案」與「整個檔案換成」：完整照貼區塊內容，一行都不能省略或改寫。
5. 這次不需要動 `package-lock.json`、`package.json` 或 `.github/`。

## 步驟 1：新增檔案 `js/pdf-geometry.js`：共用的頁面座標模組（旋轉、鏡像、CropBox）

````js
// Shared page geometry for PDF output.
//
// "Visual" means what a PDF viewer shows: the page after its /Rotate (clockwise)
// has been applied. Matrices use the PDF `cm` layout [a, b, c, d, e, f], which maps
// (x, y) to (a·x + c·y + e, b·x + d·y + f).

export const normalizeRotation = deg => (((Math.round((Number(deg) || 0) / 90) * 90) % 360) + 360) % 360;

export function multiply(m, n) { // m ∘ n: apply n first, then m
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
  ];
}

export function invert(m) {
  const [a, b, c, d, e, f] = m, det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

export function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function rotatedSize(w, h, rotation) {
  const r = normalizeRotation(rotation);
  return r === 90 || r === 270 ? [h, w] : [w, h];
}

// Content of a w×h box (origin at 0,0) turned clockwise by `rotation`, moved back to the origin.
export function rotationMatrix(w, h, rotation) {
  switch (normalizeRotation(rotation)) {
    case 90: return [0, -1, 1, 0, 0, w];
    case 180: return [-1, 0, 0, -1, w, h];
    case 270: return [0, 1, -1, 0, h, 0];
    default: return [1, 0, 0, 1, 0, 0];
  }
}

// Mirror inside a W×H box, in the visual frame (horizontal = left/right).
export function mirrorMatrix(W, H, mirror = 'none') {
  const h = mirror === 'horizontal' || mirror === 'both';
  const v = mirror === 'vertical' || mirror === 'both';
  return [h ? -1 : 1, 0, 0, v ? -1 : 1, h ? W : 0, v ? H : 0];
}

// Draw a w×h box onto a /Rotate 0 page so it looks rotated (clockwise) and then mirrored.
export function visualTransform(w, h, rotation, mirror = 'none') {
  const [width, height] = rotatedSize(w, h, rotation);
  return { matrix: multiply(mirrorMatrix(width, height, mirror), rotationMatrix(w, h, rotation)), width, height };
}

// Same visual result, but the output page keeps a /Rotate entry instead of turning the content.
export function preservedTransform(w, h, rotation, mirror = 'none') {
  const turn = rotationMatrix(w, h, rotation);
  const [W, H] = rotatedSize(w, h, rotation);
  return { matrix: multiply(invert(turn), multiply(mirrorMatrix(W, H, mirror), turn)), width: w, height: h, rotation: normalizeRotation(rotation) };
}

// Split a quarter-turn/mirror matrix (with optional uniform scale and offset) into the
// translate → rotate (counter-clockwise, degrees) → scale steps that pdf-lib's drawPage /
// drawImage apply.
export function drawOptions(m, scale = 1, dx = 0, dy = 0) {
  const quarter = Math.abs(m[0]) < 1e-9;
  return {
    x: m[4] * scale + dx,
    y: m[5] * scale + dy,
    rotate: quarter ? 90 : 0,
    xScale: (quarter ? m[1] : m[0]) * scale,
    yScale: (quarter ? -m[2] : m[3]) * scale
  };
}

// Visible area of a page: CropBox clipped to MediaBox (what PDF.js renders). Boxes are {x, y, width, height}.
export function visibleBox(mediaBox, cropBox = mediaBox) {
  const norm = b => ({ left: Math.min(b.x, b.x + b.width), bottom: Math.min(b.y, b.y + b.height), right: Math.max(b.x, b.x + b.width), top: Math.max(b.y, b.y + b.height) });
  const m = norm(mediaBox), c = norm(cropBox);
  const box = { left: Math.max(m.left, c.left), bottom: Math.max(m.bottom, c.bottom), right: Math.min(m.right, c.right), top: Math.min(m.top, c.top) };
  const use = box.right > box.left && box.top > box.bottom ? box : m;
  return { ...use, width: use.right - use.left, height: use.top - use.bottom };
}
````

## 步驟 2：整個檔案換成以下內容：`js/organize-export-fix.js`：整理 / 合併匯出改為向量

````js
import {flat,download,toast,setToolBusy} from './core.js';
import {normalizeRotation,visualTransform,preservedTransform,drawOptions,visibleBox} from './pdf-geometry.js';

const A4={portrait:[595.28,841.89],landscape:[841.89,595.28]};
// The Organizer panel is rebuilt on add file / Undo / Redo, so remember the
// chosen output layout here instead of resetting it to 1-up every time.
const layoutState={mode:'1',orientation:'auto',gap:'8',margin:'12'};
let exporting=false;

const fileKey=file=>file.name+'|'+file.size+'|'+file.lastModified;

function readLayout(){
  const mode=document.querySelector('#nupMode')?.value||'1';
  const orientation=document.querySelector('#nupOrientation')?.value||'auto';
  const gap=Math.max(0,Math.min(40,Number(document.querySelector('#nupGap')?.value)||0));
  const margin=Math.max(0,Math.min(40,Number(document.querySelector('#nupMargin')?.value)||0));
  return {mode:Number(mode),orientation,gap,margin};
}

function gridFor(mode,orientation){
  if(mode===2)return orientation==='landscape'?{cols:2,rows:1}:{cols:1,rows:2};
  if(mode===4)return {cols:2,rows:2};
  return {cols:1,rows:1};
}

function cellSize(layout,orientation){
  const [pageWidth,pageHeight]=A4[orientation],{cols,rows}=gridFor(layout.mode,orientation);
  return {pageWidth,pageHeight,cols,rows,cellWidth:(pageWidth-layout.margin*2-layout.gap*(cols-1))/cols,cellHeight:(pageHeight-layout.margin*2-layout.gap*(rows-1))/rows};
}

function fitIntoCell(width,height,cellWidth,cellHeight){
  const scale=Math.min(cellWidth/width,cellHeight/height);
  return {scale,width:width*scale,height:height*scale};
}

// An explicit choice wins; "auto" picks the sheet orientation that shows the first page largest.
function sheetOrientation(layout,first){
  if(layout.orientation==='portrait'||layout.orientation==='landscape')return layout.orientation;
  const fit=orientation=>{const c=cellSize(layout,orientation);return fitIntoCell(first.width,first.height,c.cellWidth,c.cellHeight).scale};
  return fit('landscape')>fit('portrait')+1e-9?'landscape':'portrait';
}

// Fallback for files pdf-lib cannot read (e.g. encrypted): render the unrotated page with PDF.js.
async function renderRasterPage(pdfjsDoc,index){
  const page=await pdfjsDoc.getPage(index+1);
  const base=page.getViewport({scale:1,rotation:0});
  const scale=Math.min(2,Math.sqrt((2400*2400)/(base.width*base.height)));
  const viewport=page.getViewport({scale,rotation:0});
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.ceil(viewport.width));
  canvas.height=Math.max(1,Math.ceil(viewport.height));
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('無法建立頁面影像')),'image/png'));
  canvas.width=canvas.height=0;
  page.cleanup?.();
  return {bytes:await blob.arrayBuffer(),width:base.width,height:base.height,rotation:normalizeRotation(page.rotate)};
}

// Build the Organizer output. PDF pages stay vector (text stays searchable, page size
// unchanged): untouched pages are copied as they are, rotated / mirrored pages are
// embedded and transformed. Only PDFs that pdf-lib cannot read are rasterised.
export async function buildOrganizerPdf({pages,mode=1,orientation='auto',gap=8,margin=12,normalize=true,forceRaster=false}){
  if(!pages?.length)throw Error('沒有可匯出的頁面');
  const out=await PDFLib.PDFDocument.create();
  const sources=new Map();
  let rasterPages=0,sheet=null;
  try{
    for(const p of pages){
      if(!p.file)throw Error('頁面來源檔案遺失，無法匯出');
      if(p.file.type!=='application/pdf'||sources.has(fileKey(p.file)))continue;
      const bytes=await p.file.arrayBuffer();
      let doc=null;
      if(!forceRaster){try{doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false})}catch{doc=null}}
      sources.set(fileKey(p.file),doc?{doc}:{raster:await pdfjsLib.getDocument({data:new Uint8Array(bytes)}).promise});
    }

    const items=[];
    for(const p of pages){
      const userRotation=normalizeRotation(p.rotation||0),mirror=p.mirror||'none';
      if(p.file.type==='application/pdf'){
        const src=sources.get(fileKey(p.file));
        if(src.doc){
          const page=src.doc.getPage(p.sourceIndex),box=visibleBox(page.getMediaBox(),page.getCropBox());
          items.push({kind:'pdf',src,index:p.sourceIndex,page,box,width:box.width,height:box.height,rotation:normalizeRotation(page.getRotation().angle+userRotation),mirror});
        }else{
          const raster=await renderRasterPage(src.raster,p.sourceIndex);
          rasterPages++;
          items.push({kind:'image',bytes:raster.bytes,png:true,width:raster.width,height:raster.height,rotation:normalizeRotation(raster.rotation+userRotation),mirror});
        }
      }else{
        items.push({kind:'image',bytes:await p.file.arrayBuffer(),png:p.file.type==='image/png',rotation:userRotation,mirror});
      }
    }

    // Copy or embed once per source file so shared fonts and images are only copied once.
    const oneUp=mode===1;
    items.forEach(item=>{if(item.kind==='pdf')item.copy=oneUp&&item.mirror==='none'&&(!normalize||item.rotation===0)});
    for(const src of new Set(items.filter(i=>i.kind==='pdf').map(i=>i.src))){
      const copyItems=items.filter(i=>i.src===src&&i.copy),embedItems=items.filter(i=>i.src===src&&!i.copy);
      if(copyItems.length)(await out.copyPages(src.doc,copyItems.map(i=>i.index))).forEach((copied,n)=>{copyItems[n].copied=copied});
      if(embedItems.length)(await out.embedPages(embedItems.map(i=>i.page),embedItems.map(i=>({left:i.box.left,bottom:i.box.bottom,right:i.box.right,top:i.box.top})))).forEach((embedded,n)=>{embedItems[n].embedded=embedded});
    }
    for(const item of items){
      if(item.kind!=='image')continue;
      item.image=item.png?await out.embedPng(item.bytes):await out.embedJpg(item.bytes);
      item.bytes=null;
      if(item.width===undefined){item.width=item.image.width;item.height=item.image.height}
    }

    const place=(target,item,matrix,scale=1,dx=0,dy=0)=>{
      const o=drawOptions(matrix,scale,dx,dy),rotate=PDFLib.degrees(o.rotate);
      if(item.kind==='pdf')target.drawPage(item.embedded,{x:o.x,y:o.y,rotate,xScale:o.xScale,yScale:o.yScale});
      else target.drawImage(item.image,{x:o.x,y:o.y,rotate,width:o.xScale*item.width,height:o.yScale*item.height});
    };

    if(oneUp){
      for(const item of items){
        if(item.copy){out.addPage(item.copied).setRotation(PDFLib.degrees(item.rotation));continue}
        const t=normalize?visualTransform(item.width,item.height,item.rotation,item.mirror):preservedTransform(item.width,item.height,item.rotation,item.mirror);
        const target=out.addPage([t.width,t.height]);
        place(target,item,t.matrix);
        target.setRotation(PDFLib.degrees(normalize?0:t.rotation));
      }
    }else{
      const layout={mode,orientation,gap,margin};
      sheet=sheetOrientation(layout,visualTransform(items[0].width,items[0].height,items[0].rotation));
      const {pageWidth,pageHeight,cols,rows,cellWidth,cellHeight}=cellSize(layout,sheet);
      if(cellWidth<=0||cellHeight<=0)throw Error('邊界或間距設定過大');
      let target=null;
      items.forEach((item,i)=>{
        const slot=i%(cols*rows),col=slot%cols,row=Math.floor(slot/cols);
        if(slot===0)target=out.addPage([pageWidth,pageHeight]);
        const t=visualTransform(item.width,item.height,item.rotation,item.mirror),fit=fitIntoCell(t.width,t.height,cellWidth,cellHeight);
        const x=margin+col*(cellWidth+gap)+(cellWidth-fit.width)/2;
        const y=pageHeight-margin-row*(cellHeight+gap)-(cellHeight-fit.height)/2-fit.height;
        place(target,item,t.matrix,fit.scale,x,y);
      });
    }
    return {bytes:await out.save(),rasterPages,sheet};
  }finally{
    for(const src of sources.values())src.raster?.destroy?.();
  }
}

function installNupControls(){
  const exportButton=document.querySelector('#export');
  if(!exportButton||document.querySelector('#nupControls'))return;
  const wrap=document.createElement('div');
  wrap.id='nupControls';
  wrap.className='mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-slate-50 p-2 text-sm dark:bg-slate-950';
  wrap.innerHTML=`<span class="font-medium">輸出版面</span><select id="nupMode" class="rounded-lg border bg-white px-2 py-1.5 dark:bg-slate-900"><option value="1">單頁（1-up）</option><option value="2">2-up</option><option value="4">4-up</option></select><select id="nupOrientation" class="rounded-lg border bg-white px-2 py-1.5 dark:bg-slate-900"><option value="auto">方向：自動</option><option value="portrait">直向</option><option value="landscape">橫向</option></select><label class="flex items-center gap-1">間距 <input id="nupGap" class="w-16 rounded-lg border px-2 py-1.5 dark:bg-slate-900" type="number" min="0" max="40" value="8"> pt</label><label class="flex items-center gap-1">邊界 <input id="nupMargin" class="w-16 rounded-lg border px-2 py-1.5 dark:bg-slate-900" type="number" min="0" max="40" value="12"> pt</label><span class="text-xs text-slate-500">2-up／4-up 使用 A4 輸出頁，原頁等比例縮放並置中。</span>`;
  exportButton.parentElement.parentElement.insertBefore(wrap,exportButton.parentElement);
  [['nupMode','mode'],['nupOrientation','orientation'],['nupGap','gap'],['nupMargin','margin']].forEach(([id,key])=>{
    const el=wrap.querySelector('#'+id);
    if(!el)return;
    el.value=layoutState[key];
    const save=()=>{layoutState[key]=el.value};
    el.addEventListener('input',save);
    el.addEventListener('change',save);
  });
}

async function exportOrganizer(){
  if(exporting)return;
  const pages=flat().filter(x=>x.p.keep).map(x=>x.p);
  if(!pages.length)return toast('沒有可匯出的頁面');
  const button=document.querySelector('#export');
  const layout=readLayout(),normalize=document.querySelector('#normalizeRotate')?.checked!==false;
  exporting=true;
  setToolBusy(button,true,'匯出中…');
  try{
    const {bytes,rasterPages,sheet}=await buildOrganizerPdf({pages,...layout,normalize});
    download(new Blob([bytes],{type:'application/pdf'}),'merged.pdf');
    const detail=layout.mode===1?(normalize?'Rotate／鏡像已套用':'保留 Rotate 記錄'):`${layout.mode}-up／${layout.orientation==='auto'?`自動方向：${sheet==='landscape'?'橫向':'直向'}`:layout.orientation==='portrait'?'直向':'橫向'}`;
    toast(`PDF 匯出完成（${detail}）${rasterPages?`；${rasterPages} 頁的檔案無法直接讀取（例如加密），改以影像輸出`:''}`);
  }catch(e){toast('匯出失敗：'+e.message);console.error(e)}
  finally{exporting=false;setToolBusy(button,false)}
}

export function wrapOrganize(renderOrganize){
  return ctx=>{
    renderOrganize(ctx);
    installNupControls();
    const button=document.querySelector('#export');
    if(button)button.onclick=exportOrganizer;
  };
}
````

## 步驟 3：修改 `js/organize.js`：縮圖套用 PDF 原本的方向與圖片旋轉（2 處）

**3-1 找到（行內文字：只取代這一段，前後同一行的其他內容保持不變）：**

````js
v=page.getViewport({scale:.35,rotation:pg.rotation})
````

**3-1 換成：**

````js
v=page.getViewport({scale:.35,rotation:(page.rotate+pg.rotation)%360})
````

**3-2 找到（行內文字：只取代這一段，前後同一行的其他內容保持不變）：**

````js
const s=Math.min(1,400/img.width);c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height)
````

**3-2 換成：**

````js
const s=Math.min(1,400/Math.max(img.width,img.height)),w=img.width*s,h=img.height*s,r=((pg.rotation%360)+360)%360,q=r===90||r===270,g=c.getContext('2d');c.width=q?h:w;c.height=q?w:h;g.translate(c.width/2,c.height/2);g.rotate(r*Math.PI/180);g.drawImage(img,-w/2,-h/2,w,h)
````

## 步驟 4：新增檔案 `tests/pdf-geometry.test.mjs`：座標模組的單元測試

````js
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
````

## 步驟 5：新增檔案 `tests/e2e/organizer-export.spec.mjs`：匯出行為測試（以 PDF.js 為基準）

````js
import { test, expect } from '@playwright/test';
import { dropFile, makePngBytes } from './helpers.mjs';

// The export is checked against PDF.js: wherever PDF.js shows a marker on the source page
// (with the page's /Rotate plus the user's rotation, then mirrored), the exported page must
// show the same marker in the same place.

async function openOrganizer(page) {
  await page.goto('/');
  await page.locator('#drop').waitFor();
  await expect.poll(() => page.evaluate(() => Boolean(window.PDFLib && window.pdfjsLib))).toBe(true);
  await page.evaluate(installHelpers);
}

// Runs inside the page.
function installHelpers() {
  const CYCLE = ['TL', 'TR', 'BR', 'BL'];
  const open = bytes => window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  window.__t = {
    ROTATIONS: [0, 90, 180, 270],
    MIRRORS: ['none', 'horizontal', 'vertical', 'both'],
    file: (bytes, name = 'src.pdf', type = 'application/pdf') => new File([new Uint8Array(bytes)], name, { type, lastModified: 1 }),
    mirrorPoint([x, y], mirror) {
      return [mirror === 'horizontal' || mirror === 'both' ? 1 - x : x, mirror === 'vertical' || mirror === 'both' ? 1 - y : y];
    },
    corner(corner, rotation, mirror) {
      let c = CYCLE[(CYCLE.indexOf(corner) + rotation / 90) % 4];
      if (mirror === 'horizontal' || mirror === 'both') c = { TL: 'TR', TR: 'TL', BR: 'BL', BL: 'BR' }[c];
      if (mirror === 'vertical' || mirror === 'both') c = { TL: 'BL', BL: 'TL', TR: 'BR', BR: 'TR' }[c];
      return c;
    },
    // A4 page: red top-left quadrant plus three text markers, then crop box and /Rotate.
    async markerPdf({ rotate = 0, crop = null, labels = null, pages = 1 } = {}) {
      const { PDFDocument, StandardFonts, degrees, rgb } = window.PDFLib;
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      for (let i = 1; i <= pages; i++) {
        const page = doc.addPage([595.28, 841.89]);
        page.drawRectangle({ x: 0, y: 420.95, width: 297.64, height: 420.94, color: rgb(1, 0, 0) });
        if (labels) page.drawText(labels[i - 1], { x: 60, y: 760, size: 18, font });
        else {
          page.drawText('TOPLEFT', { x: 60, y: 760, size: 18, font });
          page.drawText('BOTTOMRIGHT', { x: 400, y: 90, size: 18, font });
          page.drawText('CENTER', { x: 270, y: 420, size: 18, font });
        }
        if (crop) page.setCropBox(...crop);
        page.setRotation(degrees(rotate));
      }
      return Array.from(await doc.save());
    },
    // Where each text marker appears on screen, as fractions of the visible page.
    async markers(bytes, pageNumber = 1, rotation) {
      const doc = await open(bytes);
      try {
        const page = await doc.getPage(pageNumber);
        const vp = page.getViewport({ scale: 1, rotation: rotation ?? page.rotate });
        const { items } = await page.getTextContent();
        const pos = {};
        for (const item of items) {
          if (!item.str.trim()) continue;
          const [x, y] = window.pdfjsLib.Util.applyTransform([item.transform[4], item.transform[5]], vp.transform);
          pos[item.str] = [x / vp.width, y / vp.height];
        }
        return { pos, width: vp.width, height: vp.height, rotate: page.rotate, pages: doc.numPages };
      } finally {
        await doc.destroy();
      }
    },
    // Which quadrants of the rendered page are red.
    async redQuadrants(bytes, rotation) {
      const doc = await open(bytes);
      try {
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 0.5, rotation: rotation ?? page.rotate });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const red = (fx, fy) => {
          const [r, g, b] = ctx.getImageData(Math.floor(canvas.width * fx), Math.floor(canvas.height * fy), 1, 1).data;
          return r > 200 && g < 90 && b < 90;
        };
        return Object.entries({ TL: [0.25, 0.25], TR: [0.75, 0.25], BR: [0.75, 0.75], BL: [0.25, 0.75] }).filter(([, p]) => red(...p)).map(([k]) => k);
      } finally {
        await doc.destroy();
      }
    },
    async quadrantPng() {
      const canvas = document.createElement('canvas');
      canvas.width = 60;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 60, 40);
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, 30, 20);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }
  };
}

test('1-up export keeps text and page size and matches PDF.js for every /Rotate, rotation, mirror and Rotate mode', async ({ page }) => {
  test.setTimeout(120_000);
  await openOrganizer(page);
  const failures = await page.evaluate(async () => {
    const t = window.__t, failures = [];
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const cases = [];
    for (const srcRot of t.ROTATIONS) for (const userRot of t.ROTATIONS) for (const mirror of t.MIRRORS) for (const normalize of [true, false]) cases.push({ srcRot, userRot, mirror, normalize, crop: null });
    for (const srcRot of t.ROTATIONS) for (const userRot of [0, 90]) for (const mirror of ['none', 'horizontal']) for (const normalize of [true, false]) cases.push({ srcRot, userRot, mirror, normalize, crop: [30, 60, 540, 760] });
    const sources = new Map();
    for (const c of cases) {
      const key = `${c.srcRot}|${c.crop}`;
      if (!sources.has(key)) sources.set(key, await t.markerPdf({ rotate: c.srcRot, crop: c.crop }));
      const src = sources.get(key);
      const ref = await t.markers(src, 1, (c.srcRot + c.userRot) % 360);
      const { bytes, rasterPages } = await buildOrganizerPdf({ pages: [{ file: t.file(src), sourceIndex: 0, rotation: c.userRot, mirror: c.mirror }], normalize: c.normalize });
      const got = await t.markers(bytes);
      const label = JSON.stringify(c);
      if (rasterPages) failures.push(`${label}: unexpectedly rasterised`);
      if (Math.abs(got.width - ref.width) > 0.5 || Math.abs(got.height - ref.height) > 0.5) failures.push(`${label}: size ${got.width}×${got.height}, expected ${ref.width}×${ref.height}`);
      const wantRotate = c.normalize ? 0 : (c.srcRot + c.userRot) % 360;
      if (got.rotate !== wantRotate) failures.push(`${label}: /Rotate ${got.rotate}, expected ${wantRotate}`);
      for (const [name, point] of Object.entries(ref.pos)) {
        const want = t.mirrorPoint(point, c.mirror), have = got.pos[name];
        if (!have) failures.push(`${label}: text "${name}" missing`);
        else if (Math.abs(have[0] - want[0]) > 0.01 || Math.abs(have[1] - want[1]) > 0.01) failures.push(`${label}: "${name}" at ${have.map(v => v.toFixed(3))}, expected ${want.map(v => v.toFixed(3))}`);
      }
    }
    return { failures, cases: cases.length };
  });
  expect(failures.cases).toBe(160);
  expect(failures.failures).toEqual([]);
});

test('2-up and 4-up place pages in reading order and auto-pick the better sheet orientation', async ({ page }) => {
  await openOrganizer(page);
  const result = await page.evaluate(async () => {
    const t = window.__t;
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const src = await t.markerPdf({ pages: 5, labels: ['P1', 'P2', 'P3', 'P4', 'P5'] });
    const file = t.file(src);
    const pages = [0, 1, 2, 3, 4].map(i => ({ file, sourceIndex: i, rotation: i === 1 ? 90 : 0, mirror: 'none' }));
    const summary = async (mode) => {
      const { bytes, sheet } = await buildOrganizerPdf({ pages, mode, orientation: 'auto' });
      const first = await t.markers(bytes, 1), out = { sheet, pages: first.pages, size: [Math.round(first.width), Math.round(first.height)], pos: {} };
      for (let n = 1; n <= first.pages; n++) Object.assign(out.pos, Object.fromEntries(Object.entries((await t.markers(bytes, n)).pos).map(([k, v]) => [k, [n, ...v.map(x => (x < 0.5 ? 'low' : 'high'))]])));
      return out;
    };
    return { two: await summary(2), four: await summary(4) };
  });
  // Each label sits near the top-left of its source page; P2 is turned 90° (its corner moves to the top-right of its cell).
  expect(result.two).toEqual({ sheet: 'landscape', pages: 3, size: [842, 595], pos: { P1: [1, 'low', 'low'], P2: [1, 'high', 'low'], P3: [2, 'low', 'low'], P4: [2, 'high', 'low'], P5: [3, 'low', 'low'] } });
  expect(result.four).toEqual({ sheet: 'portrait', pages: 2, size: [595, 842], pos: { P1: [1, 'low', 'low'], P2: [1, 'high', 'low'], P3: [1, 'low', 'high'], P4: [1, 'high', 'high'], P5: [2, 'low', 'low'] } });
});

test('image pages and the raster fallback follow the same rotation and mirror rules', async ({ page }) => {
  test.setTimeout(120_000);
  await openOrganizer(page);
  const failures = await page.evaluate(async () => {
    const t = window.__t, failures = [];
    const { buildOrganizerPdf } = await import('/js/organize-export-fix.js');
    const png = await t.quadrantPng();
    for (const rotation of t.ROTATIONS) for (const mirror of t.MIRRORS) for (const normalize of [true, false]) {
      const { bytes } = await buildOrganizerPdf({ pages: [{ file: t.file(png, 'q.png', 'image/png'), sourceIndex: 0, rotation, mirror }], normalize });
      const want = [t.corner('TL', rotation, mirror)], have = await t.redQuadrants(bytes);
      const size = await t.markers(bytes), wantSize = rotation % 180 ? [40, 60] : [60, 40];
      if (JSON.stringify(have) !== JSON.stringify(want)) failures.push(`image r=${rotation} ${mirror} normalize=${normalize}: red at ${have}, expected ${want}`);
      if (Math.round(size.width) !== wantSize[0] || Math.round(size.height) !== wantSize[1]) failures.push(`image r=${rotation} ${mirror}: size ${size.width}×${size.height}`);
    }
    for (const srcRot of t.ROTATIONS) {
      const src = await t.markerPdf({ rotate: srcRot });
      for (const userRot of [0, 90]) for (const mirror of t.MIRRORS) {
        const ref = await t.markers(src, 1, (srcRot + userRot) % 360);
        const refRed = await t.redQuadrants(src, (srcRot + userRot) % 360);
        const { bytes, rasterPages } = await buildOrganizerPdf({ pages: [{ file: t.file(src), sourceIndex: 0, rotation: userRot, mirror }], forceRaster: true });
        const have = await t.redQuadrants(bytes), size = await t.markers(bytes);
        const want = refRed.map(c => t.corner(c, 0, mirror));
        const label = `raster src=${srcRot} user=${userRot} ${mirror}`;
        if (rasterPages !== 1) failures.push(`${label}: rasterPages=${rasterPages}`);
        if (JSON.stringify(have) !== JSON.stringify(want)) failures.push(`${label}: red at ${have}, expected ${want}`);
        if (Math.abs(size.width - ref.width) > 0.5 || Math.abs(size.height - ref.height) > 0.5) failures.push(`${label}: size ${size.width}×${size.height}, expected ${ref.width}×${ref.height}`);
      }
    }
    return failures;
  });
  expect(failures).toEqual([]);
});

test('Organizer thumbnails show the PDF page /Rotate and the rotation of image pages', async ({ page }) => {
  await openOrganizer(page);
  const rotated = await page.evaluate(async () => {
    const { PDFDocument, degrees } = window.PDFLib;
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]).setRotation(degrees(90));
    return Array.from(await doc.save());
  });
  await dropFile(page, '#drop', { name: 'rotated.pdf', bytes: rotated });
  await expect(page.locator('.page')).toHaveCount(1);
  const size = index => page.locator('.page canvas').nth(index).evaluate(c => [c.width, c.height]);
  await expect.poll(async () => { const [w, h] = await size(0); return h !== 150 && w > h; }).toBe(true);

  await dropFile(page, '#drop', { name: 'wide.png', type: 'image/png', bytes: Array.from(makePngBytes(32, 24)) });
  await expect(page.locator('.page')).toHaveCount(2);
  await page.locator('.page').nth(1).click();
  await page.locator('#rot').click();
  await expect(page.locator('.page').nth(1)).toContainText('90°');
  await expect.poll(async () => { const [w, h] = await size(1); return w === 24 && h === 32; }).toBe(true);
});
````

## 步驟 6：修改 `tests/tool-regression.test.mjs`：更新兩個描述舊匯出方式的測試（2 處）

**6-1 找到：**

````js
test('organizer export uses PDF.js rasterization for reliable rotate and mirror output', async () => {
  const source = await readTool('organize-export-fix.js');
  assert.match(source, /pdfjsLib\.getDocument/);
  assert.match(source, /getViewport\(\{scale,rotation\}\)/);
  assert.match(source, /sourceRotation\+rotation/);
  assert.match(source, /mirrorCanvas\(canvas,mirror\)/);
  assert.match(source, /out\.embedPng/);
  assert.match(source, /target\.drawImage/);
  assert.match(source, /target\.setRotation\(PDFLib\.degrees\(0\)\)/);
  assert.doesNotMatch(source, /embedPage\(src,undefined,opt\.matrix\)/);
});
````

**6-1 換成：**

````js
test('organizer export keeps PDF pages as vectors and rasterises only as a fallback', async () => {
  const source = await readTool('organize-export-fix.js');
  assert.match(source, /export async function buildOrganizerPdf/);
  assert.match(source, /out\.copyPages\(/);
  assert.match(source, /out\.embedPages\(/);
  assert.match(source, /visualTransform/);
  assert.match(source, /preservedTransform/);
  assert.match(source, /pdfjsLib\.getDocument/);
  assert.doesNotMatch(source, /mirrorCanvas/);
});
````

**6-2 找到：**

````js
  assert.match(source, /target\.drawImage\(image/);
````

**6-2 換成：**

````js
  assert.match(source, /target\.drawPage\(/);
````

## 步驟 7：修改 `history.md`：新增變更紀錄（插在第一行標題下方）（1 處）

**7-1 找到：**

````markdown
# Qu's PDF 工作台｜變更歷程

````

**7-1 換成：**

````markdown
# Qu's PDF 工作台｜變更歷程

## 2026-12-02 — V3.2.3 第十四階段：整理 / 合併改為向量匯出
- 整理 / 合併匯出不再把每頁轉成圖片：文字可搜尋、可選取，頁面尺寸與原檔相同（舊版會放大 1.75 倍）。不需轉向或鏡像的頁面直接複製，連結等註解一併保留。
- 新增共用座標模組 `js/pdf-geometry.js`，集中處理 /Rotate、使用者旋轉、鏡像與 CropBox；之後頁面尺寸、裁切、浮水印、頁碼也會改用它。
- 「轉向後 Rotate 歸 0」恢復作用：取消勾選時，輸出保留 Rotate 記錄。
- 縮圖改為套用 PDF 本身的 /Rotate，圖片頁也會顯示使用者旋轉，與輸出一致。
- 2-up / 4-up 改用同一套向量流程；「自動方向」改為選擇頁面能放得最大的紙張方向（直向頁面的 2-up 改用橫向紙張）。
- 只有 pdf-lib 無法讀取的檔案（例如加密 PDF）才改以影像輸出，並維持原始頁面尺寸；完成訊息會註明影像輸出的頁數。
- 不再把每頁畫面暫存在記憶體；本機 40 頁文件匯出約 0.3 秒，輸出檔比原檔小。
- 測試：新增 `tests/pdf-geometry.test.mjs`；新增 `tests/e2e/organizer-export.spec.mjs`，以 PDF.js 為基準比對 160 種 /Rotate × 旋轉 × 鏡像 × Rotate 模式（含 CropBox）組合的文字位置、頁面尺寸與文字保留，並涵蓋 N-up、圖片頁、影像備援與縮圖方向。本機單元測試 32 項、E2E 42 項（chromium + mobile-chromium）全數通過。

````

## 步驟 8：修改 `Roadmap.md`：更新接手摘要（2 處）

**8-1 找到：**

````markdown
- V3.2.3 第十三階段：CI 修復（npm 產生的 lockfile、E2E 穩定化）與 P0 修正（轉圖片／圖片擷取的 JSZip 載入、圖片擷取影像讀取、Undo 保留 N-up、匯出防連點）；本機 34 項 E2E 通過。
````

**8-1 換成：**

````markdown
- V3.2.3 第十三階段：CI 修復（npm 產生的 lockfile、E2E 穩定化）與 P0 修正（轉圖片／圖片擷取的 JSZip 載入、圖片擷取影像讀取、Undo 保留 N-up、匯出防連點）；本機 34 項 E2E 通過。
- V3.2.3 第十四階段：整理 / 合併改為向量匯出（文字保留、頁面尺寸正確、Rotate 歸 0 恢復作用、縮圖方向一致），新增共用座標模組 `js/pdf-geometry.js`。
````

**8-2 找到：**

````markdown
1. **確認 GitHub Actions CI 為綠燈**（已固定 `ubuntu-24.04`）；之後每次修改都以 CI 結果為準。升級 Playwright 到 1.61 以上後再改回 `ubuntu-latest`。
2. **含 /Rotate 頁面的預覽／輸出一致性**：建立共用座標核心（/Rotate、使用者旋轉、鏡像、CropBox），修正頁面尺寸、裁切、浮水印與頁碼。
3. **Organizer 匯出改回向量輸出**：保留文字可搜尋與原始頁面尺寸，點陣化只作為備案；同時改善大型 PDF 的記憶體用量。
````

**8-2 換成：**

````markdown
1. **GitHub Actions CI 已恢復綠燈**（固定 `ubuntu-24.04`）；之後每次修改都以 CI 結果為準。升級 Playwright 到 1.61 以上後再改回 `ubuntu-latest`。
2. **含 /Rotate 頁面的預覽／輸出一致性**：共用座標模組 `js/pdf-geometry.js` 已建立（第十四階段），接著讓頁面尺寸、裁切、浮水印與頁碼改用它。
3. ✅ **Organizer 匯出改回向量輸出**（第十四階段）：文字可搜尋、頁面尺寸不變，點陣化只作為加密檔等無法讀取時的備案。
````

## 步驟 9：提交並開 Pull Request

- Commit 訊息：`feat: vector Organizer export with shared page geometry`
- PR：從 `feat/organizer-vector-export` 到 `main`，標題同上。
- PR 說明可寫：整理 / 合併匯出改為向量（文字可搜尋、頁面尺寸不變、Rotate 歸 0 恢復作用、縮圖方向一致），新增共用座標模組與以 PDF.js 為基準的匯出測試。
- 等 PR 上的 CI 跑完再回報（這次多了匯出測試，約 5～6 分鐘）：綠燈就說可以合併；紅燈就附上失敗步驟的名稱、失敗的測試名稱與錯誤訊息原文。**不要合併。**
- 任何一步和上面描述不符，都先停下來回報。

## 給使用者：合併前後的檢查

1. PR 上的 CI 是綠色勾勾再合併。
2. 合併後在正式站實際試：合併兩份 PDF 後匯出，用閱讀器按 Ctrl+F 搜尋得到文字，頁面大小和原檔相同。
3. 含旋轉頁的 PDF：縮圖方向要和閱讀器顯示的一樣，匯出結果也一樣。
4. 取消勾選「轉向後 Rotate 歸 0」再匯出：輸出保留旋轉記錄；勾選時則直接轉正。
5. 直向 A4 文件選 2-up、方向「自動」：輸出是橫向紙張、左右各一頁。
