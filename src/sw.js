/* Service worker aplikacji webowej: działa offline, a nowa wersja wczytuje się przy następnym uruchomieniu. */
const CACHE = 'forge-__VERSION__';
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Strona: najpierw sieć (świeża wersja), bez sieci kopia z pamięci. Pozostałe pliki: najpierw pamięć.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // inne strony (np. usun-konto.html) idą zwykłą drogą, żeby nie nadpisały kopii aplikacji
  if (req.mode === 'navigate' && !/(\/|index\.html)$/.test(new URL(req.url).pathname)) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return r; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
