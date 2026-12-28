// The files that the service worker (public/sw.js) stores on the visitor's computer: a list, and the pages
// themselves. vite.config.js writes them into dist/sw.js at the end of every build.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const mark = data => crypto.createHash('sha256').update(data).digest('hex').slice(0, 8);
export const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

// Left out: files for the host and the build itself, licence texts, the checklist for testers, and the
// printed manual (almost 5 MB; it opens from the site).
export const leftOut = file => /^(sw\.js|_headers|404\.html|test-plan\.html)$|^\.|(^|\/)LICENSE[^/]*$|\.pdf$/.test(file);

// The headers of every file: the lines below "/*" in _headers.
function siteHeaders(dir) {
  const lines = /^\/\*\n((?:[ \t]+.+\n?)+)/m.exec(fs.readFileSync(path.join(dir, '_headers'), 'utf8'))?.[1].trim().split('\n') ?? [];
  return Object.fromEntries(lines.map(line => line.trim().split(/:\s*(.+)/).slice(0, 2)));
}
// A file is stored with its headers, so when those change every file counts as changed. V4.10.0 to V4.10.2 had
// the same headers and marked them as b8d16d24. Keeping that mark saves everybody from loading 8 MB again.
function headersMark(headers) {
  const own = mark(JSON.stringify(headers));
  return own === '74b00aab' ? 'b8d16d24' : own;
}

export function siteFiles(dir) {
  const files = {}, pages = {}, headers = siteHeaders(dir), stamp = headersMark(headers);
  for (const full of walk(dir).sort()) {
    const file = path.relative(dir, full).split(path.sep).join('/');
    if (leftOut(file)) continue;
    const data = fs.readFileSync(full), url = './' + file.replace(/(^|\/)index\.html$/, '$1');
    // The name of a built file already holds a mark of its contents.
    files[url] = file.startsWith('assets/') ? stamp.slice(0, 4) : mark(stamp + mark(data));
    if (file.endsWith('.html')) pages[url] = data.toString();
  }
  return { files, pages, headers, build: mark(JSON.stringify([files, pages])) };
}

const EMPTY = "const VERSION = 'dev', BUILD = '', FILES = {}, PAGES = {}, HEADERS = {};";
export function writeSiteFiles(dir, version) {
  const sw = path.join(dir, 'sw.js'), source = fs.readFileSync(sw, 'utf8'), { files, pages, headers, build } = siteFiles(dir);
  if (source.split(EMPTY).length !== 2) throw new Error('public/sw.js: the line for the build is missing');
  fs.writeFileSync(sw, source.replace(EMPTY, () => `const VERSION = ${JSON.stringify(version)}, BUILD = '${build}', FILES = ${JSON.stringify(files)}, PAGES = ${JSON.stringify(pages)}, HEADERS = ${JSON.stringify(headers)};`));
}
