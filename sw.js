/* ShopBook service worker — network-first for HTML so updates reach phones immediately.
   Static assets (icon, manifest) are cache-first. Bump CACHE on every deploy. */
const CACHE = 'shopbook-v10';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const STATIC = ['/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHTMLRequest(req) {
  if (req.mode === 'navigate') return true;
  const url = new URL(req.url);
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('/')) return true;
  const accept = req.headers.get('accept') || '';
  return accept.includes('text/html');
}

function isStaticAsset(req) {
  const url = new URL(req.url);
  return STATIC.some((p) => url.pathname.endsWith(p));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML / navigation: network-first — always serve the freshest app when online,
  // fall back to the cached shell offline.
  if (isHTMLRequest(req)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Static assets: cache-first, refresh in the background.
  if (isStaticAsset(req)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Everything else same-origin: network with cache fallback.
  e.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true })));
});
