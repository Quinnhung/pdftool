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
      sources.set(fileKey(p.file),doc?{doc}:{raster:await pdfjsLib.getDocument({isEvalSupported:false,data:new Uint8Array(bytes)}).promise});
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
