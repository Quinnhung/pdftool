// Enough of a browser page to run the whole download pipeline in Node: a canvas (the one PDF.js
// brings along for Node), pictures, and the two PDF libraries where the app expects them.
import { fileURLToPath } from 'node:url';
import pdfLib from 'pdf-lib';

export async function setUpPage() {
  const { createCanvas, loadImage, Image, ImageData, DOMMatrix, Path2D } = await import('@napi-rs/canvas');
  const wrap = canvas => {
    canvas.toBlob = (done, type = 'image/png', quality = 0.92) => {
      const [kind, mime] = type === 'image/jpeg' ? ['jpeg', type] : type === 'image/webp' ? ['webp', type] : ['png', 'image/png'];
      canvas.encode(kind, Math.round(quality * 100)).then(b => done(new Blob([b], { type: mime })), () => done(null));
    };
    return canvas;
  };
  Object.assign(globalThis, {
    window: globalThis, PDFLib: pdfLib, Image, ImageData, DOMMatrix, Path2D,
    document: { createElement: tag => { if (tag !== 'canvas') throw new Error(`no <${tag}> here`); return wrap(createCanvas(300, 150)); } },
    createImageBitmap: async blob => loadImage(Buffer.from(await blob.arrayBuffer()))
  });
  // JSZip takes a Blob only where there is a FileReader.
  globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => this.onload({ target: { result } }), error => this.onerror({ target: { error } })); } };
  globalThis.requestAnimationFrame = done => setTimeout(() => done(performance.now()), 0);
  globalThis.cancelAnimationFrame = clearTimeout;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'), assets = fileURLToPath(new URL('../node_modules/pdfjs-dist/', import.meta.url));
  globalThis.pdfjsLib = { ...pdfjs, getDocument: options => pdfjs.getDocument({ verbosity: 0, cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/', ...options }) };
  return { createCanvas, loadImage };
}
