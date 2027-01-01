/* Κρατά μόνο τα αρχεία της εφαρμογής. Τα δεδομένα σου δεν περνούν από εδώ. */
const V = 'navara-1.1.2';
const FILES = ['./', 'index.html', 'style.css', 'core.js', 'catalog.js', 'bridge-code.js', 'app.js', 'manifest.webmanifest', 'fonts/commissioner-greek.woff2', 'fonts/commissioner-latin.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('navara-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
