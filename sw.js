/* Sello — Offline Service Worker (PC & Mobile PWA) */
var CACHE_NAME = 'sello-v1.0.0';
var ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-mono.svg',
  './css/tokens.css',
  './css/styles.css',
  './css/print.css',
  './js/i18n.js',
  './js/store.js',
  './js/scanner.js',
  './js/app.js',
  './js/views/onboarding.js',
  './js/views/pos.js',
  './js/views/products.js',
  './js/views/receipts.js',
  './js/views/reports.js',
  './js/views/shift.js',
  './js/views/settings.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});
