// The site works from files stored on this computer. Opening it, or a PDF from Windows, asks the network
// for nothing, so it is quick, works offline, and never meets the host's "are you human" page: that page
// would take the place of the app, and the PDF that was being opened would be lost.
// The network is used to store a new version (all of its files or none), and for addresses with ?online.
//
// The build fills in the next line (scripts/site-files.mjs): the version, a mark of this build, every file
// with a mark of its contents, and the pages themselves with their headers.
// The browser itself asks for this file now and then. When it has changed, a new version is stored.
//
// The pages come along in here because the host can let this file, styles and pictures through and still ask
// "are you human" for a page. An app that is offline all day has no recent proof, so it would never get them.
const VERSION = 'dev', BUILD = '', FILES = {}, PAGES = {}, HEADERS = {};

const PREFIX = 'qu-pdf-app-', STORE = `${PREFIX}${VERSION}-${BUILD}`, LIST = './stored-files.json';
const BEFORE = 'qu-pdf-workspace-'; // stores made by V4.9.1 and older, which held only part of the files
const SCOPE = new URL(self.registration.scope).pathname;

const complete = async name => (await caches.open(name)).match(LIST);
// Stores of other versions, newest first.
const others = async () => (await caches.keys()).filter(name => (name.startsWith(PREFIX) || name.startsWith(BEFORE)) && name !== STORE).reverse();
async function previous() {
  for (const name of await others()) if (await complete(name)) return name;
  return null;
}

const pageOf = url => new Response(PAGES[url], { headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });

// A file from the site, checked: while a release is being published, or when the host asks for proof of
// being human, the answer is a page instead.
async function ask(url, cache) {
  const response = await fetch(new Request(url, { cache, priority: 'low' }));
  if (response.ok && !response.redirected && !/^text\/html/i.test(response.headers.get('content-type') || '')) return response;
  // While a version is being stored, Chrome allows three requests at a time. An answer that nobody reads
  // would take one of these places for good, and after three of them nothing moves any more.
  response.body?.cancel().catch(() => {});
  throw Object.assign(new Error(`${response.status} ${url.split('?')[0]}`), { check: response.status === 403 || response.headers.has('cf-mitigated') });
}
// Something on the way may keep a wrong answer for this address, so the second try has an address of its own.
const download = (url, cache) => ask(url, cache).catch(async () => {
  const response = await ask(`${url}?${BUILD}`, 'reload');
  return new Response(response.body, { headers: response.headers });
});

// Files that did not change are taken from the previous version. After an interruption the next try goes on
// from there. The list is written last: a store that has it is complete.
async function storeAll() {
  const store = await caches.open(STORE), before = await previous();
  const old = before && await caches.open(before), had = old ? await (await old.match(LIST)).json() : {};
  const queue = Object.keys(FILES);
  const done = await Promise.allSettled(Array.from({ length: 8 }, async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (await store.match(url)) continue;
      const same = had[url] === FILES[url] && await old.match(url);
      // The page may just have loaded a built file itself. Their names change with their contents.
      const cache = url.startsWith('./assets/') && !(url in had) ? 'default' : 'reload';
      try { await store.put(url, url in PAGES ? pageOf(url) : same || await download(url, cache)); }
      catch (error) { queue.length = 0; throw error; }
    }
  }));
  const problems = done.filter(result => result.status === 'rejected').map(result => result.reason);
  if (problems.length) throw problems.find(problem => problem.check) || problems[0];
  await store.put(LIST, new Response(JSON.stringify(FILES), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('install', event => event.waitUntil(storeAll().then(() => self.skipWaiting(), async error => {
  await tellWindows({ failed: error.message, check: !!error.check });
  throw error;
})));

// A window that is open keeps running the version it started with. The files of that version stay until the
// next release, so nothing it still has to load is missing.
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await others(), keep = await previous() || names[0];
  await Promise.all(names.filter(name => name !== keep).map(name => caches.delete(name)));
  await self.clients.claim();
  await tellWindows({ stored: VERSION });
})()));

// js/update.js listens, in windows of other versions too: these messages have to stay as they are.
async function tellWindows(message) {
  for (const client of await self.clients.matchAll({ includeUncontrolled: true })) client.postMessage(message);
}

// Files can be lost: the visitor clears them, or loads the program again (src/start-over.js).
let repairing;
const repair = () => (repairing ??= storeAll().then(() => tellWindows({ stored: VERSION }), () => {}).finally(() => { repairing = null; }));

// "Which version is stored?" (js/update.js)
self.addEventListener('message', event => {
  if (event.data !== 'version' || !BUILD) return;
  event.waitUntil(complete(STORE).then(list => {
    event.ports[0]?.postMessage(list ? VERSION : '');
    return list || repair();
  }));
});

async function stored(url, event) {
  const file = await (await caches.open(STORE)).match(url, { ignoreVary: true });
  if (file) return file;
  event.waitUntil(repair());
  return fetch(event.request);
}

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  const file = './' + url.pathname.slice(SCOPE.length);
  if (request.mode === 'navigate') {
    // Straight to the site: the way past the host's check, and out of trouble if the stored copy is damaged.
    if (url.searchParams.has('online')) return;
    const page = file.replace(/(^|\/)index\.html$/, '$1');
    if (PAGES[page]) event.respondWith(stored(page, event));
    else if (PAGES[page + '/']) event.respondWith(Response.redirect(`${SCOPE}${page.slice(2)}/`));
    return;
  }
  if (file in FILES) event.respondWith(stored(file, event));
  // A window that still runs the previous version asks for that version's files.
  else if (file.startsWith('./assets/')) event.respondWith(caches.match(request, { ignoreVary: true }).then(found => found || fetch(request)));
});
