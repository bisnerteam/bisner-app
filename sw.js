/**
 * BISNER — Service Worker (PWA).
 * Permite instalar la app en el celular: ícono propio, pantalla completa,
 * arranque instantáneo y la app sigue abriendo aunque la conexión falle.
 *
 * La IA (/api/*) NUNCA se guarda en caché: siempre va en vivo a Groq.
 */
const CACHE = 'bisner-v1';
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo-bisner.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // La IA y los modelos nunca en caché: siempre en vivo.
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') )) {
    return; // deja pasar sin interceptar
  }

  // Solo controlamos lo mismo-origen (las fuentes de Google van en vivo).
  if (url.origin !== self.location.origin) return;

  // Navegación (abrir la app): red primero, caché de respaldo -> funciona sin conexión.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Assets estáticos: caché primero, actualizar de fondo (stale-while-revalidate).
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
