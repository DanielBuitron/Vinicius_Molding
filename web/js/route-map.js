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

function fieldGoogleMapMarkup(active) {
  const title = active ? "Ubicación en tiempo real" : "Última ubicación";
  return `<section class="field-map panel-subform" data-field-google-map hidden>
    <h3>${title}</h3>
    <iframe class="field-map-viewport field-map-position" data-map-embed title="${title} en Google Maps" loading="lazy" referrerpolicy="no-referrer" allowfullscreen></iframe>
  </section>`;
}

function mountFieldGoogleMap(element, initialPath) {
  const drawing = element.querySelector("[data-field-track-drawing]");
  const canvas = element.querySelector("[data-map-canvas]");
  const location = element.querySelector("[data-field-google-map]");
  const iframe = element.querySelector("[data-map-embed]");
  const listeners = new AbortController();
  const { signal } = listeners;
  let path, map, line, startPin, endPin;
  let requested = false;
  let fallback = false;

  function releaseMap() {
    if (!map) return;
    line?.setMap(null);
    startPin?.setMap(null);
    endPin?.setMap(null);
    map = line = startPin = endPin = null;
    canvas.replaceChildren();
  }

  function showLastPosition(last) {
    const url = new URL("https://www.google.com/maps");
    url.search = new URLSearchParams({ q: `${last.lat},${last.lng}`, z: "16", output: "embed" });
    if (iframe.src !== url.href) iframe.src = url.href;
  }

  function showFallback() {
    if (signal.aborted) return;
    fallback = true;
    releaseMap();
    canvas.hidden = true;
    drawing.hidden = false;
  }

  function draw() {
    if (!map || !path.length) return;
    line.setPath(path);
    startPin.setCenter(path[0]);
    endPin.setCenter(path.at(-1));
  }

  async function showRoute() {
    requested = true;
    try {
      const { googleMapsBrowserKey } = await api("/api/operations/map-config", { signal: AbortSignal.timeout(4500) });
      if (signal.aborted) return;
      if (!googleMapsBrowserKey) return showFallback();
      const { Map, Polyline, Circle, LatLngBounds } = await loadFieldMapsSdk(googleMapsBrowserKey);
      if (signal.aborted || fallback) return;
      canvas.hidden = false;
      const first = path[0];
      map = new Map(canvas, { center: first, zoom: 16, gestureHandling: "cooperative", streetViewControl: false, mapTypeControl: false });
      line = new Polyline({ map, strokeColor: "#00c8c2", strokeWeight: 5, clickable: false });
      const pin = (fillColor) => new Circle({ map, radius: 11, fillColor, fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 2, clickable: false });
      startPin = pin("#00c8c2");
      endPin = pin("#e52c3b");
      draw();
      if (path.some((point) => point.lat !== first.lat || point.lng !== first.lng)) {
        const bounds = new LatLngBounds();
        path.forEach((point) => bounds.extend(point));
        map.fitBounds(bounds, 32);
      }
      drawing.hidden = true;
    } catch (_) { showFallback(); }
  }

  function update(coordinates) {
    path = coordinates.map(([lat, lng]) => ({ lat, lng }));
    const last = path.at(-1);
    location.hidden = !last;
    if (!last) return;
    showLastPosition(last);
    if (!requested) showRoute();
    else draw();
  }

  window.addEventListener("field-maps-auth-failed", showFallback, { signal });
  update(initialPath);
  return {
    update,
    dispose() {
      listeners.abort();
      releaseMap();
    },
  };
}
