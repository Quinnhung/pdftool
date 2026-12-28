// The way out when the program, or a part of it, does not load: a stored file is damaged, or the browser kept a
// wrong copy of one. (While a release spreads, the host can answer with another page. V4.10.2 and older let
// browsers keep such an answer for a year.) Loading the page again would only bring that copy back. So all
// files are forgotten and stored again by public/sw.js, which checks each one.
const LIMIT = 180_000;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Does this worker have every file? Being asked, it gets the missing ones.
const complete = worker => new Promise(resolve => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = event => resolve(!!event.data);
  setTimeout(resolve, 1500, false);
  worker.postMessage('version', [port2]);
});

async function storeAgain() {
  const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' }), end = Date.now() + LIMIT;
  while (!(registration.active?.state === 'activated' && await complete(registration.active))) {
    if (Date.now() > end || !(registration.installing || registration.waiting || registration.active)) return false;
    await pause(300);
  }
  return true;
}

// → false without a network: then the stored files stay, because there is nothing to replace them with.
async function startOver() {
  try {
    const site = await fetch('./sw.js', { cache: 'no-store' });
    let ready = site.ok; // if not, the host asks something first
    if (ready) {
      for (const registration of await navigator.serviceWorker?.getRegistrations() ?? []) await registration.unregister();
      for (const name of await window.caches?.keys() ?? []) await caches.delete(name);
      if (navigator.serviceWorker && !import.meta.env.DEV) ready = await storeAgain();
    }
    if (ready) location.reload(); else location.replace('./?online');
    return true;
  } catch { return false; }
}

export async function loadAgain(app, reason) {
  app.innerHTML = '<p class="boot-wait" role="status">程式有檔案不完整，正在重新下載，請稍候…</p>';
  if (!await startOver()) loadFailed(app, reason);
}

export function loadFailed(app, reason = '可能是網路中斷，或存在這台裝置上的程式不完整。請確認有網路，再重新載入。') {
  app.innerHTML = '<div class="boot-error" role="alert"><b>工作台載入失敗</b><p></p><button class="btn btn-primary" type="button">重新載入</button></div>';
  app.querySelector('p').textContent = reason;
  app.querySelector('button').onclick = () => loadAgain(app, reason);
}
