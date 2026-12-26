/* TAI.WORLD Service Worker · Lightweight offline support */
const CACHE_NAME = 'tai-world-v3.2';
const PRECACHE = [
  './',
  './index.html',
  './tai-site.css?v=3.2',
  './tai-site.js?v=3.2',
  './cv/',
  './favicon.svg',
  './icon-192.png',
  './site.webmanifest',
  './tai-sunset.webp',
  './tai-hillside.webp',
  './tai-avatar.webp',
  './tai-solar.webp',
  './tai-radar.webp',
  './tai-finance.webp'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Network-first for HTML navigations so deployments reflect immediately.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Stale-while-revalidate for local static assets.
  event.respondWith(
    caches.match(request).then(cached => {
      const fresh = fetch(request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(request, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
