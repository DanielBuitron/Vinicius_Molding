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

function fieldMapActions() {
  const apple = fieldAppApple || /Macintosh/i.test(navigator.userAgent);
  return `<details class="field-map-actions" data-map-actions hidden>
    <summary class="btn ghost small">Ver recorrido completo</summary>
    <div class="field-map-menu">
      <button type="button" class="btn ghost small" data-map-fit hidden>Encuadrar en este mapa</button>
      <a data-map-link="google" target="_blank" rel="noopener noreferrer">Google Maps</a>
      <a data-map-link="waze" target="_blank" rel="noopener noreferrer">Waze · última posición</a>
      ${apple ? '<a data-map-link="apple" target="_blank" rel="noopener noreferrer">Mapas de Apple</a>' : ""}
      <small>El trazado GPS está en Vinicius. Google Maps${apple ? " y Mapas de Apple usan" : " usa"} puntos de referencia para calcular una ruta.</small>
    </div>
  </details>`;
}

function fieldMapLinks(path, includeApple) {
  const first = path[0].join(",");
  const last = path.at(-1).join(",");
  const intermediate = path.slice(1, -1).map((point) => point.join(","));
  const distinct = [...new Set(intermediate)].filter((point) => point !== first && point !== last);
  const waypoints = distinct.length <= 3 ? distinct : [1, 2, 3].map((i) => distinct[Math.floor(i * distinct.length / 4)]);
  const hasRoute = first !== last || waypoints.length > 0;
  const google = new URL(hasRoute ? "https://www.google.com/maps/dir/" : "https://www.google.com/maps/search/");
  google.searchParams.set("api", "1");
  if (hasRoute) {
    google.searchParams.set("origin", first);
    google.searchParams.set("destination", last);
    if (waypoints.length) google.searchParams.set("waypoints", waypoints.join("|"));
  } else {
    google.searchParams.set("query", last);
  }
  const waze = new URL("https://waze.com/ul");
  waze.search = new URLSearchParams({ ll: last, navigate: "yes" });
  const urls = { google, waze };
  if (includeApple) {
    const apple = new URL(hasRoute ? "https://maps.apple.com/directions" : "https://maps.apple.com/");
    if (hasRoute) {
      apple.search = new URLSearchParams({ source: first, destination: last });
      waypoints.forEach((point) => apple.searchParams.append("waypoint", point));
    } else {
      apple.search = new URLSearchParams({ ll: last, q: "Ubicación registrada" });
    }
    urls.apple = apple;
  }
  return urls;
}

function mountFieldRouteMap(element, initialPath) {
  const drawing = element.querySelector("[data-field-track-drawing]");
  const canvas = element.querySelector("[data-map-canvas]");
  const status = element.querySelector("[data-map-status]");
  const legend = element.querySelector("[data-map-legend]");
  const actions = element.closest(".panel-card").querySelector("[data-map-actions]");
  const fit = actions.querySelector("[data-map-fit]");
  const links = [...actions.querySelectorAll("[data-map-link]")];
  const includeApple = links.some((link) => link.dataset.mapLink === "apple");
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
    actions.hidden = !path.length;
    if (!path.length) return;
    const urls = fieldMapLinks(path, includeApple);
    links.forEach((link) => { link.href = urls[link.dataset.mapLink].href; });
    if (!requested) showRoute();
    else view?.update(path);
  }

  actions.addEventListener("toggle", () => {
    if (actions.open && !fit.hidden) view?.fit(path);
  }, { signal });
  fit.addEventListener("click", () => {
    view?.fit(path);
    actions.open = false;
    actions.querySelector("summary").focus({ preventScroll: true });
  }, { signal });
  actions.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !actions.open) return;
    actions.open = false;
    actions.querySelector("summary").focus({ preventScroll: true });
  }, { signal });
  update(initialPath);
  return {
    update,
    dispose() {
      listeners.abort();
      releaseView();
    },
  };
}
