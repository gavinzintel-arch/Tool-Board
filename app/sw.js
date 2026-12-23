// Service worker for the installable Tool board maker. Generated into app/sw.js by build.py.
const CACHE = 'tbm-91633b2f002d';
const FONTS = 'tbm-fonts'; // kept across updates
const SHELL = ['./', 'index.html', 'three.min.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('tbm-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Web fonts: serve from cache, refresh in the background.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // App files: network first so updates arrive. The cached copy is used when offline, when the
  // server answers with an error, and when the connection is too slow to answer.
  const net = fetch(req), wait = ms => new Promise(done => setTimeout(done, ms));
  // (at most 30 s: a new version can't take over while this one is busy)
  e.waitUntil(Promise.race([wait(30000), net.then(async r => {
    if (!r.ok) return;
    const copy = r.clone(); // before the page starts reading r
    await (await caches.open(CACHE)).put(req, copy);
  })]).catch(() => {}));
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : undefined);
    if (!hit) return net;
    const r = await Promise.race([net, wait(4000)]).catch(() => null);
    return r && r.ok ? r : hit;
  })());
});
