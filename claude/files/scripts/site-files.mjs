// The list of files that the service worker (public/sw.js) stores on the visitor's computer.
// vite.config.js writes it into dist/sw.js at the end of every build.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const mark = data => crypto.createHash('sha256').update(data).digest('hex').slice(0, 8);
export const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

// Left out: files for the host and the build itself, licence texts, the checklist for testers, and the
// printed manual (almost 5 MB; it opens from the site).
export const leftOut = file => /^(sw\.js|_headers|test-plan\.html)$|^\.|(^|\/)LICENSE[^/]*$|\.pdf$/.test(file);

export function siteFiles(dir) {
  // A file is stored with its headers, so when those change every file counts as changed.
  const files = {}, pages = {}, headers = mark(fs.readFileSync(path.join(dir, '_headers')));
  for (const full of walk(dir).sort()) {
    const file = path.relative(dir, full).split(path.sep).join('/');
    if (leftOut(file)) continue;
    const data = fs.readFileSync(full), url = './' + file.replace(/(^|\/)index\.html$/, '$1');
    // The name of a built file already holds a mark of its contents.
    files[url] = file.startsWith('assets/') ? headers.slice(0, 4) : mark(headers + mark(data));
    if (!file.endsWith('.html')) continue;
    const script = /<script type="module"[^>]* src="[^"]*(assets\/[^"]+\.js)"/.exec(data.toString());
    if (!script) throw new Error(`${file}: no script of this build found`);
    pages[url] = script[1];
  }
  return { files, pages, build: mark(JSON.stringify([files, pages])) };
}

const EMPTY = "const VERSION = 'dev', BUILD = '', FILES = {}, PAGES = {};";
export function writeSiteFiles(dir, version) {
  const sw = path.join(dir, 'sw.js'), source = fs.readFileSync(sw, 'utf8'), { files, pages, build } = siteFiles(dir);
  if (source.split(EMPTY).length !== 2) throw new Error('public/sw.js: the line for the build is missing');
  fs.writeFileSync(sw, source.replace(EMPTY, () => `const VERSION = ${JSON.stringify(version)}, BUILD = '${build}', FILES = ${JSON.stringify(files)}, PAGES = ${JSON.stringify(pages)};`));
}
