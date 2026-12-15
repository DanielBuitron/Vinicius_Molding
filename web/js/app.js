let renderSeq = 0;
let bootCatalog, bootConfig, bootSession, bootComments;
let panelAfterLogin;
const storeAssets = new Map();
const storeScriptUrl = document.currentScript.src;
const fieldPanelHome = () => VM.user?.role === "admin" && !fieldAppLaunch && !fieldAppInstalled() ? "#/panel/resumen" : "#/panel/rutas";

function loadStoreAsset(file) {
  if (!storeAssets.has(file)) {
    const loaded = new Promise((resolve, reject) => {
      const style = file.startsWith("css/");
      const element = document.createElement(style ? "link" : "script");
      const url = new URL("../" + file, storeScriptUrl).href;
      element.onload = resolve;
      element.onerror = () => {
        storeAssets.delete(file);
        element.remove();
        reject(new Error("No se pudo cargar un recurso de la tienda."));
      };
      if (style) { element.rel = "stylesheet"; element.href = url; }
      else { element.async = false; element.src = url; }
      document.head.append(element);
    });
    storeAssets.set(file, loaded);
  }
  return storeAssets.get(file);
}

function loadPanelAssets() {
  const files = [
    "css/panel.css?v=23", "js/route-map.js?v=7", "js/campaigns.js?v=5",
    "js/receivables.js?v=10", "js/operations.js?v=26", "js/admin.js?v=293",
  ];
  return Promise.all(files.map(loadStoreAsset));
}
let advisorDone = false;
let checkoutOrder = null;
let webCheckoutQuote;
let disposeProductPackage;

function loadStoreVolume() {
  return typeof loadVolumeEngine === "function" ? Promise.resolve() : loadStoreAsset("js/volume.js?v=344");
}

function parseRoute() {
  const search = new URLSearchParams(location.search);
  if (search.get("pedido") === "1") {
    const ref = search.get("ref") || "";
    const token = search.get("token") || "";
    history.replaceState(null, "", `#/pedido?ref=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`);
  }
  const raw = (location.hash || "#/inicio").replace(/^#/, "");
  const [path, query] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  return { parts: parts.length ? parts : ["inicio"], qs: new URLSearchParams(query || "") };
}

function titles() {
  const page = VM.parts[0];
  if (page === "inicio") {
    document.title = t("title.home");
    return;
  }
  if (page === "producto") {
    const product = catalogProductById(VM.parts[1]);
    const name = product ? (productField(product, "name") || product.name) : t("title.product");
    document.title = name + " · Vinicius Molding";
    return;
  }
  const names = {
    catalogo: t("title.catalog"),
    linea: t("title.catalog"),
    carrito: t("title.cart"),
    pago: t("title.pay"),
    pedido: t("title.order"),
    login: t("title.login"),
    panel: t("title.panel"),
    tienda: t("title.catalog"),
  };
  document.title = (names[page] || "Vinicius") + " · Vinicius Molding";
}

async function trackView() {
  const page = VM.parts[0];
  if (page === "panel" || page === "login") return;
  const path = "/" + VM.parts.join("/");
  const productId = page === "producto" ? VM.parts[1] : "";
  try {
    await api("/api/track", { method: "POST", body: { path, productId, sessionId: sessionId() } });
  } catch (err) {
    /* La tienda sigue aunque el conteo falle. */
  }
}

let paintedRoute = "";
let showcaseTimer = 0;

function scrollToStart() {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, 0);
  root.style.scrollBehavior = previous;
}

function stepShowcase(root, dir, index) {
  const slides = [...root.querySelectorAll(".showcase-slide")];
  if (slides.length < 2) return;
  const current = Math.max(0, slides.findIndex((slide) => slide.classList.contains("on")));
  const next = index == null ? (current + dir + slides.length) % slides.length : Number(index) % slides.length;
  slides.forEach((slide, i) => slide.classList.toggle("on", i === next));
  root.querySelectorAll(".showcase-dots button").forEach((dot, i) => dot.classList.toggle("on", i === next));
}

function bindShowcases() {
  clearInterval(showcaseTimer);
  const roots = [...document.querySelectorAll("[data-showcase]")];
  if (!roots.length) return;
  showcaseTimer = setInterval(() => {
    roots.forEach((root) => {
      if (root.dataset.pause === "1") return;
      stepShowcase(root, 1);
    });
  }, 4600);
  roots.forEach((root) => {
    root.addEventListener("pointerenter", () => { root.dataset.pause = "1"; });
    root.addEventListener("pointerleave", () => { delete root.dataset.pause; });
  });
}

function stopWhatsappPoll() {
  if (VM.waPollTimer) {
    clearInterval(VM.waPollTimer);
    VM.waPollTimer = 0;
  }
  if (VM.waQrRetry) {
    clearTimeout(VM.waQrRetry);
    VM.waQrRetry = 0;
  }
}

function whatsappRoute() {
  const page = (VM.parts && VM.parts[0]) || "";
  if (page === "vincular" && !fieldAppMobile()) return "public";
  if (page === "panel" && (VM.parts[1] || "") === "whatsapp") return "admin";
  return "";
}

function waChatsFingerprint(data) {
  const chats = (data && data.chats) || [];
  return chats.map((chat) => {
    const msgs = chat.messages || [];
    const last = msgs[msgs.length - 1] || {};
    return [chat.id, chat.name, chat.updatedAt || "", msgs.length, last.id || "", last.text || "", last.delivery || ""].join(":");
  }).join("|");
}

function waAdminPath(poll = false) {
  const query = new URLSearchParams();
  if (VM.waJid) query.set("conversation", VM.waJid);
  if (poll && VM.waData?.workspaceRevision) query.set("since", VM.waData.workspaceRevision);
  if (poll && VM.waData?.historyRevision) query.set("historySince", VM.waData.historyRevision);
  return "/api/admin/whatsapp" + (query.size ? "?" + query : "");
}

function waSetData(data) {
  if (VM.waData?.account && VM.waData.account !== data.account) {
    VM.waChatId = "";
    VM.waJid = "";
    VM.waSearch = "";
  }
  VM.waData = data;
}

function waSyncBotSwitches(data) {
  const general = document.querySelector('[data-act="wa-auto-global"]');
  if (general && !general.disabled) general.checked = data.autoReply !== false;
  const control = document.querySelector('[data-act="wa-chat-auto"]');
  if (!control || control.disabled) return;
  const chat = data.chats?.find(row => row.id === control.dataset.id);
  if (chat) control.checked = chat.autoReply !== false;
  const status = document.querySelector("[data-wa-conversation-status]");
  if (status) status.textContent = waConversationStatus(data, chat || { autoReply: control.checked });
}

document.addEventListener("load", event => {
  if (event.target instanceof HTMLImageElement && event.target.hasAttribute("data-wa-avatar")) {
    event.target.classList.add("has-photo");
  }
}, true);

document.addEventListener("change", event => {
  if (!event.target.matches?.('.wa-composer input[name="attachments"]')) return;
  const count = event.target.files.length;
  event.target.form.querySelector("[data-wa-attachment-label]").textContent = count ? fieldCount(count, "archivo", "archivos") : "Adjuntar";
});

function stopNotificationsPoll() {
  if (VM.notifPollTimer) {
    clearInterval(VM.notifPollTimer);
    VM.notifPollTimer = null;
  }
}

function ensureNotifToastHost() {
  let host = document.getElementById("notif-toasts");
  if (!host) {
    host = document.createElement("div");
    host.id = "notif-toasts";
    host.className = "notif-toasts";
    document.body.appendChild(host);
  }
  return host;
}

function pushNotifToast(note) {
  if (!note || note.read) return;
  const host = ensureNotifToastHost();
  const seen = VM.notifSeen || (VM.notifSeen = {});
  if (seen[note.id]) return;
  seen[note.id] = true;
  const el = document.createElement("button");
  el.type = "button";
  el.className = `notif-toast type-${esc(note.type || "info")}`;
  el.innerHTML = `<strong>${esc(note.title || "Aviso")}</strong><span>${esc(note.body || "")}</span>`;
  el.addEventListener("click", async () => {
    try { await api("/api/admin/notifications", { method: "POST", body: { id: note.id } }); } catch (_) {}
    const href = note.href || "#/panel/notificaciones";
    if (location.hash === href) render();
    else location.hash = href;
    el.remove();
  });
  host.prepend(el);
  setTimeout(() => el.classList.add("show"), 20);
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 380);
  }, 7000);
}

async function pollNotificationsOnce() {
  if (!VM.user || !VM.token) return;
  const user = VM.user;
  try {
    const data = await api("/api/admin/notifications");
    if (VM.user?.id !== user.id || VM.parts[0] !== "panel") return;
    const changed = JSON.stringify(data.notifications) !== JSON.stringify(VM.notifData?.notifications);
    VM.notifData = data;
    VM.notifUnread = Number(data.unread || 0);
    const notes = data.notifications || [];
    notes.filter((n) => !n.read).slice(0, 5).reverse().forEach(pushNotifToast);
    for (const link of document.querySelectorAll("[data-notice-count]")) {
      const count = panelNoticeCount(link.dataset.noticeCount);
      let badge = link.querySelector(".side-badge");
      if (!count) badge?.remove();
      else {
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "side-badge";
          link.appendChild(badge);
        }
        badge.textContent = String(count);
      }
    }
    if (changed && VM.parts[1] === "notificaciones") render();
  } catch (err) { /* panel offline */ }
}

function startNotificationsPoll() {
  stopNotificationsPoll();
  if (!VM.user || !VM.token) return;
  fieldKeepPushRegistration().catch(() => {});
  pollNotificationsOnce();
  VM.notifPollTimer = setInterval(pollNotificationsOnce, fieldIsAdmin() ? 4000 : 15000);
}

function startWhatsappPoll() {
  stopWhatsappPoll();
  if (!whatsappRoute()) return;
  VM.waPollTimer = setInterval(async () => {
    const mode = whatsappRoute();
    if (!mode) {
      stopWhatsappPoll();
      return;
    }
    try {
      if (mode === "public") {
        const data = await api("/api/whatsapp/session");
        const prev = VM.waPublic || {};
        VM.waPublic = data;
        if (data.sessionReady || (data.qrAt && data.qrAt !== prev.qrAt) || data.sessionStatus !== prev.sessionStatus || (data.bridgeError || "") !== (prev.bridgeError || "")) {
          render();
        }
        return;
      }
      if (document.querySelector(".wa-toggle input:disabled")) return;
      const data = await api(waAdminPath(true));
      if (whatsappRoute() !== "admin" || document.querySelector(".wa-toggle input:disabled")) return;
      const prev = VM.waData || {};
      if (data.workspaceUnchanged && data.account === prev.account) {
        for (const key of ["contacts", "chats"]) data[key] = prev[key];
      }
      const wasLinked = Boolean(prev.sessionReady || VM.waLinked);
      waSetData(data);
      waSyncBotSwitches(data);
      if (data.phone) VM.config.whatsapp = data.phone;
      if (data.sessionReady) {
        VM.waLinked = true;
        VM.waShowQr = false;
        localStorage.setItem("vm_wa_linked", "1");
      } else if (!data.sessionReady && wasLinked) {
        VM.waLinked = false;
        VM.waShowQr = true;
        localStorage.removeItem("vm_wa_linked");
      }
      const qrChanged = data.qrAt && data.qrAt !== prev.qrAt;
      const statusChanged = data.sessionStatus !== prev.sessionStatus
        || Boolean(data.hasQr) !== Boolean(prev.hasQr)
        || Boolean(data.sessionReady) !== Boolean(prev.sessionReady)
        || (data.bridgeError || "") !== (prev.bridgeError || "");
      const chatsChanged = waChatsFingerprint(data) !== waChatsFingerprint(prev);
      const workspaceChanged = data.workspaceRevision !== prev.workspaceRevision;
      const form = document.querySelector("[data-wa-compose]");
      const tab = VM.parts[2];
      if (document.querySelector("[data-wa-status-dialog][open]")) return;
      if (form && tab === "envios") {
        const picker = form.querySelector(".wa-recipient-picker");
        if (picker && data.account === prev.account && data.workspaceRevision !== prev.workspaceRevision &&
            !picker.querySelector("input:checked") && !picker.querySelector("[data-wa-find-recipient]").value &&
            JSON.stringify(data.contacts) !== JSON.stringify(prev.contacts)) {
          picker.outerHTML = waRecipientPicker(data.contacts || []);
        }
        return;
      }
      if (form?.dataset.pending || form?.elements.text?.value || form?.elements.attachments?.files.length ||
          document.activeElement?.matches("[data-wa-chat-search]")) return;
      if (!wasLinked && data.sessionReady) {
        render();
        return;
      }
      if (qrChanged || statusChanged || chatsChanged || workspaceChanged) render();
    } catch (err) { /* el bridge aún arranca */ }
  }, 2000);
}

function mountWhatsappQr() {
  const box = document.getElementById("wa-qr");
  if (!box) {
    if (whatsappRoute()) startWhatsappPoll();
    else stopWhatsappPoll();
    return;
  }
  const link = box.dataset.waQr || "";
  const imgUrl = box.dataset.waQrImg || "";
  const sessionQr = box.dataset.waSession === "1";
  const renderLink = async () => {
    if (!link) return;
    try {
      await loadStoreAsset("js/qrcode.min.js?v=274");
      if (box.isConnected && window.QRCode) {
        box.replaceChildren();
        new QRCode(box, { text: link, width: 264, height: 264, correctLevel: QRCode.CorrectLevel.M });
      }
    } catch (_) { /* La sesión sigue disponible desde el enlace. */ }
  };
  if (VM.waQrRetry) {
    clearTimeout(VM.waQrRetry);
    VM.waQrRetry = 0;
  }
  box.innerHTML = "";
  if (imgUrl) {
    const img = document.createElement("img");
    const resolved = typeof apiUrl === "function" ? apiUrl(imgUrl) : imgUrl;
    img.src = resolved + (resolved.includes("?") ? "&" : "?") + "r=" + Date.now();
    img.alt = "QR de WhatsApp";
    img.width = 264;
    img.height = 264;
    img.onerror = () => {
      if (!box.isConnected) return;
      if (sessionQr) {
        box.innerHTML = "<p class=\"wa-qr-wait\">Generando código de vinculación…</p>";
        VM.waQrRetry = setTimeout(() => {
          VM.waQrRetry = 0;
          if (box.isConnected) mountWhatsappQr();
        }, 2500);
        return;
      }
      renderLink();
    };
    box.appendChild(img);
    startWhatsappPoll();
    return;
  }
  renderLink();
  startWhatsappPoll();
}

function paint(html, bodyClass) {
  const page = (VM.parts && VM.parts[0]) || "inicio";
  const oldThread = document.getElementById("wa-thread");
  const chatsScrollTop = document.querySelector(".wa-chat-list")?.scrollTop;
  const waScroll = oldThread && {
    chat: oldThread.dataset.chat, top: oldThread.scrollTop,
    followsNewest: oldThread.scrollHeight - oldThread.clientHeight - oldThread.scrollTop < 72,
  };
  if (typeof unmountCampaign === "function") unmountCampaign(page !== "inicio");
  if (typeof destroyDesk === "function") destroyDesk();
  disposeProductPackage?.();
  disposeProductPackage = undefined;
  const extras = [];
  const keepGl = document.body.classList.contains("gl");
  if (bodyClass === "site" && (page === "inicio" || !page)) extras.push("home");
  if (bodyClass === "site" && page === "producto") extras.push("product-page");
  if (bodyClass === "site" && page === "tienda") extras.push("shop-page");
  document.body.className = [bodyClass, ...extras].join(" ");
  if (keepGl) document.body.classList.add("gl");
  document.getElementById("app").innerHTML = html;
  const route = location.hash || "#/inicio";
  if (route !== paintedRoute) {
    paintedRoute = route;
    scrollToStart();
  }
  const header = document.querySelector(".site-header");
  if (header) header.classList.toggle("scrolled", window.scrollY > 8);
  if (page !== "tienda") {
    if (page === "producto") bindProductPackage();
    bindShowcases();
  }
  mountWhatsappQr();
  const thread = document.getElementById("wa-thread");
  if (thread) thread.scrollTop = waScroll?.chat === thread.dataset.chat && !waScroll.followsNewest ? waScroll.top : thread.scrollHeight;
  const chats = document.querySelector(".wa-chat-list");
  if (chats && chatsScrollTop) chats.scrollTop = chatsScrollTop;
  const desk = document.querySelector("[data-desk3d]");
  if (desk) loadStoreAsset("js/desk.js?v=274").then(() => { if (desk.isConnected) mountDesk(); }).catch(() => {});
  if (page === "inicio" && typeof mountCampaign === "function") mountCampaign();
}

function refreshShop() {
  const app = document.getElementById("app");
  if (!app || ((VM.parts && VM.parts[0]) !== "tienda")) {
    render();
    return;
  }
  const y = window.scrollY;
  document.body.classList.add("shop-page");
  app.innerHTML = viewShop();
  window.scrollTo(0, y);
}

function bindProductPackage() {
  const details = document.querySelector("[data-product-package]");
  if (!details) return;
  const content = details.querySelector("[data-package-content]");
  let controller;
  let viewer;
  const cleanup = () => {
    controller?.abort();
    viewer?.dispose();
    viewer = undefined;
    content.replaceChildren();
  };
  disposeProductPackage = cleanup;
  details.addEventListener("toggle", async () => {
    cleanup();
    if (!details.open || !details.isConnected) return;
    controller = new AbortController();
    const { signal } = controller;
    content.append(details.querySelector("template").content.cloneNode(true));
    const status = content.querySelector("[role=status]");
    try {
      await loadStoreVolume();
      if (signal.aborted) return;
      const mounted = await mountProductVolume(content.querySelector("[data-orbit]"), signal);
      if (signal.aborted) {
        mounted?.dispose();
        return;
      }
      viewer = mounted;
      status.remove();
    } catch (error) {
      if (!signal.aborted) status.textContent = t("package.unavailable");
    }
  });
}

async function render() {
  const seq = ++renderSeq;
  const route = parseRoute();
  const page = route.parts[0];
  // La aplicación de trabajo abre únicamente el login y las pantallas autenticadas.
  // Evita que enlaces de tienda o del sitio público saquen la app de su flujo privado.
  if (fieldAppLaunch && page !== "login" && page !== "panel") {
    location.hash = "#/login";
    return;
  }
  if (typeof leaveFieldRoute === "function") leaveFieldRoute(route.parts);
  const homeAssets = page === "inicio"
    ? Promise.allSettled([loadStoreAsset("css/home.css?v=10"), loadStoreAsset("js/home.js?v=12")]) : null;
  const required = {
    catalogo: bootCatalog,
    linea: bootCatalog,
    producto: bootCatalog,
    carrito: bootCatalog,
    pago: Promise.all([bootCatalog, bootConfig]),
    cotizacion: Promise.all([bootCatalog, bootConfig]),
    login: Promise.all([bootSession, bootCatalog]),
    panel: bootSession,
    vincular: bootSession,
  }[page] || bootCatalog;
  if (required) await required;
  if (page === "testimonios") await loadStoreComments();
  if (seq !== renderSeq) return;
  VM.parts = route.parts;
  VM.qs = route.qs;
  const catalogToken = route.qs.get("wa");
  if (page === "catalogo" && /^[\w-]{12}$/.test(catalogToken || "")) {
    VM.waCatalogToken = catalogToken;
  }
  titles();
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("seo.description"));
  if (page !== "panel") stopNotificationsPoll();
  try {
    if (homeAssets && (await homeAssets).some(result => result.status === "rejected")) throw new Error("Inicio no disponible.");
    if (page === "login" && !VM.user) await loadStoreAsset("css/login.css?v=1");
  } catch (_) {
    if (seq === renderSeq) paint(shellPublic('<section class="page"><p role="alert">No se pudo cargar la sección. Recarga para volver a intentar.</p></section>'), "site");
    return;
  }
  if (seq !== renderSeq) return;
  if ((page === "panel" && VM.user) || page === "vincular") {
    try {
      await loadPanelAssets();
    } catch (err) {
      if (seq === renderSeq) paint('<section class="page"><p role="alert">No se pudo cargar el panel. Recarga la página para volver a intentar.</p></section>', "site");
      return;
    }
    if (seq !== renderSeq) return;
  }

  if (page === "login") {
    if (VM.user) {
      location.hash = panelAfterLogin || fieldPanelHome();
      panelAfterLogin = undefined;
      return;
    }
    paint(viewLogin(), "site");
    return;
  }

  if (page === "vincular") {
    if (fieldAppMobile()) {
      location.hash = VM.user ? "#/panel/rutas" : "#/login";
      return;
    }
    try {
      VM.waPublic = await api("/api/whatsapp/session");
    } catch (err) {
      VM.waPublic = {
        sessionReady: false,
        sessionStatus: "offline",
        hasQr: false,
        qrUrl: "",
        bridgeError: err.status === 401 ? "Inicia sesión para ver el código" : (err.message || "Sin conexión al bridge"),
      };
    }
    paint(viewVincularWhatsapp(VM.waPublic), "admin-body");
    return;
  }

  if (page === "tienda") {
    const token = VM.parts[1] || "";
    if (!token) {
      paint(shellPublic(`<section class="page"><h2 class="block-title">${websiteHtml("shop.missing")}</h2><p>${websiteHtml("shop.missingHint")}</p></section>`), "site");
      return;
    }
    VM.shopToken = token;
    paint(`<div class="boot"><img src="assets/isotipo-red.png" alt=""><p>${websiteHtml("shop.loading")}</p></div>`, "site");
    try {
      const data = await api("/api/whatsapp/shop/" + encodeURIComponent(token));
      if (seq !== renderSeq) return;
      VM.shopData = data;
      VM.shopCart = Array.isArray(data.cart) ? data.cart.slice() : [];
      VM.shopDone = data.status === "confirmed";
      VM.shopFocus = "";
      if (data.quoteRef) VM.shopData.quoteRef = data.quoteRef;
      paint(viewShop(), "site");
    } catch (err) {
      if (seq !== renderSeq) return;
      paint(shellPublic(`<section class="page"><h2 class="block-title">${websiteHtml("shop.error")}</h2><p>${esc(err.message || t("shop.errorHint"))}</p></section>`), "site");
    }
    return;
  }

  if (page === "panel") {
    if (!VM.user) {
      panelAfterLogin = location.hash;
      location.hash = "#/login";
      return;
    }
    if (!VM.parts[1]) {
      location.hash = fieldPanelHome();
      return;
    }
    stopNotificationsPoll();
    paint(adminShell("Cargando panel", `<p class="panel-card" role="status">Cargando la sección…</p>`), "admin-body");
    try {
      const html = await adminView();
      if (seq !== renderSeq) return;
      paint(html, "admin-body");
      if (VM.parts[1] === "personalizacion" && VM.websiteEditorData) {
        mountWebsiteEditor(document.querySelector("[data-website-editor]"), ...VM.websiteEditorData);
      }
      mountFieldTrack();
      const paymentOrder = VM.parts[1] === "clientes" && VM.qs.get("cobro");
      if (paymentOrder) {
        document.querySelector(`[data-field-order="${CSS.escape(paymentOrder)}"]`)?.scrollIntoView({ block: "start" });
      }
      const campaign = document.querySelector('[data-form="field-campaign"]');
      if (campaign) syncCampaignFields(campaign);
      startNotificationsPoll();
    } catch (err) {
      if (seq !== renderSeq) return;
      leaveFieldRoute([]);
      if (err.status === 401) {
        panelAfterLogin = location.hash;
        VM.user = null;
        VM.token = "";
        fieldPushUser = undefined;
        localStorage.removeItem("vm_token");
        localStorage.removeItem("vm_user");
        location.hash = "#/login";
        return;
      }
      paint(adminShell("No se pudo abrir la sección", `<p class="panel-card">${esc(err.message)} <a href="${fieldPanelHome()}">Volver al panel</a></p>`), "admin-body");
    }
    return;
  }

  if (page === "pedido") {
    paint(shellPublic(viewOrder(null, true)), "site");
    const ref = VM.qs.get("ref") || "";
    const token = VM.qs.get("token") || "";
    let order = checkoutOrder && checkoutOrder.reference === ref ? checkoutOrder : null;
    if (ref && token) {
      try {
        const data = await api(`/api/orders/status?reference=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`);
        order = data.order;
      } catch (err) {
        order = null;
      }
    }
    if (seq !== renderSeq) return;
    paint(shellPublic(viewOrder(order, false)), "site");
    trackView();
    return;
  }

  if (page === "inicio") {
    paint(shellPublic(viewHome()), "site");
    trackView();
    return;
  }

  const content = {
    catalogo: viewCatalog,
    linea: viewCatalog,
    testimonios: viewTestimonials,
    cotizacion: viewCheckout,
    producto: viewProduct,
    marca: viewMarca,
    asesor: () => viewAsesor(advisorDone),
    carrito: viewCart,
    pago: viewCheckout,
  }[page];
  paint(shellPublic(content ? content() : viewDesk()), "site");
  if (page === "catalogo" || page === "linea") {
    const qInput = document.querySelector("[data-catalog-q]");
    if (qInput && document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute("data-catalog-q")) {
      const pos = document.activeElement.selectionStart;
      qInput.focus();
      if (typeof pos === "number") qInput.setSelectionRange(pos, pos);
    } else if (qInput && VM._catalogKeepFocus) {
      const pos = VM._catalogCaret;
      qInput.focus();
      if (typeof pos === "number") qInput.setSelectionRange(pos, pos);
      VM._catalogKeepFocus = false;
    }
  }
  trackView();
}

async function adminView() {
  const tab = VM.parts[1] || "resumen";
  if (FIELD_TABS.includes(tab) && (tab !== "usuarios" || fieldIsAdmin())) return fieldView(tab, VM.parts[2]);
  if (!fieldIsAdmin() && tab !== "notificaciones") return adminShell("Acceso restringido", `<p class="panel-card">Tu rol no tiene acceso a esta sección. <a href="${fieldPanelHome()}">Volver a Rutas</a></p>`);
  if (tab === "personalizacion") {
    const [{ website }, { products }] = await Promise.all([
      api("/api/admin/website"), api("/api/admin/products"),
      loadStoreAsset("js/website-editor.js?v=2"), loadStoreAsset("js/home.js?v=12"),
    ]);
    VM.websiteEditorData = [website, products];
    return viewWebsiteEditor(website);
  }
  if (tab === "cotizaciones") {
    const reference = VM.parts[2];
    const query = reference ? "?" + new URLSearchParams({ ref: reference }) : "";
    const data = await api("/api/staff/quotes" + query);
    if (data.quote && !data.quote.read) {
      try { await api("/api/admin/notifications", { method: "POST", body: { quoteId: reference } }); } catch (_) {}
    }
    return viewWhatsappQuotes(data);
  }
  if (tab === "campanas") {
    location.replace("#/panel/whatsapp/envios");
    return '<div class="boot"><p>Abriendo WhatsApp…</p></div>';
  }
  if (tab === "notificaciones") {
    try {
      VM.notifData = await api("/api/admin/notifications");
      VM.notifUnread = Number(VM.notifData.unread || 0);
    } catch (err) {
      VM.notifData = { notifications: [], quotes: [], unread: 0, autoReply: true, advisorWaiting: 0 };
    }
    return viewNotifications(VM.notifData);
  }
  if (tab === "asesor" || tab === "contacto") {
    location.hash = "#/panel/whatsapp";
    return `<div class="boot"><img src="assets/isotipo-red.png" alt=""><p>Abriendo WhatsApp…</p></div>`;
  }
  if (tab === "clave" || tab === "wompi" || tab === "whatsapp") {
    try {
      const settings = await api("/api/admin/settings");
      VM.config.wompi = {
        publicKey: settings.publicKey || "",
        integritySecret: settings.integritySecret || "",
        eventsSecret: settings.eventsSecret || "",
        currency: settings.currency || "COP",
      };
      if (settings.whatsapp) VM.config.whatsapp = settings.whatsapp;
      VM.config.wompiReady = Boolean(settings.wompiReady);
      if (settings.webhookUrl) VM.config.webhookUrl = settings.webhookUrl;
    } catch (err) { /* en el sitio publicado quedan las llaves de este navegador */ }
    if (tab === "clave" || tab === "wompi") return viewWompi();
    if (tab === "whatsapp") {
      const requested = VM.qs?.get("chat");
      if (/^\d+$/.test(requested || "") && requested !== VM.waChatId) {
        VM.waChatId = requested;
        VM.waJid = "";
      }
      try {
        waSetData(await api(waAdminPath()));
        if (VM.waData.phone) VM.config.whatsapp = VM.waData.phone;
        if (VM.waData.sessionReady) {
          VM.waLinked = true;
          VM.waShowQr = false;
        } else {
          VM.waLinked = false;
          VM.waShowQr = true;
        }
      } catch (err) {
        const phone = VM.config.whatsapp || SITE.whatsapp || "573235835137";
        VM.waData = {
          ready: false,
          sessionReady: false,
          sessionStatus: "offline",
          hasQr: false,
          phone,
          phoneNumberId: "",
          verifyToken: "vinicius-wa",
          autoReply: true,
          hasToken: false,
          webhookUrl: "",
          qrUrl: "/api/whatsapp/qr?mode=session&t=" + Date.now(),
          openUrl: "https://api.whatsapp.com/send/?phone=" + phone + "&text=&type=phone_number&app_absent=0",
          chats: VM.waData && VM.waData.chats ? VM.waData.chats : [],
        };
        VM.waLinked = false;
        VM.waShowQr = true;
      }
      if (VM.parts[2] === "envios") {
        try {
          VM.waCampaigns = await api(FIELD_API + "/campaigns");
        } catch (_) {
          VM.waCampaigns = { campaigns: [], locations: [] };
        }
      }
      return viewWhatsapp(VM.waData);
    }
    return viewContact();
  }
  const localMetrics = () => {
    const products = (VM.products || []).map((item) => ({ ...item, views: item.views || 0, minStock: item.minStock || 6 }));
    const leads = JSON.parse(localStorage.getItem("vm_leads") || "[]");
    const days = ["L", "M", "X", "J", "V", "S", "D", "L", "M", "X", "J", "V", "S", "D"].map((label) => ({ label, visits: 0, sessions: 0 }));
    return {
      today: { sessions: 0, visits: 0 },
      week: { sessions: 0, visits: 0 },
      orders: 0,
      ordersPending: 0,
      revenue: 0,
      units: products.reduce((sum, item) => sum + Number(item.stock || 0), 0),
      inventoryValue: products.reduce((sum, item) => sum + Number(item.stock || 0) * Number(item.price || 0), 0),
      days,
      devices: {},
      pages: [],
      topAll: products.map((item) => ({ ...item, views: item.views || 0 })),
      topProduct: null,
      lowStock: products.filter((item) => Number(item.stock || 0) <= Number(item.minStock || 0)),
      recentLeads: leads.slice(0, 6),
      recentOrders: [],
      leadsNew: leads.filter((item) => item.status === "nuevo").length,
      products,
      leads,
    };
  };
  try {
    if (tab === "inventario") {
      const data = await api("/api/admin/products");
      if (/^[a-z0-9-]+$/.test(VM.parts[2] || "")) {
        VM.invId = VM.parts[2];
        VM.invCreating = false;
        VM.invDraft = null;
        history.replaceState(null, "", "#/panel/inventario");
        VM.parts = VM.parts.slice(0, 2);
      }
      return viewInventory(data);
    }
    if (tab === "seguimiento") {
      const data = await api("/api/analytics");
      VM.metrics = data.metrics;
      return viewTracking(data);
    }
    if (tab === "pedidos") {
      const [orders, dash] = await Promise.all([api("/api/orders"), api("/api/dashboard")]);
      VM.metrics = dash;
      return viewOrders(orders.orders || []);
    }
    const data = await api("/api/dashboard");
    VM.metrics = data;
    return viewDashboard(data);
  } catch (err) {
    if (err.status === 401) throw err;
    const local = localMetrics();
    VM.metrics = local;
    if (tab === "inventario") return viewInventory({ products: local.products });
    if (tab === "seguimiento") return viewTracking({ metrics: local, events: [] });
    if (tab === "pedidos") return viewOrders([]);
    return viewDashboard(local);
  }
}

function applyLocalSettings() {
  const phone = localStorage.getItem("vm_phone");
  if (phone) VM.config.whatsapp = phone;
  let wompi = {};
  try { wompi = JSON.parse(localStorage.getItem("vm_wompi") || "null") || {}; } catch (err) { wompi = {}; }
  if (wompi.publicKey || wompi.integritySecret || wompi.eventsSecret) VM.config.wompi = wompi;
  if (wompi.publicKey && wompi.integritySecret) VM.config.wompiReady = true;
  VM.waLinked = localStorage.getItem("vm_wa_linked") === "1";
}

async function payWithWompi(customer) {
  const wompi = VM.config.wompi || {};
  const items = cartDetailed();
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const amount = total * 100;
  const currency = "COP";
  const reference = "VM" + Date.now().toString(36).toUpperCase();
  const raw = reference + amount + currency + wompi.integritySecret;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const signature = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const params = new URLSearchParams({
    "public-key": wompi.publicKey,
    currency,
    "amount-in-cents": String(amount),
    reference,
    "signature:integrity": signature,
    "redirect-url": location.href.split("#")[0] + "#/pedido?ref=" + encodeURIComponent(reference),
    "customer-data:full-name": customer.name || "",
    "customer-data:phone-number": customer.phone || "",
  });
  if (customer.email) params.set("customer-data:email", customer.email);
  location.href = "https://checkout.wompi.co/p/?" + params.toString();
}

function catalogOverrides() {
  try { return JSON.parse(localStorage.getItem("vm_catalog") || "{}"); } catch (err) { return {}; }
}

function mergeCatalog(list) {
  const saved = catalogOverrides();
  return (list || []).map((item) => {
    const extra = saved[item.id];
    if (!extra) return item;
    const next = Object.assign({}, item, extra, { id: item.id, image: item.image, photos: item.photos });
    if (typeof next.ingredients === "string") {
      next.ingredients = next.ingredients.split(/[·,]/).map((part) => part.trim()).filter(Boolean);
    }
    return next;
  });
}

const inventoryPhotoDrafts = new WeakMap();

async function prepareProductPhoto(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("Una de las fotos supera 20 MB.");
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    for (const side of [1440, 1080, 820, 600]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/webp", 0.84);
      if (src.length <= 112000) return { src };
    }
    throw new Error("No se pudo reducir una de las fotos. Prueba con una de menor tamaño.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getInventoryPhotos(form) {
  return inventoryPhotoDrafts.get(form) || JSON.parse(form.querySelector("[data-inv-photos]").dataset.invPhotos);
}

function updateInventoryPhotos(form, photos) {
  inventoryPhotoDrafts.set(form, photos);
  const cover = form.querySelector("[data-inv-cover]");
  cover.src = photos[0].small || photos[0].src;
  cover.hidden = false;
  form.querySelector("[data-inv-photo-count]").textContent =
    photos.length + " / " + MAX_PRODUCT_PHOTOS + " fotos · JPG, PNG o WebP";
  form.querySelector("[data-inv-photo-list]").innerHTML = inventoryPhotoTiles(photos);
}

async function addInventoryPhotos(input) {
  const form = input.form;
  const files = Array.from(input.files);
  input.value = "";
  if (!files.length) return;
  const photos = getInventoryPhotos(form);
  if (files.length + photos.length > MAX_PRODUCT_PHOTOS) {
    toast("Puedes guardar hasta " + MAX_PRODUCT_PHOTOS + " fotos por producto.");
    return;
  }
  const submit = form.querySelector('button[type="submit"]');
  input.disabled = submit.disabled = true;
  try {
    const additions = [];
    for (const file of files) additions.push(await prepareProductPhoto(file));
    updateInventoryPhotos(form, [...photos, ...additions]);
  } catch (err) {
    toast(err.message || "No se pudo leer una de las fotos.");
  } finally {
    input.disabled = submit.disabled = false;
  }
}

async function saveProduct(form, data) {
  const id = form.dataset.id;
  const creating = form.dataset.form === "product-create";
  const submit = form.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const patch = {
    name: data.name,
    price: Number(data.price || 0),
    line: data.line,
    finish: data.finish,
    size: data.size,
    sku: data.sku,
    category: data.category || "molding",
    stock: Number(data.stock || 0),
    minStock: Number(data.minStock || 6),
    summary: data.summary,
    description: data.description,
    ingredients: String(data.ingredients || "").split(/[·,]/).map((part) => part.trim()).filter(Boolean),
  };
  const photos = inventoryPhotoDrafts.get(form);
  if (photos) patch.photos = photos.map((photo) => photo.src.split("?")[0]);
  submit.disabled = true;
  try {
    const endpoint = "/api/admin/products" + (creating ? "" : "/" + encodeURIComponent(id));
    const { product } = await api(endpoint, { method: creating ? "POST" : "PUT", body: patch });
    const saved = catalogOverrides();
    if (saved[product.id]) {
      delete saved[product.id];
      try { localStorage.setItem("vm_catalog", JSON.stringify(saved)); } catch (err) { /* guardado en el servidor */ }
    }
    const existing = VM.products.findIndex((item) => item.id === product.id);
    const next = [...VM.products];
    if (existing < 0) next.push(product);
    else next[existing] = product;
    VM.products = next.filter((item) => item.active !== false);
    toast(creating ? "Producto creado" : "Producto guardado");
  } catch (err) {
    toast(err.message || "No se pudo guardar el producto");
    return;
  } finally {
    submit.disabled = false;
  }
  VM.invId = "";
  VM.invCreating = false;
  VM.invDraft = null;
  render();
}

async function deleteProduct(id, name) {
  if (!id) return;
  const ok = window.confirm(`¿Eliminar “${name || id}”? Esta acción no se puede deshacer.`);
  if (!ok) return;
  try {
    await api("/api/admin/products/" + encodeURIComponent(id), { method: "DELETE" });
    VM.products = (VM.products || []).filter((item) => item.id !== id);
    const all = catalogOverrides();
    if (all[id]) {
      delete all[id];
      localStorage.setItem("vm_catalog", JSON.stringify(all));
    }
    toast("Producto eliminado");
    VM.invId = "";
    VM.invCreating = false;
    render();
  } catch (err) {
    toast(err.message || "No se pudo eliminar");
  }
}

function formData(form) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    data[key] = String(value).trim();
  });
  return data;
}

async function submitLead(data) {
  const phone = String(data.phone || "").replace(/\D/g, "");
  if (phone.length < 7) {
    toast("Escribe un celular válido");
    return;
  }
  try {
    await api("/api/leads", { method: "POST", body: { phone, name: "Cliente" } });
  } catch (err) {
    const saved = JSON.parse(localStorage.getItem("vm_leads") || "[]");
    saved.unshift({ id: "local_" + Date.now(), name: "Cliente", phone, city: "", interest: "", schedule: "", note: "", status: "nuevo", at: new Date().toISOString() });
    localStorage.setItem("vm_leads", JSON.stringify(saved));
  }
  advisorDone = true;
  toast("Número listo para el asesor");
  if (!location.hash.includes("/asesor")) location.hash = "#/asesor";
  else render();
}

function setQty(id, dir, cap) {
  const current = VM.qty[id] || 1;
  const next = Math.max(1, Math.min(cap || 20, current + dir));
  VM.qty[id] = next;
}

async function addToCart(id, qty) {
  const product = productById(id);
  if (!product || !product.stock) {
    toast("Ese producto está agotado");
    return;
  }
  if (!(Number(product.price) > 0)) {
    toast("Este producto se consulta con el asesor");
    return;
  }
  const amount = Math.max(1, Number(qty) || VM.qty[id] || 1);
  if (VM.waCatalogToken && ["catalogo", "linea", "producto"].includes(VM.parts[0])) {
    if (VM.waCatalogPending) return;
    VM.waCatalogPending = true;
    try {
      const result = await api("/api/whatsapp/shop/" + encodeURIComponent(VM.waCatalogToken) + "/cart",
        { method: "POST", body: { productId: id, qty: amount, requestId: crypto.randomUUID() } });
      if (result.chatUrl?.startsWith("https://wa.me/")) location.assign(result.chatUrl);
      else toast("El producto quedó en el carrito de WhatsApp.");
    } catch (error) {
      toast(error.message);
    } finally {
      VM.waCatalogPending = false;
    }
    return;
  }
  const row = VM.cart.find((item) => item.id === id);
  const next = (row ? row.qty : 0) + amount;
  if (next > product.stock) {
    toast("No hay tantas unidades");
    return;
  }
  if (row) row.qty = next;
  else VM.cart.push({ id, qty: amount });
  saveCart();
  const inCart = VM.parts[0] === "carrito";
  toast(t("cart.added", { name: productField(product, "name") || product.name }),
    inCart ? { href: "#/pago", label: t("cart.send") } : { href: "#/carrito", label: t("cart.view") });
  if (inCart) {
    render();
    return;
  }
  const count = cartCount();
  document.querySelectorAll("[data-cart-count]").forEach((badge) => {
    badge.textContent = String(count);
    badge.classList.toggle("show", count > 0);
  });
}
window.addToCart = addToCart;

async function sendOrderWhatsapp(form, data) {
  if (form.dataset.pending) return;
  const name = String(data.name || "").trim().replace(/\s+/g, " ");
  const city = String(data.city || "").trim().replace(/\s+/g, " ");
  if (!name || !city) {
    toast(t("checkout.required"));
    return;
  }
  const items = cartDetailed();
  if (!items.length) {
    toast(t("cart.empty"));
    return;
  }
  const cart = items.map(({ id, qty }) => ({ id, qty }));
  const signature = JSON.stringify([name, city, cart]);
  if (webCheckoutQuote?.signature !== signature) webCheckoutQuote = { signature, requestId: crypto.randomUUID() };
  const button = form.querySelector('button[type="submit"]');
  form.dataset.pending = "true";
  button.disabled = true;
  try {
    const quote = await api("/api/checkout/quote", {
      method: "POST", body: { name, city, cart, requestId: webCheckoutQuote.requestId },
    });
    if (form.isConnected) location.assign(quote.chatUrl);
  } catch (err) {
    toast(err.message || "No se pudo preparar la cotización.");
  } finally {
    delete form.dataset.pending;
    button.disabled = false;
  }
}

function bind() {
  document.body.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const node = event.target.closest("[data-act='shop-open']");
    if (!node) return;
    event.preventDefault();
    VM.shopFocus = node.dataset.id || "";
    refreshShop();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.body.addEventListener("click", async (event) => {
    const node = event.target.closest("[data-act]");
    if (!node) return;
    const act = node.dataset.act;
    if (act === "star") {
      const form = node.closest("form");
      const value = Number(node.dataset.value || 5);
      const field = form && form.querySelector("[name=stars]");
      if (field) field.value = String(value);
      if (form) form.querySelectorAll("[data-act=star]").forEach((btn) => btn.classList.toggle("on", Number(btn.dataset.value) <= value));
      return;
    }
    if (act === "login-password") {
      const input = node.closest("form[data-form=login]")?.elements.password;
      if (!input) return;
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      node.setAttribute("aria-pressed", String(visible));
      node.textContent = t(visible ? "login.hide" : "login.show");
      return;
    }
    if (act === "menu") {
      VM.menu = !VM.menu;
      if (typeof showCampaignMenu !== "function" || !showCampaignMenu(VM.menu)) render();
      return;
    }
    if (act === "slide") {
      const rail = node.closest("[data-carousel-wrap]")?.querySelector("[data-rail]");
      if (rail) rail.scrollBy({ left: Number(node.dataset.dir) * Math.min(rail.clientWidth * 0.86, 640), behavior: "smooth" });
      return;
    }
    if (act === "show" || act === "show-dot") {
      const root = node.closest("[data-showcase]");
      if (!root) return;
      if (act === "show") stepShowcase(root, Number(node.dataset.dir));
      else stepShowcase(root, 0, node.dataset.index);
      return;
    }
    if (act === "filter") {
      VM.filter = node.dataset.cat;
      render();
      return;
    }
    if (act === "catalog-need") {
      const need = node.dataset.need;
      VM.catalogNeed = VM.catalogNeed === need ? "" : need;
      if (VM.parts[1]) {
        location.hash = "#/catalogo";
      } else {
        await render();
        document.querySelector(`[data-need="${need}"]`)?.focus({ preventScroll: true });
      }
      return;
    }
    if (act === "add") {
      addToCart(node.dataset.id, node.dataset.qty);
      return;
    }
    if (act === "shop-open") {
      VM.shopFocus = node.dataset.id || "";
      refreshShop();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (act === "shop-back") {
      VM.shopFocus = "";
      refreshShop();
      return;
    }
    if (act === "shop-add" || act === "shop-qty") {
      event.stopPropagation();
      const id = node.dataset.id;
      const product = (VM.shopData && VM.shopData.products || []).find((item) => item.id === id) || productById(id);
      if (!product || !(Number(product.price) > 0)) return;
      let cart = Array.isArray(VM.shopCart) ? VM.shopCart.slice() : [];
      let row = cart.find((item) => item.id === id);
      if (act === "shop-add") {
        if (!row) {
          cart.push({
            id: product.id,
            name: product.name,
            sku: product.sku || "",
            size: product.size || "",
            price: Number(product.price || 0),
            qty: 1,
          });
        } else {
          row.qty = Math.min(99, Number(row.qty || 0) + 1);
        }
      } else {
        if (!row) {
          if (Number(node.dataset.dir || 0) <= 0) return;
          cart.push({
            id: product.id,
            name: product.name,
            sku: product.sku || "",
            size: product.size || "",
            price: Number(product.price || 0),
            qty: 1,
          });
        } else {
          row.qty = Number(row.qty || 0) + Number(node.dataset.dir || 0);
          if (row.qty < 1) cart = cart.filter((item) => item.id !== id);
          else row.qty = Math.min(99, row.qty);
        }
      }
      VM.shopCart = cart;
      refreshShop();
      try {
        await api("/api/whatsapp/shop/" + encodeURIComponent(VM.shopToken) + "/cart", {
          method: "POST",
          body: { cart: VM.shopCart },
        });
      } catch (err) { /* se reintenta al confirmar */ }
      return;
    }
    if (act === "shop-confirm") {
      if (!VM.shopToken || !(VM.shopCart || []).length) {
        toast("Agrega un producto y con gusto armamos tu cotización");
        return;
      }
      const btn = node;
      btn.disabled = true;
      btn.textContent = t("shop.sending");
      try {
        const result = await api("/api/whatsapp/shop/" + encodeURIComponent(VM.shopToken) + "/confirm", {
          method: "POST",
          body: { cart: VM.shopCart, review: VM.qs?.get("revisar") === "1", cartRevision: VM.shopData?.cartRevision },
        });
        VM.shopDone = true;
        VM.shopData = Object.assign({}, VM.shopData || {}, {
          status: "confirmed",
          quoteRef: result.quoteRef || "",
        });
        toast(result.message || "Listo, revisa tu WhatsApp");
        refreshShop();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = t("shop.send");
        toast(err.message || "No se pudo enviar la cotización");
      }
      return;
    }
    if (act === "inv-photo-cover" || act === "inv-photo-remove") {
      const form = node.closest("form");
      if (!form || form.elements.photos.disabled || form.querySelector('button[type="submit"]').disabled) return;
      const photos = [...getInventoryPhotos(form)];
      const index = Number(node.dataset.index);
      if (photos.length < 2 || !photos[index]) return;
      const [photo] = photos.splice(index, 1);
      if (act === "inv-photo-cover") photos.unshift(photo);
      updateInventoryPhotos(form, photos);
      form.elements.photos.focus();
      return;
    }
    if (act === "inv-open") {
      VM.invId = node.dataset.id;
      VM.invCreating = false;
      VM.invDraft = null;
      render();
      return;
    }
    if (act === "inv-create") {
      VM.invId = "";
      VM.invCreating = true;
      VM.invDraft = {
        name: "",
        price: 36000,
        line: "Línea Molding",
        finish: "",
        size: "150 g",
        sku: "",
        category: "molding",
        summary: "",
        description: "",
        ingredients: "",
        stock: 12,
        minStock: 6,
        image: "assets/products/cera-brillo.jpg",
      };
      render();
      return;
    }
    if (act === "inv-delete") {
      await deleteProduct(node.dataset.id, node.dataset.name);
      return;
    }
    if (act === "inv-page") {
      const next = Number(node.dataset.page || 1);
      if (!Number.isFinite(next) || next < 1 || node.disabled) return;
      VM.invPage = next;
      render();
      return;
    }
    if (act === "inv-close") {
      VM.invId = "";
      VM.invCreating = false;
      VM.invDraft = null;
      render();
      return;
    }
    if (act === "wa-open") {
      VM.waChatId = node.dataset.id;
      VM.waJid = node.dataset.waJid || "";
      VM.waShowQr = false;
      VM.waLinked = true;
      render();
      return;
    }
    if (act === "wa-chat-back") {
      VM.waChatId = "";
      VM.waJid = "";
      if (VM.qs?.has("chat")) {
        location.replace("#/panel/whatsapp");
      } else {
        render();
      }
      return;
    }
    if (act === "wa-linked") {
      VM.waLinked = true;
      VM.waShowQr = false;
      localStorage.setItem("vm_wa_linked", "1");
      render();
      return;
    }
    if (act === "wa-show-qr") {
      VM.waShowQr = true;
      VM.waLinked = false;
      render();
      return;
    }
    if (act === "wa-logout") {
      try {
        await api("/api/admin/whatsapp/logout", { method: "POST", body: {} });
        toast("WhatsApp desvinculado. Escanea el QR de nuevo.");
      } catch (err) {
        toast(err.message || "Sesión cerrada en este panel");
      }
      VM.waLinked = false;
      VM.waShowQr = true;
      if (VM.waData) {
        VM.waData.sessionReady = false;
        VM.waData.hasQr = true;
        VM.waData.sessionStatus = "qr";
      }
      localStorage.removeItem("vm_wa_linked");
      render();
      return;
    }
    if (act === "wa-settings") {
      VM.waSettings = !VM.waSettings;
      render();
      return;
    }
    if (act === "wa-auto-global" || act === "wa-chat-auto") {
      const on = Boolean(node.checked);
      const global = act === "wa-auto-global";
      const account = VM.waData?.account || "";
      node.disabled = true;
      try {
        if (global) {
          await api("/api/admin/notifications", { method: "POST", body: { autoReply: on } });
          if (VM.waData) VM.waData.autoReply = on;
          const settings = document.querySelector('.wa-api-form input[name="autoReply"]');
          if (settings) settings.checked = on;
        } else {
          await api("/api/admin/whatsapp", { method: "POST", body: {
            account, chatId: node.dataset.id, jid: node.dataset.jid, chatAutoReply: on,
          } });
          if ((VM.waData?.account || "") === account) {
            const chat = VM.waData?.chats?.find(row => row.id === node.dataset.id);
            if (chat) {
              chat.autoReply = on;
              if (on) chat.needsAdvisor = false;
            }
          }
        }
        toast(`${global ? "Bot general" : "Bot de este chat"} ${on ? "activo" : "en pausa"}`);
      } catch (err) {
        node.checked = !on;
        toast(err.message || "No se pudo actualizar el bot.");
      } finally {
        node.disabled = false;
        if (node.isConnected) waSyncBotSwitches(VM.waData || {});
      }
      return;
    }
    if (act === "notif-tab" || act === "notif-page") {
      if (act === "notif-tab") {
        inboxTab = node.dataset.tab;
        inboxPage = 0;
      } else {
        inboxPage = Math.max(0, Number(node.dataset.page));
      }
      render();
      return;
    }
    if (act === "notif-open" || act === "notif-read" || act === "notif-remove" ||
        act === "notif-quote-read" || act === "notif-quote-remove" || act === "notif-read-all") {
      const id = node.dataset.id || "";
      const remove = act.endsWith("-remove");
      const body = act === "notif-read-all" ? { markAll: true } :
        act.startsWith("notif-quote-") ? { quoteId: id, remove } : { id, remove };
      node.disabled = true;
      try {
        await api("/api/admin/notifications", { method: "POST", body });
        if (act === "notif-open" && node.dataset.href !== location.hash) location.hash = node.dataset.href;
        else render();
      } catch (err) {
        toast(err.message || "No se pudo actualizar la lista.");
        node.disabled = false;
      }
      return;
    }
    if (act === "qty") {
      const product = productById(node.dataset.id);
      setQty(node.dataset.id, Number(node.dataset.dir), product ? product.stock : 20);
      render();
      return;
    }
    if (act === "cart-qty") {
      const row = VM.cart.find((item) => item.id === node.dataset.id);
      const product = productById(node.dataset.id);
      if (!row) return;
      row.qty += Number(node.dataset.dir);
      if (row.qty < 1) VM.cart = VM.cart.filter((item) => item.id !== row.id);
      if (product && row.qty > product.stock) row.qty = product.stock;
      saveCart();
      render();
      return;
    }
    if (act === "remove") {
      VM.cart = VM.cart.filter((item) => item.id !== node.dataset.id);
      saveCart();
      render();
      return;
    }
    if (act === "logout") {
      leaveFieldRoute([]);
      stopNotificationsPoll();
      try { await api("/api/auth/logout", { method: "POST", body: {} }); } catch (err) { /* sale igual */ }
      VM.token = "";
      VM.user = null;
      VM.notifUnread = 0;
      VM.notifData = null;
      VM.notifSeen = {};
      fieldPushUser = undefined;
      panelAfterLogin = undefined;
      localStorage.removeItem("vm_token");
      localStorage.removeItem("vm_user");
      location.hash = "#/inicio";
      return;
    }
    if (act === "save-stock") {
      const id = node.dataset.id;
      const price = document.querySelector(`[data-field="price"][data-id="${id}"]`).value;
      const stock = document.querySelector(`[data-field="stock"][data-id="${id}"]`).value;
      const minStock = document.querySelector(`[data-field="minStock"][data-id="${id}"]`).value;
      try {
        await api("/api/admin/products/" + id, { method: "PUT", body: { price: Number(price), stock: Number(stock), minStock: Number(minStock) } });
        toast("Inventario actualizado");
        const fresh = await api("/api/products");
        VM.products = fresh.products;
        render();
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (act === "simulate") {
      try {
        const data = await api("/api/checkout/simulate", {
          method: "POST",
          body: { reference: node.dataset.ref, token: node.dataset.token, status: node.dataset.status },
        });
        checkoutOrder = data.order;
        toast(data.order.status === "aprobado" ? "Pago simulado aprobado" : "Pago simulado rechazado");
        render();
      } catch (err) {
        toast(err.message);
      }
    }
  });

  document.body.addEventListener("input", (event) => {
    const field = event.target;
    if (field && field.hasAttribute("data-catalog-q")) {
      VM.catalogQuery = field.value || "";
      VM._catalogKeepFocus = true;
      VM._catalogCaret = field.selectionStart;
      clearTimeout(VM._catalogTimer);
      VM._catalogTimer = setTimeout(() => render(), 180);
      return;
    }
    if (!field || !field.dataset || !field.dataset.invFilter) return;
    const read = (key) => {
      const node = document.querySelector(`[data-inv-filter="${key}"]`);
      return node ? node.value.trim() : "";
    };
    VM.invFilter = {
      name: read("name"),
      line: read("line"),
      sku: read("sku"),
    };
    VM.invPage = 1;
    clearTimeout(VM._invFilterTimer);
    VM._invFilterTimer = setTimeout(() => render(), 160);
  });

  document.body.addEventListener("change", async (event) => {
    const sort = event.target && event.target.closest("[data-catalog-sort]");
    if (sort) {
      VM.catalogSort = sort.value || "recommended";
      render();
      return;
    }
    if (event.target.matches('.inv-card input[name="photos"]')) {
      await addInventoryPhotos(event.target);
      return;
    }
    const node = event.target.closest("[data-act='lead-status']");
    if (!node) return;
    try {
      await api("/api/leads/" + node.dataset.id, { method: "PATCH", body: { status: node.value } });
      toast("Contacto actualizado");
    } catch (err) {
      toast(err.message);
    }
  });

  document.body.addEventListener("submit", async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.form) return;
    event.preventDefault();
    const data = formData(form);
    const kind = form.dataset.form;
    try {
      if (kind.startsWith("field-")) {
        if (form.dataset.pending) return;
        form.dataset.pending = "true";
        form.querySelector(".panel-form-error")?.remove();
        const buttons = [...form.querySelectorAll("button[type=submit]:enabled")];
        buttons.forEach((button) => { button.disabled = true; });
        try { await submitFieldForm(form, data, event.submitter); }
        catch (err) {
          const error = document.createElement("p");
          error.className = "panel-form-error";
          error.setAttribute("role", "alert");
          error.textContent = err.message;
          form.append(error);
        }
        finally {
          delete form.dataset.pending;
          buttons.forEach((button) => { button.disabled = false; });
        }
        return;
      }
      if (kind === "product" || kind === "product-create") {
        await saveProduct(form, data);
        return;
      }
      if (kind === "lead" || kind === "lead-mini") {
        await submitLead(data);
        return;
      }
      if (kind === "login") {
        const submit = form.querySelector("button[type=submit]");
        if (submit.disabled) return;
        const message = form.querySelector("[data-login-error]");
        submit.disabled = true;
        message.hidden = true;
        try {
          const result = await api("/api/auth/login", { method: "POST", body: { ...data, password: form.elements.password.value } });
          if (!result.user) throw new Error("No se pudo iniciar sesión.");
          VM.token = "cookie";
          VM.user = result.user;
          localStorage.removeItem("vm_token");
          localStorage.removeItem("vm_user");
          location.hash = panelAfterLogin || fieldPanelHome();
          panelAfterLogin = undefined;
        } catch (err) {
          message.textContent = err.message;
          message.hidden = false;
        } finally {
          submit.disabled = false;
        }
        return;
      }
      if (kind === "comment") {
        const name = String(data.name || "").trim().slice(0, 40);
        const text = String(data.text || "").trim().slice(0, 280);
        if (name.length < 2) {
          toast("Escribe tu nombre");
          return;
        }
        const stars = Math.max(1, Math.min(5, Number(data.stars || 5)));
        const note = { id: "c_" + Date.now(), name, text, stars, at: new Date().toISOString() };
        try {
          const result = await api("/api/comments", { method: "POST", body: { name, text } });
          if (result.comment) Object.assign(note, result.comment);
        } catch (err) { /* queda en este navegador */ }
        VM.comments = [note, ...(VM.comments || [])].slice(0, 40);
        localStorage.setItem("vm_comments", JSON.stringify(VM.comments));
        toast("Comentario publicado");
        render();
        return;
      }
      if (kind === "contact") {
        toast("El número ahora sale del WhatsApp que escanees");
        location.hash = "#/panel/whatsapp";
        return;
      }
      if (kind === "wompi") {
        const wompi = {
          publicKey: data.publicKey || "",
          integritySecret: data.integritySecret || "",
          eventsSecret: data.eventsSecret || "",
          currency: "COP",
        };
        localStorage.setItem("vm_wompi", JSON.stringify(wompi));
        VM.config.wompi = wompi;
        VM.config.wompiReady = Boolean(wompi.publicKey && wompi.integritySecret);
        try { await api("/api/admin/settings", { method: "POST", body: wompi }); } catch (err) { /* queda en este navegador */ }
        toast(VM.config.wompiReady ? "Wompi activo" : "Faltan llaves de Wompi");
        render();
        return;
      }
      if (kind === "checkout") {
        await sendOrderWhatsapp(form, data);
        return;
      }
      if (kind === "wa-api") {
        const body = {
          phone: String(data.phone || "").replace(/\D/g, ""),
          token: data.token || "",
          phoneNumberId: data.phoneNumberId || "",
          verifyToken: data.verifyToken || "vinicius-wa",
          autoReply: Boolean(data.autoReply),
        };
        localStorage.setItem("vm_wa_api", JSON.stringify(body));
        try {
          body.shopAnswers = Object.fromEntries(Object.entries(data)
            .filter(([key]) => key.startsWith("shop-")).map(([key, value]) => [key.slice(5), String(value).trim()]));
          await api("/api/admin/whatsapp", { method: "POST", body });
          toast("Configuración de WhatsApp guardada");
        } catch (err) {
          toast(err.message || "No se pudo guardar la configuración de WhatsApp");
          return;
        }
        VM.waSettings = false;
        VM.waLinked = true;
        render();
        return;
      }
      if (kind === "wa-send") {
        const to = String(data.to || "");
        const text = String(data.text || "").trim();
        if (form.dataset.pending || !to || (!text && !form.elements.attachments?.files.length)) return;
        form.dataset.pending = "1";
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
          const mediaIds = await waUploadSelection(form);
          await api("/api/admin/whatsapp/send", { method: "POST", body: { to, text, account: data.account, jid: data.jid, mediaIds } });
        } finally {
          delete form.dataset.pending;
          button.disabled = false;
        }
        VM.waChatId = to;
        render();
        requestAnimationFrame(() => {
          const thread = document.getElementById("wa-thread");
          if (thread) thread.scrollTop = thread.scrollHeight;
        });
        return;
      }
      if (kind === "wa-status") {
        if (form.dataset.pending) return;
        const picked = data.audience === "selected" ? ":checked" : "";
        const contactIds = [...form.querySelectorAll('[name="contactIds"]' + picked)].map(input => input.value);
        if (!contactIds.length) throw new Error("Selecciona a quién le quieres mostrar el estado.");
        if (data.account !== VM.waData?.account || !VM.waData.sessionReady) {
          throw new Error("La sesión de WhatsApp cambió. Vuelve a abrir el editor.");
        }
        const media = form.dataset.statusKind === "media";
        if (media ? !form.elements.attachments.files.length : !data.text.trim()) return;
        form.dataset.pending = "1";
        const button = form.querySelector('button[type="submit"]');
        const feedback = form.querySelector("[data-status-feedback]");
        button.disabled = true;
        feedback.textContent = "";
        const controls = [...form.querySelectorAll("input:not([hidden]), textarea, select, button:not(:disabled)")];
        controls.forEach(control => { control.disabled = true; });
        try {
          const mediaIds = media ? await waUploadSelection(form) : [];
          form.querySelector("[data-campaign-media-progress]").textContent = "Publicando en WhatsApp…";
          await api("/api/admin/whatsapp/statuses", { method: "POST", body: {
            account: data.account, text: data.text, contactIds, mediaIds, backgroundColor: media ? "" : data.backgroundColor,
          } });
          form.closest("dialog").close();
          toast("Estado publicado en WhatsApp.");
        } catch (error) {
          feedback.textContent = error.message;
        } finally {
          delete form.dataset.pending;
          form.querySelector("[data-campaign-media-progress]").textContent = "";
          controls.forEach(control => { control.disabled = false; });
          button.disabled = false;
        }
        return;
      }
    } catch (err) {
      toast(err.message);
    }
  });

  window.addEventListener("scroll", () => {
    const header = document.querySelector(".site-header");
    if (header) header.classList.toggle("scrolled", window.scrollY > 8);
  }, { passive: true });
}

window.addEventListener("hashchange", () => {
  VM.menu = false;
  clearTimeout(VM._catalogTimer);
  VM._catalogKeepFocus = false;
  document.querySelector(".toast-action")?.remove();
  const next = (location.hash || "#/inicio").replace(/^#\/?/, "").split(/[/?]/)[0];
  if (next !== "asesor") advisorDone = false;
  render();
});

window.onSiteLangChange = function () {
  if (typeof ensureLangDock === "function") ensureLangDock();
  if (typeof applyStaticLang === "function") applyStaticLang();
  render();
};

const readStoreData = (path) => api(path, { signal: AbortSignal.timeout(4500) }).catch(() => null);

function loadStoreComments() {
  bootComments ||= readStoreData("/api/comments").then((data) => {
    try {
      const comments = data?.comments || JSON.parse(localStorage.getItem("vm_comments") || "[]");
      VM.comments = Array.isArray(comments) ? comments : [];
    } catch (_) { VM.comments = []; }
  });
  return bootComments;
}

function boot() {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  if (typeof ensureLangDock === "function") ensureLangDock();
  if (typeof applyStaticLang === "function") applyStaticLang();
  bind();
  VM.products = mergeCatalog(SITE.products);
  applyLocalSettings();
  VM.trm = readCachedTrm() || null;

  bootCatalog = readStoreData("/api/products").then((data) => {
    window.websiteContent = data?.website;
    VM.hiddenProducts = data?.hiddenProducts || [];
    if (Array.isArray(data?.products)) VM.products = mergeCatalog(data.products);
    if (typeof refreshCampaign === "function") refreshCampaign();
    if (typeof getLang === "function" && getLang() !== "es" && typeof warmProductTranslations === "function") {
      warmProductTranslations(VM.products);
    }
  });
  bootConfig = readStoreData("/api/config").then((config) => {
    if (config) {
      VM.config = Object.assign({ whatsapp: SITE.whatsapp, city: SITE.city }, config);
      if (!VM.config.whatsapp) VM.config.whatsapp = SITE.whatsapp;
      applyLocalSettings();
      if (config.whatsapp) VM.config.whatsapp = config.whatsapp;
      if (config.usdRate) {
        const rate = { usdRate: config.usdRate, date: config.trmDate || "", source: config.trmSource || "TRM" };
        VM.trm = saveCachedTrm(rate) || rate;
      }
      if (typeof refreshCampaign === "function") refreshCampaign();
    }
    if (!config?.usdRate && typeof getCurrency === "function" && getCurrency() === "USD") {
      loadTrm().then(() => render()).catch(() => {});
    }
  });
  bootSession = readStoreData("/api/me").then((data) => {
    VM.user = data?.user || null;
    VM.token = VM.user ? "cookie" : "";
    localStorage.removeItem("vm_token");
    localStorage.removeItem("vm_user");
  });

  if (!location.hash) history.replaceState(null, "", fieldAppLaunch || fieldAppInstalled() ? "#/login" : "#/inicio");
  render();
}

boot();
