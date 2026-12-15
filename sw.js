/* Bloom service worker: offline cache (stale-while-revalidate) and notification clicks. */
const CACHE = 'bloom-v6';
const ASSETS = ['./', 'index.html', 'styles.css', 'firebase-config.js', 'content.js', 'app.js', 'remote.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // The beta lives in its own folder with its own service worker; never serve it from this cache.
  if (new URL(req.url).pathname.startsWith(new URL('./beta/', self.registration.scope).pathname)) return;
  const path = new URL(req.url).pathname;
  const isApp = req.mode === 'navigate' && (path.endsWith('/') || path.endsWith('/index.html'));
  const key = isApp ? 'index.html' : req;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(key, { ignoreSearch: isApp });
    const fresh = fetch(req).then((res) => {
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tab = e.notification.tag === 'bloom-timer' ? 'timer' : 'today';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) { c.postMessage({ type: 'open-tab', tab }); return c.focus(); }
    }
    return self.clients.openWindow('./?tab=' + tab);
  }));
});
