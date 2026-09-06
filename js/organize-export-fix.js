import {state,flat,download} from './core.js';

const norm=a=>((a%360)+360)%360;
const mirrorSigns=(rotation,mode)=>{const swap=rotation===90||rotation===270,h=mode==='horizontal'||mode==='both',v=mode==='vertical'||mode==='both';return {x:swap?(v?-1:1):(h?-1:1),y:swap?(h?-1:1):(v?-1:1)}};

function matrixFor(width,height,rotation,mode){
  const r=norm(rotation),m=mirrorSigns(r,mode),rad=r*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  const pts=[[0,0],[width,0],[0,height],[width,height]].map(([x,y])=>{const xx=x*m.x,yy=y*m.y;return [xx*c-yy*s,xx*s+yy*c]});
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  return {pageWidth:maxX-minX,pageHeight:maxY-minY,matrix:[c*m.x,s*m.x,-s*m.y,c*m.y,-minX,-minY]};
}

function preservedMirrorMatrix(width,height,rotation,mode){
  const m=mirrorSigns(norm(rotation),mode);
  return [m.x,0,0,m.y,m.x<0?width:0,m.y<0?height:0];
}

async function exportOrganizer(){
  const pages=flat().filter(x=>x.p.keep);
  if(!pages.length)return window.toast?.('沒有可匯出的頁面');
  try{
    const out=await PDFLib.PDFDocument.create();
    const normalize=document.querySelector('#normalizeRotate')?.checked!==false;
    const srcCache=new Map();
    for(const x of pages){
      const file=x.p.file;
      if(!file)throw Error('頁面來源檔案遺失，無法匯出');
      if(file.type==='application/pdf'){
        const key=file.name+'|'+file.size+'|'+file.lastModified;
        if(!srcCache.has(key))srcCache.set(key,await PDFLib.PDFDocument.load(await file.arrayBuffer()));
        const src=srcCache.get(key).getPages()[x.p.sourceIndex];
        const {width,height}=src.getSize();
        const sourceRotation=norm(src.getRotation().angle),extra=norm(x.p.rotation||0),total=norm(sourceRotation+extra),mirror=x.p.mirror||'none';
        if(normalize){
          const opt=matrixFor(width,height,total,mirror),target=out.addPage([opt.pageWidth,opt.pageHeight]);
          const embedded=await out.embedPage(src,undefined,opt.matrix);
          target.drawPage(embedded,{x:0,y:0,xScale:1,yScale:1});
          target.setRotation(PDFLib.degrees(0));
        }else{
          const target=out.addPage([width,height]);
          const embedded=await out.embedPage(src,undefined,preservedMirrorMatrix(width,height,total,mirror));
          target.drawPage(embedded,{x:0,y:0,xScale:1,yScale:1});
          target.setRotation(PDFLib.degrees(total));
        }
      }else{
        const img=file.type==='image/png'?await out.embedPng(await file.arrayBuffer()):await out.embedJpg(await file.arrayBuffer());
        const r=norm(x.p.rotation||0),mirror=x.p.mirror||'none',opt=matrixFor(img.width,img.height,r,mirror),target=out.addPage([opt.pageWidth,opt.pageHeight]);
        const [a,b,c,d,e,f]=opt.matrix;
        const base=r===90||r===270?90:0;
        const sx=Math.sign(a)||1,sy=Math.sign(d)||1;
        target.drawImage(img,{x:e,y:f,width:img.width*sx,height:img.height*sy,rotate:PDFLib.degrees(base)});
      }
    }
    download(new Blob([await out.save()],{type:'application/pdf'}),'merged.pdf');
    window.toast?.(normalize?'PDF 匯出完成（Rotate 已歸 0）':'PDF 匯出完成（保留 Rotate 記錄）');
  }catch(e){window.toast?.('匯出失敗：'+e.message);console.error(e)}
}

export function wrapOrganize(renderOrganize){
  return ctx=>{renderOrganize(ctx);const button=document.querySelector('#export');if(button)button.onclick=exportOrganizer;};
}
