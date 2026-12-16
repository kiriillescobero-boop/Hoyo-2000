// Hoyo 2000 · service worker generado al construir con Vite (no editar en vite/dist: sale de vite/src/sw-plantilla.js).
// - Precarga todos los archivos del juego (con hash en el nombre) en la instalación.
// - La página y los archivos se sirven desde la caché: el juego abre al instante y funciona sin conexión.
// - Una versión nueva se instala en segundo plano y espera; la página muestra «Hay una versión nueva».
// - /api/ (multijugador, comunidad, récords) nunca pasa por la caché.
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const C = 'hoyo2000-' + VERSION;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(PRECACHE))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('hoyo2000') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', (e) => { if (e.data && e.data.t === 'activar') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') {
    // la página: de la caché de esta versión (la query, como ?sala=ABCD, no cuenta); si no está, de la red
    e.respondWith(caches.open(C).then((c) => c.match('./', { ignoreSearch: true }).then((m) => m || fetch(r))));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then((m) => m || fetch(r).then((res) => {
    if (res.ok && /\/assets\//.test(u.pathname)) { const cp = res.clone(); caches.open(C).then((c) => c.put(r, cp)); }
    return res;
  })));
});
