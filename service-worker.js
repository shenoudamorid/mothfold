// Keeps a full copy of the game on the device, so it runs without a connection.
// When you change any file, raise VERSION: phones then fetch the new copy.

const VERSION = 'mothfold-1.1.0';

const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/base.css',
  'css/screens.css',
  'fonts/bellota-700.woff2',
  'fonts/bellota-text-400.woff2',
  'fonts/bellota-text-700.woff2',
  'fonts/marhey-arabic-700.woff2',
  'fonts/baloo-arabic-400.woff2',
  'fonts/baloo-arabic-600.woff2',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/main.js',
  'js/game.js',
  'js/input.js',
  'js/tutorial.js',
  'js/audio.js',
  'js/core/ar.js',
  'js/core/content.js',
  'js/core/geometry.js',
  'js/core/i18n.js',
  'js/core/rng.js',
  'js/core/rules.js',
  'js/core/storage.js',
  'js/view/cloth.js',
  'js/view/moths.js',
  'js/view/shapes.js',
  'js/view/sleepers.js',
  'js/view/view.js',
  'js/ui/icons.js',
  'js/ui/panels.js',
  'js/ui/share.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      // cache: 'reload' skips the browser's own cache, so an update is never half old.
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mothfold-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const page = request.mode === 'navigate';
    const hit = await cache.match(page ? './' : request, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(request);
  })());
});
