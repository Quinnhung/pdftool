import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import pdfLib from 'pdf-lib';

// The guide (guide/), the manual (doc/manual → public/guide) and the pictures they share.
const root = new URL('../', import.meta.url), read = name => fs.readFileSync(new URL(name, root), 'utf8');
const guide = read('guide/index.html'), manual = read('doc/manual/manual.html'), shots = JSON.parse(read('guide/img/shots.json')), deck = JSON.parse(read('guide/manual.json'));
const all = (text, pattern) => [...text.matchAll(pattern)];

test('guide: every link leads to a heading that is there, once', () => {
  const ids = all(guide, /\sid="([^"]+)"/g).map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'an id is used twice');
  const links = all(guide, /href="#([^"]+)"/g).map(m => m[1]);
  assert.ok(links.length > 20);
  assert.deepEqual(links.filter(id => !ids.includes(id)), []);
  // Every chapter and topic can be linked to, and can be found by the search and the contents.
  for (const [, attributes, inside] of all(guide, /<article([^>]*)>([\s\S]*?)<\/article>/g)) assert.match(attributes + inside.split('</h3>')[0], /id="/, inside.slice(0, 80));
});

test('guide: every picture is there, with its size, and one line of text for each ring', () => {
  const pictures = all(guide, /<img src="\.\/img\/([^"]+)" width="(\d+)" height="(\d+)"(?: data-rings="([^"]*)")?[^>]* alt="([^"]+)"/g);
  assert.equal(pictures.length, all(guide, /<img /g).length, 'a picture without size or description');
  for (const [, file, width, height, rings] of pictures) {
    assert.ok(fs.existsSync(new URL(`guide/img/${file}`, root)), file);
    if (!file.endsWith('.webp')) continue;
    const shot = shots[file.replace('.webp', '')];
    assert.deepEqual([Number(width), Number(height), rings || ''], [shot.w, shot.h, shot.rings.map(r => r.join()).join(' ')], `${file}: run npm run manual:images`);
  }
  for (const [figure] of all(guide, /<figure class="shot[^"]*">[\s\S]*?<\/figure>/g)) {
    const rings = (/data-rings="([^"]*)"/.exec(figure)?.[1] || '').split(' ').filter(Boolean).length, list = /<ol class="rings">([\s\S]*?)<\/ol>/.exec(figure)?.[1] || '';
    assert.equal(all(list, /<li>/g).length, rings, figure.slice(0, 120));
  }
});

test('manual: its pictures are there and match the text; no picture is left over', () => {
  const used = all(manual, /data-shot="([^"]+)"/g).map(m => m[1]);
  assert.deepEqual(used.filter(name => name !== 'app-install' && !shots[name]), []);
  for (const [page] of all(manual, /<section class="s"[\s\S]*?<\/section>/g)) {
    const figures = all(page, /<figure[^>]*data-shot="([^"]+)"([^>]*)>/g).filter(([, name, rest]) => !/norings|data-crop/.test(rest) && shots[name]?.rings.some(Boolean));
    if (!figures.length) continue;
    const highest = Math.max(...figures.flatMap(([, name]) => shots[name].rings.map((r, i) => (r ? i + 1 : 0)))), lines = all(page.slice(page.indexOf('class="rings')).split('</ol>')[0], /<li>/g).length;
    assert.ok(lines >= highest, `${figures[0][1]}: ${highest} rings, ${lines} lines`);
  }
  const files = fs.readdirSync(new URL('guide/img', root)).filter(f => /\.(webp|svg)$/.test(f)).map(f => f.replace(/\.\w+$/, ''));
  assert.deepEqual(files.filter(name => !used.includes(name) && !guide.includes(`/img/${name}.`)), []);
});

test('manual: the printed PDF belongs to these pages, and the guide points into it', async () => {
  const pdf = await pdfLib.PDFDocument.load(fs.readFileSync(new URL('public/guide/pdf-workspace-manual.pdf', root)), { updateMetadata: false });
  const pages = all(manual, /<section class="s[ "]/g).length;
  assert.equal(pdf.getPageCount(), pages, 'run npm run manual:pdf');
  assert.match(pdf.getTitle(), /使用手冊/);
  const chapters = all(guide, /<section id="([^"]+)" class="chapter"/g).map(m => m[1]);
  assert.deepEqual(Object.keys(deck).sort(), [...chapters].sort());
  const starts = all(manual, /<section class="s[ "][^>]*>/g).map(([tag]) => /data-guide="([^"]+)"/.exec(tag)?.[1]);
  for (const [chapter, page] of Object.entries(deck)) assert.equal(starts[page - 1], chapter);
});

test('one version everywhere: package.json is the source', () => {
  const { version } = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  assert.deepEqual([lock.version, lock.packages[''].version], [version, version]);
  // The build writes it into the service worker (scripts/site-files.mjs).
  assert.match(read('public/sw.js'), /^const VERSION = 'dev', BUILD = '', FILES = \{\}, PAGES = \{\}, HEADERS = \{\};$/m);
  assert.match(read('vite.config.js'), /writeSiteFiles\(.*__APP_VERSION__/);
  assert.match(read('history.md'), new RegExp(`^## \\d{4}-\\d{2}-\\d{2} — V${version.replaceAll('.', '\\.')} `, 'm'));
  assert.match(read('js/app.js'), /APP_VERSION=__APP_VERSION__/);
});
