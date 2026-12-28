// The built site behind a server that answers like Cloudflare Pages, including its "are you human" page.
// The other tests use the development server, where nothing is stored (public/sw.js needs a build).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';

export async function buildSite(version) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qu-pdf-site-')), mode = process.env.NODE_ENV;
  // Whatever this process has been doing before: the real site is a production build.
  process.env.NODE_ENV = 'production';
  try { await build({ logLevel: 'error', define: { __APP_VERSION__: JSON.stringify(version) }, build: { outDir, emptyOutDir: true, reportCompressedSize: false } }); }
  finally { if (mode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = mode; }
  return outDir;
}

// Cloudflare calls these static files and lets them through. A page, a font of pdf.js or the manifest is not one of them.
const STATIC = /\.(js|css|webp|svg|png|ico|txt|ttf|woff2?|pdf)$/;
const TYPES = { html: 'text/html; charset=utf-8', js: 'application/javascript', mjs: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', webmanifest: 'application/manifest+json', wasm: 'application/wasm', pdf: 'application/pdf' };
const CHECK_PAGE = pass => `<!doctype html><title>Just a moment...</title><h1>Are you human?</h1><script>setTimeout(()=>{document.cookie='cf_clearance=${pass}; path=/';location.reload()},400)</script>`;

// The headers for an address: what _headers says, on top of the host's own.
function headersFor(dir, address) {
  const headers = { 'Cache-Control': 'public, max-age=0, must-revalidate' };
  let holds = false;
  for (const line of fs.readFileSync(path.join(dir, '_headers'), 'utf8').split('\n')) {
    if (line.startsWith('/')) holds = address.startsWith(line.trim().replace('*', ''));
    else if (holds && /^\s+\S/.test(line)) { const [name, value] = line.trim().split(/:\s*(.+)/); headers[name] = value; }
  }
  return headers;
}

export async function serve(dir) {
  let pass = 0, checks = 0, pagesOnly = false, seen = [], changes = {};
  const server = http.createServer((request, response) => {
    const { pathname, search } = new URL(request.url, 'http://x'), send = (status, headers, body = '') => { response.writeHead(status, headers); response.end(body); };
    seen.push(request.url);
    // Turned away until the check page has set this cookie. The page is cut off from the window that opened it.
    if (pass && !(request.headers.cookie || '').includes(`cf_clearance=${pass}`) && !(pagesOnly && STATIC.test(pathname))) {
      return send(403, { 'Content-Type': TYPES.html, 'cf-mitigated': 'challenge', 'Cache-Control': 'no-store', 'Cross-Origin-Opener-Policy': 'same-origin' }, CHECK_PAGE(pass));
    }
    if (/\/index\.html$|[^/]\.html$/.test(pathname)) return send(308, { Location: pathname.replace(/(index)?\.html$/, '') });
    let file = path.join(dir, decodeURIComponent(pathname));
    if (!pathname.endsWith('/') && fs.existsSync(file) && fs.statSync(file).isDirectory()) return send(308, { Location: `${pathname}/` });
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    else if (!fs.existsSync(file) && fs.existsSync(`${file}.html`)) file += '.html';
    if (changes[pathname] === 'error') return send(500, {});
    if (changes[pathname] === 'forbidden') return send(403, { 'Content-Type': TYPES.html }, 'No');
    let status = 200;
    // Without a 404.html, the start page answers for everything that does not exist, with status 200.
    if (!fs.existsSync(file) || changes[pathname] === 'missing') {
      const own = path.join(dir, '404.html');
      [file, status] = fs.existsSync(own) ? [own, 404] : [path.join(dir, 'index.html'), 200];
    }
    // Asked for too early, such an answer can be kept for this address, long after the file is there.
    if (changes[pathname] === 'kept' && !search) file = path.join(dir, 'index.html');
    send(status, { 'Content-Type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream', ...headersFor(dir, pathname) }, fs.readFileSync(file));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    publish(next, exceptions = {}) { dir = next; changes = exceptions; },
    // From now on every visitor has to pass the check page (again), or nobody. The real site has been seen to let
    // sw.js through and to stop pages at the same time, for a visitor whose last proof is too old ('pages').
    askForProof(what = 'all') { pass = what ? ++checks : 0; pagesOnly = what === 'pages'; },
    // What was asked for since the last time.
    requests() { const all = seen; seen = []; return all; },
    close: () => new Promise(done => { server.close(done); server.closeAllConnections(); })
  };
}
