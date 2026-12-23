import {pageFrame} from './pdf-geometry.js';

const MARGIN=18;

// Label formats offered in the editor. Only ASCII: the labels are drawn as real text with a
// standard PDF font, which has no Chinese glyphs.
export const PAGE_NUMBER_FORMATS=[['n','1'],['of','1 / 12'],['dash','- 1 -'],['page','Page 1']];
export const PAGE_NUMBER_POSITIONS=[['top-left','上方靠左'],['top-center','上方置中'],['top-right','上方靠右'],['bottom-left','下方靠左'],['bottom-center','下方置中'],['bottom-right','下方靠右']];

export function pageNumberText(fmt,n,last){
  if(fmt==='page')return `Page ${n}`;
  if(fmt==='of')return `${n} / ${last}`;
  if(fmt==='dash')return `- ${n} -`;
  return String(n);
}

// Baseline position of the label in visual points (top-left origin), the same rule the preview uses.
export function labelPosition(pos,pageWidth,pageHeight,textWidth,size){
  const top=pos.startsWith('top'),align=pos.split('-')[1];
  const x=align==='left'?MARGIN:align==='right'?pageWidth-textWidth-MARGIN:(pageWidth-textWidth)/2;
  return {x,y:top?MARGIN+size:pageHeight-MARGIN};
}

// Numbers count every page of the whole output. `offset` is the index of this document's
// first page in that output and `total` its page count (both matter when only one page is
// previewed). Pages left out of `only` keep their place in the count but show no label.
export async function addPageNumbers(bytes,{start=1,size=10,fmt='n',pos='bottom-center',offset=0,total,only=null}={}){
  const pdf=await PDFLib.PDFDocument.load(bytes),font=await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
  const pages=pdf.getPages(),count=total??offset+pages.length,last=start+count-1,allow=only?new Set(only):null;
  pages.forEach((p,i)=>{
    const g=offset+i;
    if(allow&&!allow.has(g))return;
    const text=pageNumberText(fmt,start+g,last),frame=pageFrame(p);
    const at=labelPosition(pos,frame.width,frame.height,font.widthOfTextAtSize(text,size),size),xy=frame.toPdf(at.x,at.y);
    p.drawText(text,{x:xy.x,y:xy.y,size,font,color:PDFLib.rgb(0.06,0.09,0.16),rotate:PDFLib.degrees(frame.rotation)});
  });
  return pdf.save();
}
