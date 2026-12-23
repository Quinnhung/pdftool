import {visibleBox,normalizeRotation,visualTransform,drawOptions} from './pdf-geometry.js';
export const PAPER={A4:[595.28,841.89],A3:[841.89,1190.55],A5:[419.53,595.28],Letter:[612,792]};

// Fit every page (as a viewer shows it, /Rotate included) onto the chosen paper size.
// orientation: 'portrait' / 'landscape' fixes the paper; 'auto' turns it to match each page.
export async function buildSizedPdf(bytes,{paper='A4',mode='contain',orientation='portrait'}={}){
  const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create(),[PW,PH]=PAPER[paper]||PAPER.A4;
  const pages=src.getPages(),boxes=pages.map(p=>visibleBox(p.getMediaBox(),p.getCropBox()));
  const embedded=await out.embedPages(pages,boxes.map(b=>({left:b.left,bottom:b.bottom,right:b.right,top:b.top})));
  pages.forEach((p,i)=>{
    const t=visualTransform(boxes[i].width,boxes[i].height,normalizeRotation(p.getRotation().angle));
    const wide=orientation==='landscape'||(orientation==='auto'&&t.width>t.height),[W,H]=wide?[PH,PW]:[PW,PH];
    const scale=mode==='cover'?Math.max(W/t.width,H/t.height):Math.min(W/t.width,H/t.height);
    const o=drawOptions(t.matrix,scale,(W-t.width*scale)/2,(H-t.height*scale)/2);
    out.addPage([W,H]).drawPage(embedded[i],{x:o.x,y:o.y,rotate:PDFLib.degrees(o.rotate),xScale:o.xScale,yScale:o.yScale});
  });
  return out.save();
}
