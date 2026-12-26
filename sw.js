/* TAI.WORLD Service Worker · Network-First for HTML/CSS/JS so updates appear immediately */
const CACHE_NAME = 'tai-world-v4.1';
const PRECACHE = [
  './',
  './index.html',
  './tai-site.css?v=4.1',
  './tai-site.js?v=4.1',
  './cv/',
  './solar/',
  './solar/app.css',
  './solar/solax-ui.css',
  './solar/home.css',
  './solar/solar.js',
  './solar/home.js',
  './solar/evn-roi.js',
  './solar/solax-ui.js',
  './solar/cloud-sync.js',
  './favicon.svg',
  './icon-192.png',
  './site.webmanifest',
  './tai-sunset.webp',
  './tai-hillside.webp',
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

  // Network-first for HTML, CSS & JS so deployments appear immediately online.
  if (request.mode === 'navigate' || /\.(css|js)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request).then(r => r || (request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // Stale-while-revalidate for local static images & icons.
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
