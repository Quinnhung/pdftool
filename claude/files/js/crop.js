import {pageFrame,cropTransform,drawOptions} from './pdf-geometry.js';

// Crop rectangles are in visual points (top-left origin, /Rotate applied), like the preview.
export async function buildCroppedPdf(bytes,pageRects){
  const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create(),pages=src.getPages();
  const frames=pageRects.map(({index})=>pageFrame(pages[index]));
  const embedded=await out.embedPages(pageRects.map(({index})=>pages[index]),frames.map(f=>({left:f.box.left,bottom:f.box.bottom,right:f.box.right,top:f.box.top})));
  pageRects.forEach(({rect},i)=>{
    const f=frames[i],x=Math.min(Math.max(0,rect.x),f.width-1),y=Math.min(Math.max(0,rect.y),f.height-1);
    const r={x,y,w:Math.max(1,Math.min(rect.w,f.width-x)),h:Math.max(1,Math.min(rect.h,f.height-y))};
    const t=cropTransform(f,r),o=drawOptions(t.matrix);
    out.addPage([t.width,t.height]).drawPage(embedded[i],{x:o.x,y:o.y,rotate:PDFLib.degrees(o.rotate),xScale:o.xScale,yScale:o.yScale});
  });
  return out.save();
}

export const MM = 72 / 25.4;

// Margins (mm) trimmed from each side of the page as a viewer shows it. At least 10% of the
// page is always kept. Pages outside `only` keep their full visible area.
export function cropRectsFromMargins(frames, {top = 0, right = 0, bottom = 0, left = 0} = {}, only = null) {
  const allow = only ? new Set(only) : null;
  return frames.map((f, index) => {
    if (allow && !allow.has(index)) return {index, rect: {x: 0, y: 0, w: f.width, h: f.height}};
    const pt = v => Math.max(0, Number(v) || 0) * MM;
    let l = pt(left), r = pt(right), t = pt(top), b = pt(bottom);
    const minW = f.width * 0.1, minH = f.height * 0.1;
    if (f.width - l - r < minW) { const k = (f.width - minW) / Math.max(1e-9, l + r); l *= k; r *= k; }
    if (f.height - t - b < minH) { const k = (f.height - minH) / Math.max(1e-9, t + b); t *= k; b *= k; }
    return {index, rect: {x: l, y: t, w: f.width - l - r, h: f.height - t - b}};
  });
}

export async function cropByMargins(bytes, margins, only = null) {
  const doc = await PDFLib.PDFDocument.load(bytes);
  const frames = doc.getPages().map(pageFrame);
  return buildCroppedPdf(bytes, cropRectsFromMargins(frames, margins, only));
}
