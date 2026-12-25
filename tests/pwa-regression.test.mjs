import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';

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
  const main = await readSource('src/main.js');
  const index = await readSource('index.html');
  const manifest = await readSource('public/manifest.webmanifest');
  const sw = await readSource('public/sw.js');

  assert.match(main, /navigator\.serviceWorker\.register\('\.\/sw\.js'/);
  assert.match(main, /scope: '\.\/'/);
  assert.match(index, /rel="manifest" crossorigin="use-credentials" href="\.\/manifest\.webmanifest"/);
  assert.match(index, /theme-color/);
  assert.match(manifest, /"display": "standalone"/);
  assert.match(manifest, /"start_url": "\.\/?"/);
  assert.match(manifest, /"icons"/);
  assert.match(sw, /CACHE_NAME = 'qu-pdf-workspace-v4\.3\.0[^']*'/);
  assert.match(sw, /response\.ok && isShell/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.match(sw, /endsWith\('\/manifest\.webmanifest'\)/);
  assert.match(sw, /caches\.match\(request\)/);
  assert.match(sw, /\(pdf\|jpe\?g\|png\)/);
});
