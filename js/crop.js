import {flattenAnnotations} from './notes-pdf.js';
import {pageFrame,cropTransform,drawOptions} from './pdf-geometry.js';

// Crop rectangles are in visual points (top-left origin, /Rotate applied), like the preview.
export async function buildCroppedPdf(bytes,pageRects){
  const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create(),pages=src.getPages();
  const frames=pageRects.map(({index})=>pageFrame(pages[index]));
  pageRects.forEach(({index})=>flattenAnnotations(pages[index]));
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

// ---- The crop box in the editor preview (visual points, top-left origin) ----
export const CROP_RATIOS = [['free', '自由'], ['a4', 'A4'], ['square', '正方形'], ['16:9', '16:9'], ['4:3', '4:3']];
const RATIO = { a4: 297 / 210, square: 1, '16:9': 16 / 9, '4:3': 4 / 3 };
const round1 = v => Math.round(v * 10) / 10;

// The kept area for these margins, with the same 10% rule as the output.
export function marginsToRect(W, H, margins) {
  return cropRectsFromMargins([{ width: W, height: H }], margins)[0].rect;
}

// Margins in mm (0.1 mm steps) that keep `rect`.
export function rectToMargins(W, H, r) {
  const mm = v => Math.max(0, round1(v / MM));
  return { top: mm(r.y), right: mm(W - r.x - r.w), bottom: mm(H - r.y - r.h), left: mm(r.x) };
}

// Width ÷ height for a ratio, turned to match the box (a wide box gets a wide A4).
export function ratioValue(ratio, rect) {
  const v = RATIO[ratio];
  if (!v) return 0;
  return rect.w >= rect.h ? Math.max(v, 1 / v) : Math.min(v, 1 / v);
}

// Largest box with that ratio, centred in `rect`.
export function fitRatio(rect, ratio) {
  const v = ratioValue(ratio, rect);
  if (!v) return { ...rect };
  let w = rect.w, h = w / v;
  if (h > rect.h) { h = rect.h; w = h * v; }
  return { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h };
}

// Move or resize the box by (dx, dy) points. `handle`: 'move', or the sides it drags
// ('n', 'se', …). With a ratio, corners keep it and the opposite corner stays put.
export function dragRect(start, handle, dx, dy, W, H, ratio = 'free') {
  const minW = W * 0.1, minH = H * 0.1;
  if (handle === 'move') {
    return { ...start, x: Math.min(Math.max(0, start.x + dx), W - start.w), y: Math.min(Math.max(0, start.y + dy), H - start.h) };
  }
  let l = start.x, t = start.y, r = start.x + start.w, b = start.y + start.h;
  if (handle.includes('w')) l = Math.min(Math.max(0, l + dx), r - minW);
  if (handle.includes('e')) r = Math.max(Math.min(W, r + dx), l + minW);
  if (handle.includes('n')) t = Math.min(Math.max(0, t + dy), b - minH);
  if (handle.includes('s')) b = Math.max(Math.min(H, b + dy), t + minH);
  const v = ratioValue(ratio, start);
  if (v && handle.length === 2) {
    // Anchor: the corner opposite the one being dragged.
    const ax = handle.includes('w') ? start.x + start.w : start.x, ay = handle.includes('n') ? start.y + start.h : start.y;
    const maxW = handle.includes('w') ? ax : W - ax, maxH = handle.includes('n') ? ay : H - ay;
    let w = Math.max(r - l, (b - t) * v, minW), h = w / v;
    if (w > maxW) { w = maxW; h = w / v; }
    if (h > maxH) { h = maxH; w = h * v; }
    l = handle.includes('w') ? ax - w : ax; r = l + w;
    t = handle.includes('n') ? ay - h : ay; b = t + h;
  }
  return { x: l, y: t, w: r - l, h: b - t };
}

// A new box drawn from `a` to `b` (both visual points), kept on the page and at least 10% of it.
export function drawRect(a, b, W, H, ratio = 'free') {
  const minW = W * 0.1, minH = H * 0.1, sx = b.x >= a.x ? 1 : -1, sy = b.y >= a.y ? 1 : -1;
  const ax = Math.min(Math.max(0, a.x), W), ay = Math.min(Math.max(0, a.y), H);
  const roomW = sx > 0 ? W - ax : ax, roomH = sy > 0 ? H - ay : ay;
  let w = Math.min(Math.abs(b.x - ax), roomW), h = Math.min(Math.abs(b.y - ay), roomH);
  const v = ratioValue(ratio, { w: Math.max(w, 1e-9), h: Math.max(h, 1e-9) });
  if (v) { w = Math.max(w, h * v); h = w / v; if (w > roomW) { w = roomW; h = w / v; } if (h > roomH) { h = roomH; w = h * v; } }
  w = Math.max(w, Math.min(minW, roomW)); h = Math.max(h, Math.min(minH, roomH));
  return { x: sx > 0 ? ax : ax - w, y: sy > 0 ? ay : ay - h, w, h };
}
