import fs from 'node:fs';
import path from 'node:path';
import { leftOut, siteFiles, walk } from './site-files.mjs';

const distDir = path.resolve('dist');
const manifestPath = path.join(distDir, '.vite', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entries = Object.entries(manifest);

// Vite 7 can expose the HTML entry as index.html while the actual source
// module remains discoverable through src, so support both manifest shapes.
const mainEntry = entries.find(([, item]) => item.src === 'src/main.js')
  ?? entries.find(([key]) => /(?:^|\/)src\/main\.js$/.test(key))
  ?? entries.find(([key]) => /(?:^|\/)main\.js$/.test(key))
  ?? entries.find(([key]) => key === 'index.html')
  ?? entries.find(([, item]) => /^assets\/index-[^/]+\.js$/.test(item.file ?? ''));

if (!mainEntry) {
  const available = entries
    .map(([key, item]) => `${key} -> ${item.file ?? '(no file)'}`)
    .join('\n');
  throw new Error(`Main entry not found in Vite manifest. Available entries:\n${available}`);
}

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

// The home screen loads the shell only. The workspace (page grid, 加工, outputs and all PDF
// processing) is a separate chunk that loads once a file is opened.
// Rollup may list a chunk under its source path or, when other chunks import from it, as `_name-hash.js`.
const chunk = (name) => manifest[`js/${name}.js`] ?? entries.map(([, item]) => item).find((item) => item.name === name && item.isDynamicEntry);
const lazyModules = ['app', 'workspace'];
const notLazy = lazyModules.filter((name) => !chunk(name)?.isDynamicEntry || initialFiles.has(chunk(name).file));
if (notLazy.length) throw new Error(`Modules expected to load on demand: ${notLazy.join(', ')}`);

const homeFiles = new Set(initialFiles);
(function collectStatic(item) {
  if (!item) return;
  if (item.file?.endsWith('.js')) homeFiles.add(item.file);
  for (const imported of item.imports ?? []) collectStatic(manifest[imported]);
})(chunk('app'));
const homeHeavy = [...homeFiles].filter((file) => heavyPattern.test(file) || /PDFLib\./.test(fs.readFileSync(path.join(distDir, file), 'utf8')));
if (homeHeavy.length) throw new Error(`PDF processing code is loaded by the home screen: ${homeHeavy.join(', ')}`);
const homeBytes = [...homeFiles].reduce((sum, file) => sum + byteSize(file), 0);

// The guide is a page of its own: built, with its pictures, and with the manual beside it.
const guide = fs.readFileSync(path.join(distDir, 'guide', 'index.html'), 'utf8');
const pictures = [...guide.matchAll(/<img src="\.\.\/(assets\/[^"]+)"/g)].map(([, file]) => file);
const lost = [...pictures, 'guide/theme.js', 'guide/pdf-workspace-manual.pdf'].filter((file) => !fs.existsSync(path.join(distDir, file)));
if (pictures.length < 20 || lost.length) throw new Error(`Guide not complete: ${pictures.length} pictures, missing ${lost.join(', ') || 'none'}`);

// The host can ask for proof of being human before it gives out anything but the usual types of files. An update
// must not depend on others, or an app that has been offline for a while cannot get it.
const unusual = walk(path.join(distDir, 'assets')).filter((file) => !/\.(js|css|webp|svg|png)$/.test(file));
if (unusual.length) throw new Error(`Built files the host may hold back: ${unusual.join(', ')}`);

// The host answers a file that is not there with 404.html and status 404, and no answer may be kept for long: a
// wrong one would be kept as well.
if (!fs.existsSync(path.join(distDir, '404.html'))) throw new Error('404.html is missing');
if (/cache-control/i.test(fs.readFileSync(path.join(distDir, '_headers'), 'utf8').replace(/^#.*$/gm, ''))) throw new Error('_headers: Cache-Control also holds for wrong answers');

// What a visitor stores (public/sw.js): the version, and exactly the files and pages of this build.
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const worker = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf8'), stored = siteFiles(distDir), storedUrls = Object.keys(stored.files);
if (!worker.includes(`const VERSION = "V${version}", BUILD = '${stored.build}', FILES = ${JSON.stringify(stored.files)}, PAGES = ${JSON.stringify(stored.pages)}, HEADERS = ${JSON.stringify(stored.headers)};`)) throw new Error('dist/sw.js does not hold the files of this build');
if (!/default-src 'self'/.test(stored.headers['Content-Security-Policy'])) throw new Error('The stored pages have no security headers');
for (const needed of ['./', './guide/', './manifest.webmanifest', './pdfjs/wasm/openjpeg.wasm', './pdfjs/wasm/jbig2.wasm', './pdfjs/cmaps/UniCNS-UCS2-H.bcmap', './pdfjs/standard_fonts/FoxitFixed.pfb']) {
  if (!(needed in stored.files)) throw new Error(`Not stored for use without a network: ${needed}`);
}
const storedBytes = walk(distDir).filter((file) => !leftOut(path.relative(distDir, file).split(path.sep).join('/'))).reduce((sum, file) => sum + fs.statSync(file).size, 0);
const MAX_STORED = 10 * 1024 * 1024;
if (storedBytes > MAX_STORED) throw new Error(`The stored site is over its budget: ${storedBytes} bytes > ${MAX_STORED} bytes`);

console.log('Bundle check passed.');
console.log(`Initial JS: ${(initialBytes / 1024).toFixed(1)} KB across ${initialFiles.size} file(s)`);
console.log(`Lazy JS: ${(dynamicBytes / 1024).toFixed(1)} KB across ${dynamicFiles.size} file(s)`);
console.log(`Home screen JS (shell included): ${(homeBytes / 1024).toFixed(1)} KB across ${homeFiles.size} file(s)`);
console.log(`Initial JS budget: ${MAX_INITIAL_JS / 1024} KB`);
console.log(`Guide: ${pictures.length} pictures and the manual`);
console.log(`Stored on the visitor's computer: ${(storedBytes / 1024 / 1024).toFixed(1)} MB in ${storedUrls.length} files`);
