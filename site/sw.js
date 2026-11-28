// Friday Night Dynasty: keeps the game on the device so it opens without a connection.
// Pages are fetched from the network first, so a new version arrives as soon as there is a connection; the copy
// kept here is only used when the network cannot be reached. Online play still needs a connection.
const CACHE = 'fnd-v2';
const CORE = ['./', 'index.html', 'play/index.html', 'style.css', 'main.js', 'manifest.webmanifest', 'favicon.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/logo.webp', 'devnotes.json', 'play/pa/index.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => undefined)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only this site's own files. The online server is never answered from here.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit ?? (req.mode === 'navigate' ? caches.match('play/index.html') : undefined)).then((hit) => hit ?? Response.error())),
  );
});
