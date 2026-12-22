let pdfjsPromise;
let pdfLibPromise;

// V3.0.3: this module is itself loaded only on demand. Keep each heavy
// dependency cached after its first real use so subsequent operations reuse it.
export function loadPdfJs() {
  return (pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((module) => {
    const pdfjsLib = module;
    return import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url').then(({ default: workerUrl }) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      window.pdfjsLib = pdfjsLib;
      return pdfjsLib;
    });
  }));
}

export function loadPdfLib() {
  return (pdfLibPromise ??= import('pdf-lib').then((module) => {
    window.PDFLib = module;
    return module;
  }));
}

export async function loadPdfEngine() {
  const [pdfjsLib, PDFLib] = await Promise.all([loadPdfJs(), loadPdfLib()]);
  return { pdfjsLib, PDFLib };
}
