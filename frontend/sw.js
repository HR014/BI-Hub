/* Malgudi BI Hub service worker.
 * Pages and data always come from the office server (nothing is cached),
 * so the app never shows stale leads or sales. When the server cannot be
 * reached (for example, off the office Wi-Fi) it shows offline.html instead
 * of the browser's error page. */
const CACHE = 'malgudi-hub-shell-v1';
const SHELL = ['/offline.html', '/shared/app-icons/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')));
});
