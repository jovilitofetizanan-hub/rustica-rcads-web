// RCADS service worker v2 — FAST OPEN.
// The app opens at once from the copy saved on the phone, and the newest RCADS is downloaded in the background
// for the next open. The green "NEW RCADS VERSION" banner still appears when a new version is uploaded
// (it checks GitHub directly and its update clears this cache). Supabase / other sites are never cached.
const CACHE = 'rcads-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {}))))); // each file on its own: one missing icon no longer blocks the rest
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function save(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;                 // Supabase, CDNs: straight to network
  if (u.searchParams.has('chk') || u.searchParams.has('v')) return; // version check / forced update: always the network

  const isPage = r.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname);
  const key = isPage ? './index.html' : r;

  e.respondWith(caches.open(CACHE).then(c => c.match(key, { ignoreSearch: isPage }).then(hit => {
    const net = fetch(r).then(res => save(isPage ? './index.html' : r, res));
    if (hit) {                          // FAST: show the saved copy now, refresh it in the background
      e.waitUntil(net.catch(() => {}));
      return hit;
    }
    return net.catch(() => caches.match('./index.html'));   // first open: from the network
  })));
});
