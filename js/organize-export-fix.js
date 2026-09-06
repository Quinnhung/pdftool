import {flat,download,toast} from './core.js';

const norm=a=>((a%360)+360)%360;
const mirrorMode=(mode)=>({h:mode==='horizontal'||mode==='both',v:mode==='vertical'||mode==='both'});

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

async function exportOrganizer(){
  const pages=flat().filter(x=>x.p.keep);
  if(!pages.length)return toast('沒有可匯出的頁面');
  try{
    const out=await PDFLib.PDFDocument.create();
    const pdfCache=new Map();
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
      const png=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('無法建立頁面影像')),'image/png'));
      const image=await out.embedPng(await png.arrayBuffer());
      const target=out.addPage([canvas.width,canvas.height]);
      target.drawImage(image,{x:0,y:0,width:canvas.width,height:canvas.height});
      target.setRotation(PDFLib.degrees(0));
    }
    download(new Blob([await out.save()],{type:'application/pdf'}),'merged.pdf');
    toast('PDF 匯出完成（旋轉／鏡像已套用）');
  }catch(e){toast('匯出失敗：'+e.message);console.error(e)}
}

export function wrapOrganize(renderOrganize){
  return ctx=>{renderOrganize(ctx);const button=document.querySelector('#export');if(button)button.onclick=exportOrganizer;};
}
