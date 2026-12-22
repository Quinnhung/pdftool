// Shared page geometry for PDF output.
//
// "Visual" means what a PDF viewer shows: the page after its /Rotate (clockwise)
// has been applied. Matrices use the PDF `cm` layout [a, b, c, d, e, f], which maps
// (x, y) to (a·x + c·y + e, b·x + d·y + f).

export const normalizeRotation = deg => (((Math.round((Number(deg) || 0) / 90) * 90) % 360) + 360) % 360;

export function multiply(m, n) { // m ∘ n: apply n first, then m
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
  ];
}

export function invert(m) {
  const [a, b, c, d, e, f] = m, det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

export function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function rotatedSize(w, h, rotation) {
  const r = normalizeRotation(rotation);
  return r === 90 || r === 270 ? [h, w] : [w, h];
}

// Content of a w×h box (origin at 0,0) turned clockwise by `rotation`, moved back to the origin.
export function rotationMatrix(w, h, rotation) {
  switch (normalizeRotation(rotation)) {
    case 90: return [0, -1, 1, 0, 0, w];
    case 180: return [-1, 0, 0, -1, w, h];
    case 270: return [0, 1, -1, 0, h, 0];
    default: return [1, 0, 0, 1, 0, 0];
  }
}

// Mirror inside a W×H box, in the visual frame (horizontal = left/right).
export function mirrorMatrix(W, H, mirror = 'none') {
  const h = mirror === 'horizontal' || mirror === 'both';
  const v = mirror === 'vertical' || mirror === 'both';
  return [h ? -1 : 1, 0, 0, v ? -1 : 1, h ? W : 0, v ? H : 0];
}

// Draw a w×h box onto a /Rotate 0 page so it looks rotated (clockwise) and then mirrored.
export function visualTransform(w, h, rotation, mirror = 'none') {
  const [width, height] = rotatedSize(w, h, rotation);
  return { matrix: multiply(mirrorMatrix(width, height, mirror), rotationMatrix(w, h, rotation)), width, height };
}

// Same visual result, but the output page keeps a /Rotate entry instead of turning the content.
export function preservedTransform(w, h, rotation, mirror = 'none') {
  const turn = rotationMatrix(w, h, rotation);
  const [W, H] = rotatedSize(w, h, rotation);
  return { matrix: multiply(invert(turn), multiply(mirrorMatrix(W, H, mirror), turn)), width: w, height: h, rotation: normalizeRotation(rotation) };
}

// Split a quarter-turn/mirror matrix (with optional uniform scale and offset) into the
// translate → rotate (counter-clockwise, degrees) → scale steps that pdf-lib's drawPage /
// drawImage apply.
export function drawOptions(m, scale = 1, dx = 0, dy = 0) {
  const quarter = Math.abs(m[0]) < 1e-9;
  return {
    x: m[4] * scale + dx,
    y: m[5] * scale + dy,
    rotate: quarter ? 90 : 0,
    xScale: (quarter ? m[1] : m[0]) * scale,
    yScale: (quarter ? -m[2] : m[3]) * scale
  };
}

// Visible area of a page: CropBox clipped to MediaBox (what PDF.js renders). Boxes are {x, y, width, height}.
export function visibleBox(mediaBox, cropBox = mediaBox) {
  const norm = b => ({ left: Math.min(b.x, b.x + b.width), bottom: Math.min(b.y, b.y + b.height), right: Math.max(b.x, b.x + b.width), top: Math.max(b.y, b.y + b.height) });
  const m = norm(mediaBox), c = norm(cropBox);
  const box = { left: Math.max(m.left, c.left), bottom: Math.max(m.bottom, c.bottom), right: Math.min(m.right, c.right), top: Math.min(m.top, c.top) };
  const use = box.right > box.left && box.top > box.bottom ? box : m;
  return { ...use, width: use.right - use.left, height: use.top - use.bottom };
}

// A pdf-lib page seen the way a viewer shows it. Visual coordinates are in points with the
// origin at the top-left of the visible page and y pointing down (like the preview canvas).
export function pageFrame(page) {
  const box = visibleBox(page.getMediaBox(), page.getCropBox());
  const rotation = normalizeRotation(page.getRotation().angle);
  const [width, height] = rotatedSize(box.width, box.height, rotation);
  const toUser = invert(rotationMatrix(box.width, box.height, rotation));
  return {
    box, rotation, width, height,
    toPdf(x, y) {
      const [u, v] = applyMatrix(toUser, x, height - y);
      return { x: u + box.left, y: v + box.bottom };
    }
  };
}

// pdf-lib draw options for a w×h image (or text box) centred at visual (cx, cy) and turned
// clockwise by `clockwiseDeg` on screen, compensating for the page's /Rotate.
export function placeOnPage(frame, cx, cy, w, h, clockwiseDeg = 0) {
  const a = (-clockwiseDeg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const ox = -w / 2, oy = -h / 2;
  const px = cx + (ox * c - oy * s), pyUp = frame.height - cy + (ox * s + oy * c);
  const p = frame.toPdf(px, frame.height - pyUp);
  return { x: p.x, y: p.y, rotate: frame.rotation - clockwiseDeg };
}

// Matrix that shows the visual rectangle {x, y, w, h} (top-left origin) of a page as a new
// w×h page with /Rotate 0. Use with an embedded page whose bounding box is frame.box.
export function cropTransform(frame, rect) {
  const t = visualTransform(frame.box.width, frame.box.height, frame.rotation);
  const m = t.matrix;
  return { matrix: [m[0], m[1], m[2], m[3], m[4] - rect.x, m[5] - (t.height - rect.y - rect.h)], width: rect.w, height: rect.h };
}
