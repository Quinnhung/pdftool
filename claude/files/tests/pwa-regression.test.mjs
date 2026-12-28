import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { siteFiles, writeSiteFiles } from '../scripts/site-files.mjs';

const readSource = name => fs.readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('installed app opens PDF files from the system, each launch in its own window', async () => {
  const manifest = JSON.parse(await readSource('public/manifest.webmanifest'));
  assert.deepEqual(manifest.file_handlers, [{ action: './', accept: { 'application/pdf': ['.pdf'] }, launch_type: 'single-client' }]);
  assert.equal(manifest.launch_handler.client_mode, 'navigate-new');
  assert.equal(manifest.start_url, './');
  // Not declared on purpose: the default id is start_url, so apps installed before V4.2.0 stay the same app.
  assert.equal(manifest.id, undefined);
});

test('PWA manifest and service worker wiring are present', async () => {
  const update = await readSource('js/update.js');
  const index = await readSource('index.html');
  const manifest = await readSource('public/manifest.webmanifest');
  const sw = await readSource('public/sw.js');

  assert.match(update, /sw\.register\('\.\/sw\.js',\{scope:'\.\/'\}\)/);
  assert.match(index, /rel="manifest" crossorigin="use-credentials" href="\.\/manifest\.webmanifest"/);
  assert.match(index, /theme-color/);
  assert.match(manifest, /"display": "standalone"/);
  assert.match(manifest, /"start_url": "\.\/?"/);
  assert.match(manifest, /"icons"/);
  // Opening the app never waits for the network; ?online is the way around the stored copy.
  assert.match(sw, /if \(url\.searchParams\.has\('online'\)\) return;/);
  assert.match(sw, /if \(PAGES\[page\]\) event\.respondWith\(stored\(page, event\)\)/);
  assert.match(update, /window\.open\('\.\/\?online'\)/);
});

test('the build puts every file the site needs on the list, and the pages themselves with their headers', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'site-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const put = async (name, text) => { await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true }); await fs.writeFile(path.join(dir, name), text); };
  await put('index.html', '<script type="module" crossorigin src="./assets/main-1.js"></script>');
  await put('guide/index.html', '<script src="./theme.js"></script><script type="module" crossorigin src="../assets/guide-1.js"></script>');
  for (const name of ['assets/main-1.js', 'assets/guide-1.js', 'guide/theme.js', 'pdfjs/wasm/a.wasm', 'pdfjs/wasm/LICENSE_A', 'guide/manual.pdf', 'test-plan.html', '_headers', '.vite/manifest.json']) await put(name, name);
  await put('_headers', '# Comment\n/*\n  Content-Security-Policy: default-src \'self\'; img-src data: blob:\n  X-Content-Type-Options: nosniff\n\n/assets/*\n  Cache-Control: immutable\n');
  await put('sw.js', await readSource('public/sw.js'));
  writeSiteFiles(dir, 'V1.2.3');
  const { files, pages, headers, build } = siteFiles(dir), sw = await fs.readFile(path.join(dir, 'sw.js'), 'utf8');
  assert.deepEqual(Object.keys(files).sort(), ['./', './assets/guide-1.js', './assets/main-1.js', './guide/', './guide/theme.js', './pdfjs/wasm/a.wasm']);
  assert.deepEqual(Object.keys(pages), ['./guide/', './']);
  assert.match(pages['./guide/'], /assets\/guide-1\.js/);
  assert.deepEqual(headers, { 'Content-Security-Policy': "default-src 'self'; img-src data: blob:", 'X-Content-Type-Options': 'nosniff' });
  assert.ok(sw.includes(`const VERSION = "V1.2.3", BUILD = '${build}', FILES = ${JSON.stringify(files)}, PAGES = ${JSON.stringify(pages)}, HEADERS = ${JSON.stringify(headers)};`));
  // The mark changes with the contents, so visitors load only what changed.
  await put('pdfjs/wasm/a.wasm', 'new');
  const later = siteFiles(dir);
  assert.notEqual(later.files['./pdfjs/wasm/a.wasm'], files['./pdfjs/wasm/a.wasm']);
  assert.equal(later.files['./guide/theme.js'], files['./guide/theme.js']);
  assert.notEqual(later.build, build);
  // New headers belong to every file.
  await put('_headers', 'other');
  const moved = siteFiles(dir).files;
  for (const url of Object.keys(files)) assert.notEqual(moved[url], later.files[url], url);
  assert.throws(() => writeSiteFiles(dir, 'V1.2.3'), /line for the build/);
});
