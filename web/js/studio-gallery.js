const STUDIO_GALLERY_VIEWS = {
  dermaroller: [["dermaroller-reverso", "rear"], ["dermaroller-caja", "pack"], ["dermaroller-perfil", "side"]],
  "lapiz-para-barba": [["lapiz-contenido", "contents"], ["lapiz-caja", "pack", [540, 200, 520, 1648, "clockwise"]]],
  "patillera-amarilla": [["patillera-amarilla-lateral", "side"], ["patillera-accesorios", "contents"]],
  "patillera-azul": [["patillera-azul-lateral", "side"], ["patillera-azul-reverso", "rear"], ["patillera-accesorios", "contents"]],
  "patillera-plateada": [["patillera-plateada-lateral", "side"], ["patillera-plateada-reverso", "rear"], ["patillera-accesorios", "contents"]],
  "soplador-200w": [["soplador-accesorios", "contents"], ["soplador-estuche", "pack"], ["soplador-perfil", "rear"]],
  "tapete-con-iman-tijeras": [["tapete-tijeras-real", "original"], ["tapete-tijeras-detalle", "detail"]],
  "tapete-con-iman-barber": [["tapete-barber-real", "original"], ["tapete-barber-detalle", "detail"]],
  "tapete-sin-iman-barbershop": [["tapete-barbershop-real", "original"], ["tapete-barbershop-detalle", "detail"]],
  "porta-cuallero": [["porta-cuallero-cerrado", "detail"], ["porta-cuallero-inclinado", "side"]],
  "cuadro-redondo-barbershop": [["cuadro-barbershop-real", "original"], ["cuadro-barbershop-detalle", "detail"]],
  "cuadro-redondo-closed": [["cuadro-closed-real", "original"], ["cuadro-closed-detalle", "detail"]],
};

const STUDIO_PRODUCT_COVERS = {
  "cera-brillo": "detalles/cera-moldeadora-envase.webp",
  "cera-fibra": "revista/cera-y-fibra.webp",
  pasta: "revista/pasta-moldeadora.webp",
  pomada: "revista/pomada-moldeadora.webp",
  "pasta-minoxidil": "revista/pasta-minoxidil.webp",
  "gel-cubre-canas": "revista/gel-cubre-canas.webp",
  "cera-kids": "revista/cera-y-fibra-kids.webp",
  "shampoo-proteccion": "revista/shampoo-proteccion-capilar.webp",
  "shampoo-carbon": "revista/shampoo-carbon-activo.webp",
  "ducha-intima": "revista/ducha-intima-for-men.webp",
  "serum-barba": "revista/serum-barba-y-bigote.webp",
  tonico: "revista/tonico-organico.webp",
  "tonico-minoxidil": "revista/tonico-minoxidil-12-5.webp",
  "tonico-23": "revista/tonico-minoxidil-23.webp",
  splash: "revista/body-splash-for-men-estudio.webp",
  "shaving-gel": "revista/shaving-gel-for-men-estudio.webp",
};

const STUDIO_TRIANGULAR_PACKAGES = new Set(["cera-brillo", "cera-fibra", "pasta", "pomada", "gel-cubre-canas", "cera-kids"]);
const STUDIO_BOTTLE_PHOTOS = new Set(["shampoo-proteccion", "shampoo-carbon", "ducha-intima", "serum-barba", "tonico", "tonico-minoxidil", "tonico-23", "splash", "shaving-gel"]);
const STUDIO_BOXED_BOTTLES = new Set(["shampoo-proteccion", "shampoo-carbon", "serum-barba", "tonico", "tonico-minoxidil", "tonico-23"]);

function studioCutoutCover(id) {
  if (Object.hasOwn(STUDIO_PRODUCT_COVERS, id)) return `assets/estudio/${STUDIO_PRODUCT_COVERS[id]}`;
  if (Object.hasOwn(STUDIO_GALLERY_VIEWS, id) || Object.hasOwn(BUNDLE_CONTENTS, id)) return `assets/estudio/principales/${id}.webp`;
  return "";
}

function studioPhotograph(id, angle) {
  if (id === "cera-kids" && angle === "caja") angle = "caja-triangular";
  return `assets/estudio/fotografias/${id}-${angle}.webp`;
}

function studioCover(id) {
  if (STUDIO_TRIANGULAR_PACKAGES.has(id)) return studioPhotograph(id, "conjunto");
  if (id === "pasta-minoxidil") return studioPhotograph(id, "envase-cerrado");
  if (STUDIO_BOTTLE_PHOTOS.has(id) || id === "patillera-amarilla") return studioPhotograph(id, "frente");
  return studioCutoutCover(id);
}

function studioSlide(src, label, cutout = true, version = "") {
  return { src: src + version, small: src.replace(/\.webp$/, "-480.webp") + version, label: t("gallery." + label), cutout };
}

const STUDIO_SIDE_BY_SIDE_SHAMPOOS = new Set(["shampoo-carbon", "shampoo-proteccion"]);

function studioPhotographSlide(id, angle, label) {
  if (id === "cera-kids" && ["conjunto", "detalle-real", "envase-cerrado"].includes(angle)) {
    return studioSlide(studioPhotograph(id, angle), label, true, "?v=4");
  }
  const revised = angle === "conjunto" || angle === "detalle-real" || (STUDIO_SIDE_BY_SIDE_SHAMPOOS.has(id) && angle === "en-caja");
  return studioSlide(studioPhotograph(id, angle), label, true, revised ? "?v=3" : "?v=2");
}

function studioCatalogShot(id, angle, label) {
  return { ...studioPhotographSlide(id, angle, label), framed: true };
}

function studioBundlePhotos(id, cover) {
  const photos = [
    studioSlide(cover, "bundle"),
    studioSlide(`assets/estudio/detalles/${id}-original.webp`, "bundleAlternate", true, "?v=2"),
  ];
  for (const item of BUNDLE_CONTENTS[id]) {
    const [productId, , presentation] = item;
    const label = bundleComponentName(item);
    const crop = productId === "dermaroller" && BUNDLE_ROLLER_CROPS[id];
    if (crop) {
      photos.push({ ...photos[0], label, crop });
      continue;
    }
    const angle = presentation === "box" ? "caja" : "envase-cerrado";
    const photo = presentation === "box" || presentation === "jar" ?
      studioPhotographSlide(productId, angle, "detail") : studioPhotoChoices(productId)[0];
    if (photo) photos.push({ ...photo, label });
  }
  return photos;
}

function studioBundlePackaging(id) {
  const components = BUNDLE_CONTENTS[id];
  if (!components) return null;
  const parts = components.map((item) => {
    const [productId, , presentation] = item;
    const label = bundleComponentName(item);
    let photo;
    if (presentation === "skinRoller") {
      photo = { ...studioSlide(studioCover(id), "pack"), crop: BUNDLE_ROLLER_CROPS[id] };
    } else if (productId === "dermaroller") {
      photo = studioPhotographSlide(productId, "producto-y-caja", "pack");
    } else if (presentation === "box" || presentation === "jar") {
      photo = studioPhotographSlide(productId, presentation === "box" ? "conjunto" : "envase-cerrado", "detail");
    } else if (STUDIO_BOXED_BOTTLES.has(productId)) {
      photo = studioPhotographSlide(productId, "en-caja", "inBox");
    } else if (productId.startsWith("patillera-")) {
      photo = studioSlide(studioCutoutCover(productId), "pack");
    } else {
      photo = studioPhotoChoices(productId)[0];
    }
    return { ...photo, label };
  });
  return { label: t("gallery.bundlePackaging"), parts };
}

function studioPhotoChoices(id) {
  const cover = studioCover(id);
  if (!cover) return [];
  if (Object.hasOwn(BUNDLE_CONTENTS, id)) return studioBundlePhotos(id, cover);
  if (STUDIO_BOTTLE_PHOTOS.has(id)) {
    const photos = [studioCatalogShot(id, "frente", "front")];
    if (STUDIO_BOXED_BOTTLES.has(id)) photos.push(studioCatalogShot(id, "en-caja", STUDIO_SIDE_BY_SIDE_SHAMPOOS.has(id) ? "boxWithBottle" : "inBox"));
    photos.push(studioCatalogShot(id, "reverso", id === "serum-barba" ? "boxRear" : "rear"));
    return photos;
  }
  if (id === "pasta-minoxidil") {
    return [studioPhotographSlide(id, "envase-cerrado", "closed"), studioPhotographSlide(id, "tres-cuartos", "angle")];
  }
  if (STUDIO_TRIANGULAR_PACKAGES.has(id)) {
    return [studioCatalogShot(id, "conjunto", "openWithBox"),
      studioCatalogShot(id, "caja", "triangleBox"), studioCatalogShot(id, "envase-cerrado", "closed"),
      studioCatalogShot(id, "detalle-real", "contents")];
  }
  const photos = [id === "patillera-amarilla" ? studioCatalogShot(id, "frente", "front") : studioSlide(cover, "front")];
  if (id === "patillera-amarilla") photos.push({ ...studioSlide(studioCutoutCover(id), "pack"), framed: true });
  return photos.concat((STUDIO_GALLERY_VIEWS[id] || []).map(([file, label, crop]) => ({
    ...studioSlide(`assets/estudio/detalles/${file}.webp`, label, true, "?v=2"), crop,
  })));
}

function productPhotos(product) {
  const studio = studioPhotoChoices(product.id);
  const saved = Array.isArray(product.photos) ? product.photos : [];
  if (saved.length) {
    return saved.map((src, index) => {
      if (product.id === "cera-kids" && src === "assets/estudio/fotografias/cera-kids-caja.webp") {
        src = studioPhotograph(product.id, "caja");
      }
      const builtIn = studio.find((photo) => photo.src.split("?")[0] === src);
      if (builtIn) return builtIn;
      const small = src.startsWith("assets/product-uploads/") ? src.replace(/\.webp$/, "-480.webp") : src;
      return { src, small, cutout: false, label: t(index ? "gallery.detail" : "gallery.front") };
    }).concat(studio.filter((photo) => photo.crop && photo.src === studio[0].src && saved.includes(photo.src.split("?")[0])));
  }
  if (studio.length) return studio;
  if (product.image && !product.image.startsWith("data:")) {
    return [{ src: product.image, small: product.image, cutout: false, label: t("gallery.front") }];
  }
  return [];
}

function productCover(product) {
  return productPhotos(product)[0]?.small || "assets/estudio/detalles/cera-moldeadora-envase-480.webp";
}

const studioPhotoCache = new WeakMap();
function studioGalleryPhotos(gallery) {
  if (!studioPhotoCache.has(gallery)) studioPhotoCache.set(gallery, JSON.parse(gallery.dataset.photos));
  return studioPhotoCache.get(gallery);
}

function studioCropStyle(crop) {
  if (!crop) return "";
  // The crop coordinates refer to the 1600 × 2048 studio originals.
  const [x, y, width, height, rotation] = crop;
  const clockwise = rotation === "clockwise";
  const frameWidth = clockwise ? height : width;
  const frameHeight = clockwise ? width : height;
  const left = clockwise ? 50 + 100 * (y + height / 2 - 1024) / frameWidth : -100 * x / frameWidth;
  const top = clockwise ? 50 + 100 * (800 - x - width / 2) / frameHeight : -100 * y / frameHeight;
  return `--crop-ratio:${frameWidth}/${frameHeight};--crop-left:${left}%;--crop-top:${top}%;--crop-width:${160000 / frameWidth}%;--crop-height:${204800 / frameHeight}%`;
}

function studioPhotoFrame(image, crop) {
  const rotated = crop?.[4] === "clockwise" ? " photo-image-crop-horizontal" : "";
  return `<span class="photo-image-frame${crop ? " photo-image-crop" : ""}${rotated}"${crop ? ` style="${studioCropStyle(crop)}"` : ""}>${image}</span>`;
}

function studioComposition(photo, compact, thumbnail = false) {
  return photo.parts.map((part) => {
    const src = compact ? part.small : part.src;
    const image = `<img src="${esc(src)}" alt="${thumbnail ? "" : esc(part.label)}" decoding="async" ${thumbnail ? 'loading="lazy"' : ""} draggable="false">`;
    return `<span class="photo-composition-item">${studioPhotoFrame(image, part.crop)}</span>`;
  }).join("");
}

function updateStudioPhoto(image, photo, compact, alt) {
  const frame = image.parentElement;
  const composition = frame.nextElementSibling;
  frame.hidden = Boolean(photo.parts);
  composition.hidden = !photo.parts;
  image.alt = alt;
  if (photo.parts) {
    composition.dataset.parts = photo.parts.length;
    composition.innerHTML = studioComposition(photo, compact);
    return;
  }
  composition.replaceChildren();
  image.src = compact ? photo.small : photo.src;
  frame.classList.toggle("photo-image-crop", Boolean(photo.crop));
  frame.classList.toggle("photo-image-crop-horizontal", photo.crop?.[4] === "clockwise");
  frame.style.cssText = studioCropStyle(photo.crop);
}

function selectStudioPhoto(gallery, index, manual = false) {
  const playback = studioCatalogPlayback.get(gallery);
  if (manual) playback?.pause();
  playback?.reset();
  const photos = studioGalleryPhotos(gallery);
  const current = (index + photos.length) % photos.length;
  const photo = photos[current];
  gallery.dataset.photoIndex = current;
  const alt = gallery.dataset.photoName + " · " + photo.label;
  const image = gallery.querySelector("[data-photo-image]");
  const slide = image.closest(".catalog-photo");
  slide.classList.toggle("cutout", Boolean(photo.cutout));
  slide.classList.toggle("framed-photo", Boolean(photo.framed));
  updateStudioPhoto(image, photo, gallery.classList.contains("photo-carousel-card"), alt);
  gallery.querySelector("[data-photo-count]").textContent = `${current + 1} / ${photos.length}`;
  gallery.querySelectorAll("[data-photo-select]").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.photoSelect) === current));
  });
  const enlarged = gallery.querySelector("dialog[open] img");
  if (enlarged) updateStudioPhoto(enlarged, photo, false, alt);
}

const studioSwipes = new WeakMap();
const studioSwipedAt = new WeakMap();
const studioCatalogPlayback = new WeakMap();
const studioReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const studioHover = matchMedia("(hover: hover)");
const STUDIO_SLIDE_DURATION = 5000;
const studioPlaybackStates = new Map();
const studioVisiblePlayback = new Set();
let studioPlaybackTimer;

function scheduleStudioPlayback() {
  if (studioPlaybackTimer || document.hidden) return;
  let next = Infinity;
  for (const state of studioVisiblePlayback) {
    if (!state.paused) next = Math.min(next, state.next);
  }
  if (!Number.isFinite(next)) return;
  studioPlaybackTimer = setTimeout(() => {
    studioPlaybackTimer = undefined;
    if (document.hidden) return;
    const now = performance.now();
    for (const state of studioVisiblePlayback) {
      if (state.paused || state.busy() || (state.pauseOnHover && studioHover.matches && state.target.matches(":hover"))) {
        state.reset();
      } else if (now >= state.next) {
        state.advance();
        state.next = now + state.interval;
      }
    }
    scheduleStudioPlayback();
  }, Math.min(250, Math.max(1, next - performance.now())));
}

const studioPlaybackObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const state = studioPlaybackStates.get(entry.target);
    if (!state) continue;
    if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
      state.reset();
      studioVisiblePlayback.add(state);
    } else {
      studioVisiblePlayback.delete(state);
    }
  }
  scheduleStudioPlayback();
}, { threshold: 0.55 });

function startStudioPlayback(target, button, advance, busy = () => false, { pauseOnHover = true, interval = STUDIO_SLIDE_DURATION } = {}) {
  const state = {
    target, advance, busy, pauseOnHover, interval,
    paused: studioReducedMotion.matches,
    reset() { state.next = performance.now() + interval; },
  };
  const updateButton = () => {
    const label = t(state.paused ? "gallery.play" : "gallery.pause");
    button.textContent = state.paused ? "▶" : "Ⅱ";
    button.setAttribute("aria-label", label);
    button.title = label;
    target.querySelector("[data-photo-count]")?.setAttribute("aria-live", state.paused ? "polite" : "off");
  };
  const setPaused = (paused) => {
    state.paused = paused;
    state.reset();
    updateButton();
    scheduleStudioPlayback();
  };
  const toggle = () => setPaused(!state.paused);
  const updateMotion = (event) => {
    if (!event.matches) return;
    state.paused = true;
    updateButton();
  };
  updateButton();
  button.addEventListener("click", toggle);
  studioReducedMotion.addEventListener("change", updateMotion);
  studioPlaybackStates.set(target, state);
  studioPlaybackObserver.observe(target);
  return {
    reset: state.reset,
    pause() { if (!state.paused) setPaused(true); },
    dispose() {
      studioVisiblePlayback.delete(state);
      studioPlaybackStates.delete(target);
      studioPlaybackObserver.unobserve(target);
      button.removeEventListener("click", toggle);
      studioReducedMotion.removeEventListener("change", updateMotion);
    },
  };
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(studioPlaybackTimer);
  studioPlaybackTimer = undefined;
  studioVisiblePlayback.forEach((state) => state.reset());
  scheduleStudioPlayback();
});

function visitStudioGalleries(node, visit) {
  if (!(node instanceof Element)) return;
  if (node.matches("[data-photo-gallery]")) visit(node);
  node.querySelectorAll("[data-photo-gallery]").forEach(visit);
}

const studioGalleryMounts = new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.removedNodes) visitStudioGalleries(node, (gallery) => {
      if (gallery.isConnected) return;
      studioCatalogPlayback.get(gallery)?.dispose();
      studioCatalogPlayback.delete(gallery);
    });
    for (const node of record.addedNodes) visitStudioGalleries(node, (gallery) => {
      const button = gallery.querySelector("[data-studio-playback]");
      if (!gallery.isConnected || !button || studioCatalogPlayback.has(gallery)) return;
      const stage = gallery.querySelector("[data-photo-stage]");
      studioCatalogPlayback.set(gallery, startStudioPlayback(
        stage, button,
        () => selectStudioPhoto(gallery, Number(gallery.dataset.photoIndex) + 1),
        () => (gallery.matches(":focus-within") && !!gallery.querySelector(":focus-visible")) ||
          !!gallery.querySelector("dialog[open]") || studioSwipes.has(stage),
        { interval: gallery.classList.contains("photo-carousel-card") ? 3000 : STUDIO_SLIDE_DURATION },
      ));
    });
  }
});
studioGalleryMounts.observe(document.getElementById("app"), { childList: true, subtree: true });

document.addEventListener("pointerdown", (event) => {
  const stage = event.target.closest("[data-photo-stage]");
  if (!stage || !event.isPrimary || event.pointerType === "mouse" || event.target.closest("[data-photo-step], [data-studio-playback]")) return;
  studioSwipes.set(stage, { id: event.pointerId, x: event.clientX, y: event.clientY });
});

document.addEventListener("pointercancel", (event) => {
  const stage = event.target.closest("[data-photo-stage]");
  if (stage && studioSwipes.get(stage)?.id === event.pointerId) studioSwipes.delete(stage);
});

document.addEventListener("pointerup", (event) => {
  const stage = event.target.closest("[data-photo-stage]");
  const start = stage && studioSwipes.get(stage);
  if (!start || start.id !== event.pointerId) return;
  studioSwipes.delete(stage);
  const delta = event.clientX - start.x;
  if (Math.abs(delta) < 35 || Math.abs(delta) <= Math.abs(event.clientY - start.y) * 1.35) return;
  const gallery = stage.closest("[data-photo-gallery]");
  selectStudioPhoto(gallery, Number(gallery.dataset.photoIndex) + (delta < 0 ? 1 : -1), true);
  studioSwipedAt.set(stage, performance.now());
});

document.addEventListener("click", (event) => {
  const stage = event.target.closest("[data-photo-stage]");
  if (stage && performance.now() - (studioSwipedAt.get(stage) ?? -1000) < 330) {
    event.preventDefault();
    event.stopPropagation();
    studioSwipedAt.delete(stage);
    return;
  }
  const button = event.target.closest("[data-photo-step], [data-photo-select], [data-studio-zoom]");
  const gallery = button?.closest("[data-photo-gallery]");
  if (!gallery) return;
  const current = Number(gallery.dataset.photoIndex);
  if (button.hasAttribute("data-photo-step")) selectStudioPhoto(gallery, current + Number(button.dataset.photoStep), true);
  if (button.hasAttribute("data-photo-select")) selectStudioPhoto(gallery, Number(button.dataset.photoSelect), true);
  if (button.hasAttribute("data-studio-zoom")) {
    studioCatalogPlayback.get(gallery)?.reset();
    const dialog = gallery.querySelector("dialog");
    const photo = studioGalleryPhotos(gallery)[current];
    const target = dialog.querySelector("img");
    updateStudioPhoto(target, photo, false, gallery.querySelector("[data-photo-image]").alt);
    dialog.showModal();
  }
}, true);

document.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const gallery = event.target.closest("[data-photo-gallery]");
  if (!gallery) return;
  event.preventDefault();
  selectStudioPhoto(gallery, Number(gallery.dataset.photoIndex) + (event.key === "ArrowLeft" ? -1 : 1), true);
});
