const CACHE_NAME = 'qu-pdf-workspace-v4.9.1-s31';
const APP_SHELL = './', GUIDE = './guide/';
// Without a network, for those who never opened the guide with one.
const noGuide = () => new Response('<!doctype html><html lang="zh-TW"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>詳細說明</title><p style="max-width:32em;margin:3em auto;padding:0 1em;font:16px/1.8 sans-serif">現在沒有網路。詳細說明要先在有網路的時候打開過一次，之後離線才看得到。</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.add(new Request(APP_SHELL, { cache: 'reload' })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.endsWith('/sw.js') ||
    /\.(pdf|jpe?g|png)$/i.test(url.pathname)
  ) return;

  if (request.mode === 'navigate') {
    // Kept for use without a network: the app's own start page, and the guide. Never error or other pages.
    const scope = new URL(self.registration.scope).pathname;
    const isShell = url.pathname === scope || url.pathname === scope + 'index.html', isGuide = url.pathname === scope + 'guide/';
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok && (isShell || isGuide)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(isGuide ? GUIDE : APP_SHELL, copy));
          }
          return response;
        })
        .catch(() => isGuide ? caches.match(GUIDE).then(page => page || noGuide()) : caches.match(APP_SHELL))
    );
    return;
  }

  // The app settings (name, icon, file types) always come from the network first, so an install or
  // an app update never uses an old copy.
  if (url.pathname.endsWith('/manifest.webmanifest')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request)
      .then(cached => cached || fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }))
  );
});
