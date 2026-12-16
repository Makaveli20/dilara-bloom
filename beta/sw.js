/* Bloom beta service worker: offline cache (stale-while-revalidate) and notification clicks.
   Lives in /beta/ with scope ./ so it never touches the main app. Bump CACHE on every release. */
const CACHE = 'bloom-beta-11';
const ASSETS = ['./', 'index.html', 'styles.css', 'firebase-config.js', 'content.js', 'app.js', 'remote.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Only clean up this app's own old caches; the main app (bloom-v*) shares the origin.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bloom-beta-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const isApp = req.mode === 'navigate' && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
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
  const tag = e.notification.tag || '';
  const tab = tag === 'bloom-timer' ? 'focus' : tag.startsWith('x-') || tag.startsWith('c-') ? 'school' : 'today';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const scope = self.registration.scope;
    for (const c of list) {
      if (c.url.startsWith(scope) && 'focus' in c) { c.postMessage({ type: 'open-tab', tab }); return c.focus(); }
    }
    return self.clients.openWindow('./?tab=' + tab);
  }));
});
