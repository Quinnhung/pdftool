import {flattenAnnotations} from './notes-pdf.js';
import {visibleBox,normalizeRotation,visualTransform,drawOptions} from './pdf-geometry.js';
export const PAPER={A4:[595.28,841.89],A3:[841.89,1190.55],A5:[419.53,595.28],Letter:[612,792]};

// Fit every page (as a viewer shows it, /Rotate included) onto the chosen paper size.
// orientation: 'portrait' / 'landscape' fixes the paper; 'auto' turns it to match each page.
// Where a page shown as width × height lands on the paper.
export function paperPlace(width,height,{paper='A4',mode='contain',orientation='portrait'}={}){
  const [PW,PH]=PAPER[paper]||PAPER.A4,wide=orientation==='landscape'||(orientation==='auto'&&width>height),[W,H]=wide?[PH,PW]:[PW,PH];
  const scale=mode==='cover'?Math.max(W/width,H/height):Math.min(W/width,H/height);
  return {width:W,height:H,scale,x:(W-width*scale)/2,y:(H-height*scale)/2};
}
export async function buildSizedPdf(bytes,options){
  const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create();
  const pages=src.getPages(),boxes=pages.map(p=>visibleBox(p.getMediaBox(),p.getCropBox()));
  pages.forEach(flattenAnnotations);
  const embedded=await out.embedPages(pages,boxes.map(b=>({left:b.left,bottom:b.bottom,right:b.right,top:b.top})));
  pages.forEach((p,i)=>{
    const t=visualTransform(boxes[i].width,boxes[i].height,normalizeRotation(p.getRotation().angle));
    const at=paperPlace(t.width,t.height,options),o=drawOptions(t.matrix,at.scale,at.x,at.y);
    out.addPage([at.width,at.height]).drawPage(embedded[i],{x:o.x,y:o.y,rotate:PDFLib.degrees(o.rotate),xScale:o.xScale,yScale:o.yScale});
  });
  return out.save();
}
