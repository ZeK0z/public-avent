// Service worker. Page : réseau d'abord (une correction publiée arrive dès la 1re ouverture), cache en secours
// après 3 s ou hors ligne. Autres fichiers : cache d'abord. Ne touche jamais aux données de jeu.
const CACHE = 'avent-9c5b13f9c8';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const PAGE_TIMEOUT_MS = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('avent-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function fromNetwork(req, cache, key) {
  return fetch(req, { cache: 'no-store' }).then((res) => {
    if (res.ok) cache.put(key, res.clone());
    return res;
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || new URL(req.url).pathname.endsWith('/index.html');
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      if (isPage) {
        const key = './index.html';
        const net = fromNetwork(req, cache, key);
        const timeout = new Promise((r) => setTimeout(() => r(null), PAGE_TIMEOUT_MS));
        const res = await Promise.race([net.catch(() => null), timeout]);
        if (res) return res;
        const hit = await cache.match(key);
        return hit || net; // jamais vu en cache : on attend le réseau
      }
      const hit = await cache.match(req);
      const net = fromNetwork(req, cache, req).catch(() => hit);
      if (hit) {
        e.waitUntil(net);
        return hit;
      }
      return net;
    }),
  );
});
