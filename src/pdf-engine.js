let pdfjsPromise;
let pdfLibPromise;

// Loaded only once a file is opened (js/app.js). Each engine is kept after its first use.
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
