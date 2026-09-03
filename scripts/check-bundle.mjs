import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const manifestPath = path.join(distDir, '.vite', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entries = Object.entries(manifest);

// Vite 7 may use the HTML entry (e.g. index.html) as the manifest key while
// recording the actual module entry in the item's src field. Support both
// shapes so the check remains stable across Vite manifest formats.
const mainEntry = entries.find(([key, item]) => item.src === 'src/main.js')
  ?? entries.find(([key]) => /(?:^|\/)src\/main\.js$/.test(key))
  ?? entries.find(([key]) => /(?:^|\/)main\.js$/.test(key));
if (!mainEntry) throw new Error('Main entry not found in Vite manifest');

const [, main] = mainEntry;
const initialFiles = new Set();
function collectImports(item) {
  if (!item) return;
  if (item.file?.endsWith('.js')) initialFiles.add(item.file);
  for (const imported of item.imports ?? []) collectImports(manifest[imported]);
}
collectImports(main);

const dynamicFiles = new Set();
function collectDynamic(item) {
  for (const name of item?.dynamicImports ?? []) {
    const child = manifest[name];
    if (!child) continue;
    if (child.file?.endsWith('.js')) dynamicFiles.add(child.file);
    collectDynamic(child);
  }
}
collectDynamic(main);

const byteSize = (file) => fs.statSync(path.join(distDir, file)).size;
const initialBytes = [...initialFiles].reduce((sum, file) => sum + byteSize(file), 0);
const dynamicBytes = [...dynamicFiles].reduce((sum, file) => sum + byteSize(file), 0);

const heavyPattern = /(pdf-engine|pdfjs|pdf-lib|jszip|sortable)/i;
const staticHeavy = [...initialFiles].filter((file) => heavyPattern.test(file));
if (staticHeavy.length) {
  throw new Error(`Heavy PDF/utility chunks are statically loaded: ${staticHeavy.join(', ')}`);
}

const MAX_INITIAL_JS = 300 * 1024;
if (initialBytes > MAX_INITIAL_JS) {
  throw new Error(`Initial JS budget exceeded: ${initialBytes} bytes > ${MAX_INITIAL_JS} bytes`);
}

const expectedTools = ['organize', 'split', 'image', 'text', 'pagenum', 'compress', 'size', 'markdown', 'metadata', 'extract-images', 'crop', 'watermark-v285'];
const missingTools = expectedTools.filter((name) => !entries.some(([key, item]) => key.includes(`js/${name}.js`) || item.file.includes(`js/${name}.`)));
if (missingTools.length) throw new Error(`Missing lazy tool chunks: ${missingTools.join(', ')}`);

console.log('Bundle check passed.');
console.log(`Initial JS: ${(initialBytes / 1024).toFixed(1)} KB across ${initialFiles.size} file(s)`);
console.log(`Lazy JS: ${(dynamicBytes / 1024).toFixed(1)} KB across ${dynamicFiles.size} file(s)`);
console.log(`Lazy tool modules detected: ${expectedTools.length}`);
console.log(`Initial JS budget: ${MAX_INITIAL_JS / 1024} KB`);
