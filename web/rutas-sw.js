const offlinePage = new URL("rutas-sin-conexion.html", self.registration.scope).href;
const offlineCache = "vinicius-rutas-offline-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(offlineCache).then((cache) => cache.add(offlinePage)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => event.waitUntil(clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== "navigate" || event.request.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname.startsWith("/api/") ||
      url.searchParams.get("app") !== "rutas") return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(offlinePage)) || Response.error()));
});

self.addEventListener("push", (event) => {
  try {
    const notice = event.data.json();
    const href = /^#\/panel(?:\/|$)/.test(notice.href || "") ? notice.href : "#/panel/notificaciones";
    event.waitUntil(self.registration.showNotification(notice.title || "Vinicius Molding", {
      body: notice.body, tag: notice.id, icon: "assets/rutas-192.png", data: { href },
    }));
  } catch (_) { /* Ignore invalid payloads. */ }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL("?app=rutas" + (event.notification.data?.href || "#/panel/notificaciones"), self.registration.scope);
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
    const open = windows.find(client => client.url.startsWith(self.registration.scope) && client.url.includes("app=rutas"));
    if (open) {
      await open.navigate(url.href);
      return open.focus();
    }
    return clients.openWindow(url.href);
  }));
});
