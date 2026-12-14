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
        resolve({ Map: maps.Map, Polyline: maps.Polyline, Circle: maps.Circle, InfoWindow: maps.InfoWindow, LatLngBounds: core.LatLngBounds });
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

function fieldMapStopLabel(stop, index) {
  const label = document.createElement("span");
  label.textContent = `Parada ${index + 1} · ${stop.name}`;
  return label;
}

function fieldGoogleTrace(canvas, sdk, first, active = false) {
  const { Map, Polyline, Circle, InfoWindow, LatLngBounds } = sdk;
  const map = new Map(canvas, { center: { lat: first[0], lng: first[1] }, zoom: 17,
    gestureHandling: "cooperative", streetViewControl: false, mapTypeControl: false, maxZoom: 19 });
  const line = new Polyline({ map, strokeColor: "#007e74", strokeWeight: 5, clickable: false });
  const pin = (fillColor, radius, zIndex) => new Circle({ map, radius, fillColor, fillOpacity: 1,
    strokeColor: "#ffffff", strokeWeight: 2, zIndex, clickable: false });
  const start = pin("#007e74", 10, 1);
  const end = pin("#e52c3b", 6, 2);
  const current = pin("#2584ff", 10, 4);
  if (!active) current.setMap(null);
  const popup = new InfoWindow();
  let markers = [], stopKey = "";
  return {
    update(points, stops) {
      const path = points.map(([lat, lng]) => ({ lat, lng }));
      line.setPath(path);
      start.setCenter(path[0]);
      end.setCenter(path.at(-1));
      current.setCenter(path.at(-1));
      current.setMap(active ? map : null);
      end.setMap(active ? null : map);
      if (active) map.panTo(path.at(-1));
      const key = JSON.stringify(stops);
      if (key === stopKey) return;
      stopKey = key;
      popup.close();
      markers.forEach((marker) => marker.setMap(null));
      markers = stops.map((stop, index) => {
        const marker = new Circle({ map, center: stop, radius: 8, fillColor: "#f8b84e", fillOpacity: 1,
          strokeColor: "#725016", strokeWeight: 2, zIndex: 3 });
        marker.addListener("click", () => {
          popup.setPosition(stop);
          popup.setContent(fieldMapStopLabel(stop, index));
          popup.open({ map });
        });
        return marker;
      });
    },
    fit(points) {
      if (active) { map.setZoom(17); map.panTo({ lat: points.at(-1)[0], lng: points.at(-1)[1] }); return; }
      const bounds = new LatLngBounds();
      points.forEach(([lat, lng]) => bounds.extend({ lat, lng }));
      map.fitBounds(bounds, 36);
    },
    dispose() { popup.close(); [line, start, end, current, ...markers].forEach((layer) => layer.setMap(null)); },
  };
}

function fieldLeafletTrace(canvas, L, first, active = false) {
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
  const current = L.circleMarker(first, { radius: 10, color: "#fff", weight: 3, fillColor: "#2584ff", fillOpacity: 1,
    className: "field-current-location-marker", interactive: false }).addTo(map);
  if (!active) current.remove();
  const markers = L.layerGroup().addTo(map);
  let loadTimer, cancelLoad, stopKey = "";
  return {
    update(points, stops) {
      outline.setLatLngs(points);
      line.setLatLngs(points);
      start.setLatLng(points[0]);
      end.setLatLng(points.at(-1));
      if (active) {
        current.setLatLng(points.at(-1)).addTo(map);
        end.remove();
        map.panTo(points.at(-1), { animate: false });
      } else {
        current.remove();
        end.addTo(map);
      }
      const key = JSON.stringify(stops);
      if (key === stopKey) return;
      stopKey = key;
      markers.clearLayers();
      stops.forEach((stop, index) => {
        L.circleMarker([stop.lat, stop.lng], { radius: 7, color: "#725016", weight: 2,
          fillColor: "#f8b84e", fillOpacity: 1, className: "field-route-stop-marker" })
          .bindTooltip(fieldMapStopLabel(stop, index)).addTo(markers);
      });
    },
    fit(points) {
      map.invalidateSize();
      if (active) map.setView(points.at(-1), 17, { animate: false });
      else map.fitBounds(points, { padding: [32, 32], maxZoom: 18, animate: false });
    },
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
    <summary class="btn ghost small">Abrir recorrido en mapas</summary>
    <div class="field-map-menu">
      <button type="button" class="btn ghost small" data-map-fit hidden>Encuadrar en este mapa</button>
      <div class="field-map-links" data-map-google></div>
      ${apple ? '<div class="field-map-links" data-map-apple></div>' : ""}
      <div class="field-map-links" data-map-waze></div>
      <small>El trazo GPS exacto y todas las paradas quedan en este mapa. Google Maps puede limitar los puntos intermedios en celular; Waze abre el primer destino.</small>
    </div>
  </details>`;
}

function fieldMapDirections(segment, apple = false) {
  const first = segment[0], last = segment.at(-1);
  const waypoints = segment.slice(1, -1);
  if (apple) {
    const url = new URL(segment.length > 1 ? "https://maps.apple.com/directions" : "https://maps.apple.com/");
    url.search = new URLSearchParams(segment.length > 1 ? { source: first, destination: last } : { ll: last, q: "Ubicación registrada" });
    waypoints.forEach((point) => url.searchParams.append("waypoint", point));
    return url;
  }
  const url = new URL(segment.length > 1 ? "https://www.google.com/maps/dir/" : "https://www.google.com/maps/search/");
  url.search = new URLSearchParams(segment.length > 1 ? { api: "1", origin: first, destination: last } : { api: "1", query: last });
  if (waypoints.length) url.searchParams.set("waypoints", waypoints.join("|"));
  return url;
}

function fieldMapLinks(path, stops, exactEnd) {
  const link = (label, url, provider) => `<a data-map-link="${provider}" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  const first = path[0].join(",");
  const last = path.at(-1).join(",");
  const stopsGps = stops.map((point) => `${point.lat},${point.lng}`);
  const waypoints = [first, ...stopsGps, last].filter((point, index, all) => index === 0 || point !== all[index - 1]);
  const google = link("Google Maps", fieldMapDirections(waypoints), "google");
  const apple = link("Mapas de Apple", fieldMapDirections(waypoints, true), "apple");
  const target = stopsGps[0] || last;
  const wazeUrl = new URL("https://waze.com/ul");
  wazeUrl.search = new URLSearchParams({ ll: target, navigate: "yes" });
  const wazeLabel = stops.length ? "Waze · primera parada" : exactEnd ? "Waze · destino final" : "Waze · última posición";
  return { google, apple, waze: link(wazeLabel, wazeUrl, "waze") };
}

function mountFieldRouteMap(element, initialTrack) {
  const drawing = element.querySelector("[data-field-track-drawing]");
  const canvas = element.querySelector("[data-map-canvas]");
  const status = element.querySelector("[data-map-status]");
  const legend = element.querySelector("[data-map-legend]");
  const actions = element.closest(".panel-card").querySelector("[data-map-actions]");
  const fit = actions.querySelector("[data-map-fit]");
  const linkGroups = Object.fromEntries(["google", "apple", "waze"].map((key) => [key, actions.querySelector(`[data-map-${key}]`)]));
  const listeners = new AbortController();
  const { signal } = listeners;
  let path, stops, view, linksKey;
  const active = element.dataset.fieldActive === "true";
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
      view = fieldLeafletTrace(canvas, sdk, path[0], active);
      view.update(path, stops);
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
      view = fieldGoogleTrace(canvas, sdk, path[0], active);
      view.update(path, stops);
      view.fit(path);
      showMap();
    } catch (_) { showStreetMap(); }
  }

  function update(track) {
    ({ path, stops } = track);
    actions.hidden = !path.length || active;
    if (!path.length) return;
    legend.querySelector("[data-map-stop-legend]").hidden = !stops.length;
    const key = JSON.stringify([path[0], path.at(-1), stops]);
    if (!active && key !== linksKey) {
      const links = fieldMapLinks(path, stops, element.dataset.fieldExactEnd === "true");
      for (const [provider, group] of Object.entries(linkGroups)) {
        if (group) group.innerHTML = links[provider];
      }
      linksKey = key;
    }
    if (!requested) showRoute();
    else view?.update(path, stops);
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
  update(initialTrack);
  return {
    update,
    dispose() {
      listeners.abort();
      releaseView();
    },
  };
}
