const offlinePage = new URL("rutas-sin-conexion.html", self.registration.scope).href;
const offlineCache = "vinicius-rutas-offline-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(offlineCache).then((cache) => cache.add(offlinePage)));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== "navigate" || event.request.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname.startsWith("/api/") ||
      url.searchParams.get("app") !== "rutas") return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(offlinePage)) || Response.error()));
});
