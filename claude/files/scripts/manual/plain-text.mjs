// Chromium prints some Chinese characters with the code of a radical that looks the same (⽉ for 月),
// so they cannot be found by searching. This puts the ordinary characters back: only the tables
// that say which letter a shape stands for (ToUnicode) change, not how anything looks.
import { PDFDocument, PDFName, PDFRawStream, PDFDict, decodePDFRawStream } from 'pdf-lib';
import { foldRadicals } from '../../js/text-extract.js';

const read = hex => String.fromCharCode(...hex.match(/.{4}/g).map(h => parseInt(h, 16)));
const write = s => [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('');

function foldMap(text) {
  const map = new Map();
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, code, to] of body.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) map.set(code.toUpperCase(), read(to));
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, a, b, to] of body.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
    const first = parseInt(a, 16), start = read(to);
    for (let k = 0; k <= parseInt(b, 16) - first; k++) map.set((first + k).toString(16).toUpperCase().padStart(a.length, '0'), start.slice(0, -1) + String.fromCharCode(start.charCodeAt(start.length - 1) + k));
  }
  let changed = 0;
  const lines = [...map].map(([code, s]) => { const f = foldRadicals(s); if (f !== s) changed++; return `<${code}> <${write(f)}>`; });
  if (!changed) return null;
  const blocks = [];
  for (let i = 0; i < lines.length; i += 100) blocks.push(`${Math.min(100, lines.length - i)} beginbfchar\n${lines.slice(i, i + 100).join('\n')}\nendbfchar`);
  const head = text.slice(0, text.search(/\d+\s+beginbf(char|range)/)), tail = text.slice(text.search(/endcmap/));
  return { changed, text: `${head}${blocks.join('\n')}\n${tail}` };
}

export async function plainText(bytes, change = () => {}) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  let changed = 0;
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || !object.has(PDFName.of('ToUnicode'))) continue;
    const ref = object.get(PDFName.of('ToUnicode')), stream = pdf.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) continue;
    const made = foldMap(Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1'));
    if (made) { pdf.context.assign(ref, pdf.context.flateStream(made.text)); changed += made.changed; }
  }
  change(pdf, changed);
  return Buffer.from(await pdf.save());
}
