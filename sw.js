/* Service worker: guarda o app no aparelho para funcionar sem internet. */
const VERSION = 'macseg-campo-v4';
const SHELL = [
  './', './index.html', './app.js', './pdf.js', './jspdf.umd.min.js',
  './manifest.webmanifest', './logo-macseg.png',
  './fonts/LiberationSans-Regular.ttf', './fonts/LiberationSans-Bold.ttf',
  './icons/icon-192.png', './icons/icon-512.png', './exceljs.min.js', './jszip.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Google APIs vão direto para a rede
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy));
      return res;
    }))
  );
});
