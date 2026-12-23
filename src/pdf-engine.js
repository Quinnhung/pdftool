let pdfjsPromise;
let pdfLibPromise;

// V3.0.3: this module is itself loaded only on demand. Keep each heavy
// dependency cached after its first real use so subsequent operations reuse it.
export function loadPdfJs() {
  // pdf.js publishes globalThis.pdfjsLib while its module runs. Fetch the worker URL first so the
  // worker is configured in the same step, before anything can see a half-ready engine.
  return (pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
    .then(({ default: workerUrl }) => import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjsLib) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      window.pdfjsLib = pdfjsLib;
      return pdfjsLib;
    }))
    .catch((error) => { pdfjsPromise = null; throw error; }));
}

export function loadPdfLib() {
  return (pdfLibPromise ??= import('pdf-lib').then((module) => {
    window.PDFLib = module;
    return module;
  }).catch((error) => { pdfLibPromise = null; throw error; }));
}

export async function loadPdfEngine() {
  const [pdfjsLib, PDFLib] = await Promise.all([loadPdfJs(), loadPdfLib()]);
  return { pdfjsLib, PDFLib };
}
