const CACHE = 'asistencia-v1';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
});

// App shell: cache-first. Llamadas al backend (Apps Script) siempre van a la red
// (si falla, la app ya maneja la cola offline en IndexedDB).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // deja pasar llamadas al backend

  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
