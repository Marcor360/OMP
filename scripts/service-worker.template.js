/* Generado por scripts/generate-service-worker.js. Solo guarda los archivos de la aplicación, nunca datos. */
const CACHE_PREFIX = 'omp-app-';
const CACHE_NAME = CACHE_PREFIX + '__VERSION__';
const APP_FILES = __FILES__;
const NAVIGATION_TIMEOUT_MS = 5000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES)));
});

// Sin skipWaiting: las pestañas abiertas conservan los archivos de su versión hasta cerrarse.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
  );
});

const openPage = async (request) => {
  const network = fetch(request);
  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS));

  try {
    const response = await Promise.race([network, timeout]);
    if (response) return response;
  } catch {
    // Sin conexión: se abre la copia guardada.
  }

  return (await caches.match('/index.html')) ?? network;
};

const openAppFile = async (request) => (await caches.match(request)) ?? fetch(request);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (/^\/(_expo|assets|icons)\//.test(url.pathname)) event.respondWith(openAppFile(request));
});
