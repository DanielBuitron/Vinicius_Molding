let fieldMapsSdk;

function loadFieldMapsSdk(key) {
  if (fieldMapsSdk) return fieldMapsSdk;
  fieldMapsSdk = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const url = new URL("https://maps.googleapis.com/maps/api/js");
    url.search = new URLSearchParams({ key, v: "quarterly", loading: "async", callback: "vmFieldMapsReady", language: "es", region: "CO" });
    const timer = setTimeout(fail, 12000);

    function fail() {
      clearTimeout(timer);
      reject(new Error("Google Maps no está disponible."));
    }

    window.gm_authFailure = () => {
      window.dispatchEvent(new Event("field-maps-auth-failed"));
      fail();
    };
    window.vmFieldMapsReady = async () => {
      try {
        const [maps, core] = await Promise.all([google.maps.importLibrary("maps"), google.maps.importLibrary("core")]);
        clearTimeout(timer);
        resolve({ Map: maps.Map, Polyline: maps.Polyline, Circle: maps.Circle, LatLngBounds: core.LatLngBounds });
      } catch (_) { fail(); }
    };

    script.src = url.href;
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });
  return fieldMapsSdk;
}

let fieldLeafletSdk;

function loadFieldLeafletSdk() {
  if (fieldLeafletSdk) return fieldLeafletSdk;
  const assets = [
    Object.assign(document.createElement("link"), {
      rel: "stylesheet", href: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
      integrity: "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=",
    }),
    Object.assign(document.createElement("script"), {
      src: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
      integrity: "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=",
    }),
  ];
  fieldLeafletSdk = Promise.all(assets.map((asset) => new Promise((resolve, reject) => {
    const timer = setTimeout(reject, 8000);
    asset.crossOrigin = "anonymous";
    asset.onload = () => { clearTimeout(timer); resolve(); };
    asset.onerror = () => { clearTimeout(timer); reject(); };
    document.head.append(asset);
  }))).then(() => window.L).catch((error) => {
    assets.forEach((asset) => asset.remove());
    fieldLeafletSdk = undefined;
    throw error;
  });
  return fieldLeafletSdk;
}

function fieldGoogleTrace(canvas, sdk, first) {
  const { Map, Polyline, Circle, LatLngBounds } = sdk;
  const map = new Map(canvas, { center: { lat: first[0], lng: first[1] }, zoom: 17,
    gestureHandling: "cooperative", streetViewControl: false, mapTypeControl: false, maxZoom: 19 });
  const line = new Polyline({ map, strokeColor: "#007e74", strokeWeight: 5, clickable: false });
  const pin = (fillColor, radius, zIndex) => new Circle({ map, radius, fillColor, fillOpacity: 1,
    strokeColor: "#ffffff", strokeWeight: 2, zIndex, clickable: false });
  const start = pin("#007e74", 10, 1);
  const end = pin("#e52c3b", 6, 2);
  return {
    update(points) {
      const path = points.map(([lat, lng]) => ({ lat, lng }));
      line.setPath(path);
      start.setCenter(path[0]);
      end.setCenter(path.at(-1));
    },
    fit(points) {
      const bounds = new LatLngBounds();
      points.forEach(([lat, lng]) => bounds.extend({ lat, lng }));
      map.fitBounds(bounds, 36);
    },
    dispose() { [line, start, end].forEach((layer) => layer.setMap(null)); },
  };
}

function fieldLeafletTrace(canvas, L, first) {
  const map = L.map(canvas, { scrollWheelZoom: false, maxZoom: 19, zoomControl: false });
  L.control.zoom({ zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(map);
  map.setView(first, 17);
  const streetTiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, referrerPolicy: "strict-origin-when-cross-origin",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  const outline = L.polyline([], { color: "#fff", weight: 8, interactive: false }).addTo(map);
  const line = L.polyline([], { color: "#007e74", weight: 5, interactive: false, smoothFactor: 0 }).addTo(map);
  const pin = (fillColor, radius) => L.circleMarker(first, {
    radius, fillColor, fillOpacity: 1, color: "#fff", weight: 2, interactive: false,
  }).addTo(map);
  const start = pin("#007e74", 10);
  const end = pin("#e52c3b", 6);
  let loadTimer, cancelLoad;
  return {
    update(points) {
      outline.setLatLngs(points);
      line.setLatLngs(points);
      start.setLatLng(points[0]);
      end.setLatLng(points.at(-1));
    },
    fit(points) { map.invalidateSize(); map.fitBounds(points, { padding: [32, 32], maxZoom: 18, animate: false }); },
    load() {
      return new Promise((resolve, reject) => {
        cancelLoad = reject;
        loadTimer = setTimeout(() => { cancelLoad = null; reject(); }, 8000);
        streetTiles.once("tileload", () => {
          clearTimeout(loadTimer);
          cancelLoad = null;
          resolve();
        });
        streetTiles.addTo(map);
      });
    },
    dispose() { clearTimeout(loadTimer); cancelLoad?.(); map.remove(); },
  };
}

function mountFieldRouteMap(element, initialPath) {
  const drawing = element.querySelector("[data-field-track-drawing]");
  const canvas = element.querySelector("[data-map-canvas]");
  const status = element.querySelector("[data-map-status]");
  const legend = element.querySelector("[data-map-legend]");
  const fit = element.closest(".panel-card").querySelector("[data-map-fit]");
  const listeners = new AbortController();
  const { signal } = listeners;
  let path, view;
  let requested = false;
  let useStreetTiles = false;

  function releaseView() {
    view?.dispose();
    view = null;
    canvas.replaceChildren();
  }

  function showMap() {
    drawing.hidden = true;
    fit.hidden = legend.hidden = false;
    status.textContent = "";
  }

  async function showStreetMap() {
    if (signal.aborted || useStreetTiles) return;
    useStreetTiles = true;
    releaseView();
    fit.hidden = legend.hidden = canvas.hidden = true;
    drawing.hidden = false;
    try {
      const sdk = await loadFieldLeafletSdk();
      if (signal.aborted) return;
      drawing.hidden = true;
      canvas.hidden = false;
      view = fieldLeafletTrace(canvas, sdk, path[0]);
      view.update(path);
      view.fit(path);
      await view.load();
      if (!signal.aborted) showMap();
    } catch (_) {
      if (signal.aborted) return;
      releaseView();
      canvas.hidden = true;
      drawing.hidden = false;
      status.textContent = "Mapa de calles no disponible. El trazado GPS está visible.";
    }
  }

  async function showRoute() {
    requested = true;
    status.textContent = "Cargando el mapa de calles…";
    try {
      const { googleMapsBrowserKey } = await api("/api/operations/map-config", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
      });
      if (!googleMapsBrowserKey) return showStreetMap();
      const sdk = await loadFieldMapsSdk(googleMapsBrowserKey);
      if (signal.aborted || useStreetTiles) return;
      window.addEventListener("field-maps-auth-failed", showStreetMap, { signal, once: true });
      canvas.hidden = false;
      view = fieldGoogleTrace(canvas, sdk, path[0]);
      view.update(path);
      view.fit(path);
      showMap();
    } catch (_) { showStreetMap(); }
  }

  function update(coordinates) {
    path = coordinates;
    if (!path.length) return;
    if (!requested) showRoute();
    else view?.update(path);
  }

  fit.addEventListener("click", () => view?.fit(path), { signal });
  update(initialPath);
  return {
    update,
    dispose() {
      listeners.abort();
      releaseView();
    },
  };
}
