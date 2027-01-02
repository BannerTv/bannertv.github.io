/*════════════════════════════════════════════════════════════════════

ARCHIVO:         sw.js (service worker de GitHub Pages)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Service worker mínimo para la INSTALABILIDAD de la
                 PWA: permite «Crear acceso directo» y el arranque
                 standalone. Estrategia stale-while-revalidate SOLO para
                 recursos propios del sitio (html/css/js/iconos); el
                 /exec del GAS (datos en vivo) pasa SIEMPRE directo a
                 la red — la pared nunca muestra datos viejos por el SW.
VERSIÓN:         1.0
DEPENDENCIAS:    ninguna (registrado por index.html)
════════════════════════════════════════════════════════════════════*/

var CACHE = 'bannertv-sw-v1';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (claves) {
      return Promise.all(claves.filter(function (c) { return c !== CACHE; })
        .map(function (c) { return caches.delete(c); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (e.request.url.indexOf(self.location.origin) !== 0) return;
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(e.request).then(function (hit) {
        var red = fetch(e.request).then(function (r) {
          if (r && r.status === 200) c.put(e.request, r.clone());
          return r;
        }).catch(function () { return hit; });
        return hit || red;
      });
    })
  );
});
