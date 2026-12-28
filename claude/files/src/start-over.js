// The way out when the program does not start: forget the stored files and load the site again.
// Without a network they stay, because there is nothing to replace them with.
export async function startOver() {
  try {
    const site = await fetch('./sw.js', { cache: 'no-store' });
    if (!site.ok) return location.replace('./?online'); // the host asks something first
    for (const registration of await navigator.serviceWorker?.getRegistrations() ?? []) await registration.unregister();
    for (const name of await window.caches?.keys() ?? []) await caches.delete(name);
  } catch { /* no network */ }
  location.reload();
}
