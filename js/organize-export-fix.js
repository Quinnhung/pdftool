import {flat,download,toast,setToolBusy} from './core.js';

const norm=a=>((a%360)+360)%360;
const mirrorMode=(mode)=>({h:mode==='horizontal'||mode==='both',v:mode==='vertical'||mode==='both'});
const A4={portrait:[595.28,841.89],landscape:[841.89,595.28]};
// The Organizer panel is rebuilt on add file / Undo / Redo, so remember the
// chosen output layout here instead of resetting it to 1-up every time.
const layoutState={mode:'1',orientation:'auto',gap:'8',margin:'12'};
let exporting=false;

function mirrorCanvas(source,mode){
  const {h,v}=mirrorMode(mode);
  if(!h&&!v)return source;
  const canvas=document.createElement('canvas');
  canvas.width=source.width; canvas.height=source.height;
  const ctx=canvas.getContext('2d');
  ctx.translate(h?source.width:0,v?source.height:0);
  ctx.scale(h?-1:1,v?-1:1);
  ctx.drawImage(source,0,0);
  return canvas;
}

async function pdfPageToCanvas(pdfPage,rotation,mirror){
  const probe=pdfPage.getViewport({scale:1,rotation});
  const maxPixels=2200*2200;
  const scale=Math.min(1.75,Math.sqrt(maxPixels/(probe.width*probe.height)));
  const viewport=pdfPage.getViewport({scale,rotation});
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.ceil(viewport.width));
  canvas.height=Math.max(1,Math.ceil(viewport.height));
  await pdfPage.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
  return mirrorCanvas(canvas,mirror);
}

async function imageFileToCanvas(file,rotation,mirror){
  const src=await createImageBitmap(file);
  const r=norm(rotation),swap=r===90||r===270;
  const canvas=document.createElement('canvas');
  canvas.width=swap?src.height:src.width;
  canvas.height=swap?src.width:src.height;
  const ctx=canvas.getContext('2d');
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.rotate(r*Math.PI/180);
  ctx.drawImage(src,-src.width/2,-src.height/2);
  src.close();
  return mirrorCanvas(canvas,mirror);
}

function readLayout(){
  const mode=document.querySelector('#nupMode')?.value||'1';
  const orientation=document.querySelector('#nupOrientation')?.value||'auto';
  const gap=Math.max(0,Math.min(40,Number(document.querySelector('#nupGap')?.value)||0));
  const margin=Math.max(0,Math.min(40,Number(document.querySelector('#nupMargin')?.value)||0));
  return {mode:Number(mode),orientation,gap,margin};
}

function outputOrientation(firstCanvas,orientation){
  if(orientation==='portrait'||orientation==='landscape')return orientation;
  return firstCanvas.width>=firstCanvas.height?'landscape':'portrait';
}

function gridFor(mode,orientation){
  if(mode===2)return orientation==='landscape'?{cols:2,rows:1}:{cols:1,rows:2};
  if(mode===4)return {cols:2,rows:2};
  return {cols:1,rows:1};
}

function fitIntoCell(canvas,cellWidth,cellHeight){
  const scale=Math.min(cellWidth/canvas.width,cellHeight/canvas.height);
  return {width:canvas.width*scale,height:canvas.height*scale};
}

async function canvasToPng(canvas){
  const png=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('無法建立頁面影像')),'image/png'));
  return png.arrayBuffer();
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
  const pages=flat().filter(x=>x.p.keep);
  if(!pages.length)return toast('沒有可匯出的頁面');
  const button=document.querySelector('#export');
  exporting=true;
  setToolBusy(button,true,'匯出中…');
  try{
    const out=await PDFLib.PDFDocument.create();
    const pdfCache=new Map();
    const layout=readLayout();
    const rendered=[];
    for(const x of pages){
      const file=x.p.file;
      if(!file)throw Error('頁面來源檔案遺失，無法匯出');
      const rotation=norm(x.p.rotation||0),mirror=x.p.mirror||'none';
      let canvas;
      if(file.type==='application/pdf'){
        const key=file.name+'|'+file.size+'|'+file.lastModified;
        if(!pdfCache.has(key))pdfCache.set(key,await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise);
        const doc=pdfCache.get(key);
        const page=await doc.getPage(x.p.sourceIndex+1);
        const sourceRotation=norm(page.rotate||0);
        canvas=await pdfPageToCanvas(page,norm(sourceRotation+rotation),mirror);
      }else{
        canvas=await imageFileToCanvas(file,rotation,mirror);
      }
      rendered.push(canvas);
    }
    if(layout.mode===1){
      for(const canvas of rendered){
        const image=await out.embedPng(await canvasToPng(canvas));
        const target=out.addPage([canvas.width,canvas.height]);
        target.drawImage(image,{x:0,y:0,width:canvas.width,height:canvas.height});
        target.setRotation(PDFLib.degrees(0));
      }
    }else{
      const orientation=outputOrientation(rendered[0],layout.orientation);
      const [pageWidth,pageHeight]=A4[orientation];
      const {cols,rows}=gridFor(layout.mode,orientation);
      const cellWidth=(pageWidth-layout.margin*2-layout.gap*(cols-1))/cols;
      const cellHeight=(pageHeight-layout.margin*2-layout.gap*(rows-1))/rows;
      if(cellWidth<=0||cellHeight<=0)throw Error('邊界或間距設定過大');
      for(let i=0;i<rendered.length;i+=cols*rows){
        const target=out.addPage([pageWidth,pageHeight]);
        const batch=rendered.slice(i,i+cols*rows);
        for(let j=0;j<batch.length;j++){
          const canvas=batch[j],col=j%cols,row=Math.floor(j/cols),fit=fitIntoCell(canvas,cellWidth,cellHeight);
          const x=layout.margin+col*(cellWidth+layout.gap)+(cellWidth-fit.width)/2;
          const y=pageHeight-layout.margin-row*(cellHeight+layout.gap)-(cellHeight-fit.height)/2-fit.height;
          const image=await out.embedPng(await canvasToPng(canvas));
          target.drawImage(image,{x,y,width:fit.width,height:fit.height});
        }
        target.setRotation(PDFLib.degrees(0));
      }
    }
    pdfCache.clear();
    download(new Blob([await out.save()],{type:'application/pdf'}),'merged.pdf');
    toast(layout.mode===1?'PDF 匯出完成（Rotate／鏡像已套用）':`PDF 匯出完成（${layout.mode}-up／${layout.orientation==='auto'?'自動方向':layout.orientation==='portrait'?'直向':'橫向'}）`);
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
