import {pageFrame,placeOnPage} from './pdf-geometry.js';

const MARGIN=18;

// Label formats offered in the editor. ASCII labels are real text in a standard PDF font; the
// Chinese ones are drawn as small sharp images, because the standard fonts have no Chinese glyphs.
export const PAGE_NUMBER_FORMATS=[['n','1'],['of','1 / 12'],['dash','- 1 -'],['page','Page 1'],['zh','第 1 頁'],['zhOf','第 1 頁，共 12 頁']];
export const PAGE_NUMBER_POSITIONS=[['top-left','上方靠左'],['top-center','上方置中'],['top-right','上方靠右'],['bottom-left','下方靠左'],['bottom-center','下方置中'],['bottom-right','下方靠右']];

export function pageNumberText(fmt,n,last){
  if(fmt==='page')return `Page ${n}`;
  if(fmt==='of')return `${n} / ${last}`;
  if(fmt==='dash')return `- ${n} -`;
  if(fmt==='zh')return `第 ${n} 頁`;
  if(fmt==='zhOf')return `第 ${n} 頁，共 ${last} 頁`;
  return String(n);
}
export const isStandardFontText=text=>/^[\x20-\x7e]*$/.test(text);

const LABEL_FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC","Heiti TC",sans-serif';
const LABEL_SCALE=4; // image pixels per point: sharp in print
const INK='#0f172a';
// A label the standard font cannot draw, as PNG bytes plus its size in points. The baseline sits
// at `ascent` points from the top, so it lines up with the text labels.
function labelImage(text,size){
  const c=document.createElement('canvas'),g=c.getContext('2d'),f=size*LABEL_SCALE;
  g.font=`${f}px ${LABEL_FONT}`;
  const w=Math.ceil(g.measureText(text).width)+2;
  c.width=Math.max(1,w);c.height=Math.ceil(f*1.3);
  g.font=`${f}px ${LABEL_FONT}`;g.fillStyle=INK;g.textBaseline='alphabetic';g.fillText(text,1,f*1.05);
  const b=atob(c.toDataURL('image/png').split(',')[1]||''),png=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)png[i]=b.charCodeAt(i);
  return {png,width:c.width/LABEL_SCALE,height:c.height/LABEL_SCALE,ascent:1.05*size};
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
  for(const [i,p] of pages.entries()){
    const g=offset+i;
    if(allow&&!allow.has(g))continue;
    const text=pageNumberText(fmt,start+g,last),frame=pageFrame(p);
    if(isStandardFontText(text)){
      const at=labelPosition(pos,frame.width,frame.height,font.widthOfTextAtSize(text,size),size),xy=frame.toPdf(at.x,at.y);
      p.drawText(text,{x:xy.x,y:xy.y,size,font,color:PDFLib.rgb(0.06,0.09,0.16),rotate:PDFLib.degrees(frame.rotation)});
      continue;
    }
    const label=labelImage(text,size),image=await pdf.embedPng(label.png);
    const at=labelPosition(pos,frame.width,frame.height,label.width,size),top=at.y-label.ascent;
    const put=placeOnPage(frame,at.x+label.width/2,top+label.height/2,label.width,label.height,0);
    p.drawImage(image,{x:put.x,y:put.y,width:label.width,height:label.height,rotate:PDFLib.degrees(put.rotate)});
  }
  return pdf.save();
}
