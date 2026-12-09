const panelNoticeCount = (kind) => kind === "all" ? VM.notifUnread : VM.notifData?.unreadByType?.[kind];
const panelNoticeBadge = (kind) => panelNoticeCount(kind) ? `<span class="side-badge">${panelNoticeCount(kind)}</span>` : "";

function adminShell(title, body, opts = {}) {
  const tab = VM.parts[1] || "resumen";
  const current = tab === "asesor" || tab === "contacto" ? "whatsapp" : tab === "clave" ? "wompi" : tab;
  const item = (id, label, kind = "") => `<a href="#/panel/${id}"${current === id ? ' class="on" aria-current="page"' : ""}${kind ? ` data-notice-count="${kind}"` : ""}>${label}${panelNoticeBadge(kind)}</a>`;
  const group = (label, links) => `<nav class="panel-nav-group" aria-label="${label}"><p>${label}</p>${links}</nav>`;
  const admin = fieldIsAdmin();
  const management = admin ? group("Administración", item("usuarios", "Usuarios y roles")) : "";
  const notifications = item("notificaciones", "Notificaciones", "all");
  const alerts = admin ? notifications + item("cotizaciones", "Cotizaciones") : "";
  const followUp = group(admin ? "Seguimiento" : "Avisos de operaciones", admin ? alerts : notifications);
  const shop = admin ? group("Tienda web", `${item("resumen", "Resumen")}${item("personalizacion", "Personalización de página web")}${item("inventario", "Inventario")}${item("seguimiento", "Seguimiento")}
    ${item("pedidos", "Pedidos web")}${item("wompi", "Wompi")}${item("whatsapp", "WhatsApp")}`) : "";
  const account = `<div class="panel-account"><div class="panel-account-name"><strong>${esc(VM.user?.name || "Administración")}</strong>
    <small>${esc(FIELD_ROLES[VM.user?.role] || "Equipo")}</small></div>${item("perfil", "Mi perfil")}<a href="#/inicio">Ver la tienda</a>
    <button class="navlink side-foot" data-act="logout">Cerrar sesión</button></div>`;
  const area = current === "usuarios" || current === "perfil" ? "Administración" : FIELD_TABS.includes(current) ? "Operaciones" : "Tienda web";
  const waMode = opts.whatsapp;
  return `
    <div class="admin ${waMode ? "admin-wa" : ""}">
      <aside class="side panel-nav" aria-label="Navegación del panel">
        <a class="panel-brand" href="${fieldPanelHome()}"><img src="assets/logo-white.png" alt="Vinicius Molding"></a>
        <details class="panel-mobile-nav">
          <summary>Menú</summary>
          <div class="panel-mobile-menu">${followUp}${management}${shop}${account}</div>
        </details>
        <div class="panel-primary">${group("Operaciones", item("rutas", "Rutas", "route") + item("clientes", "Clientes") + item("cobros", "Cobros", "cobro"))}</div>
        <div class="panel-desktop-nav">${followUp}${management}${shop}</div>
        <div class="panel-desktop-account">${account}</div>
      </aside>
      <main class="admin-main ${waMode ? "admin-main-wa" : ""}" id="panel-content">
        ${waMode ? body : `
        <div class="admin-top">
          <div class="panel-heading">
            ${opts.back ? `<a class="panel-crumb" href="${esc(opts.back.href)}">← ${esc(opts.back.label)}</a>` : `<p class="panel-eyebrow">${area}</p>`}
            <h1>${esc(title)}</h1>
            ${opts.description ? `<p class="panel-description">${esc(opts.description)}</p>` : ""}
          </div>
          <div class="panel-heading-actions">${alerts ? `<nav class="panel-shortcuts" aria-label="Accesos del panel">${alerts}</nav>` : ""}${opts.actions || ""}</div>
        </div>
        ${body}`}
      </main>
    </div>`;
}

function panelMetrics(items, label) {
  return `<dl class="panel-metrics" aria-label="${esc(label)}">${items.map(({ label, value, detail, tone = "teal" }) =>
    `<div class="panel-metric tone-${esc(tone)}"><dt>${esc(label)}</dt><dd>${esc(value)}</dd>${detail ? `<dd class="panel-metric-detail">${esc(detail)}</dd>` : ""}</div>`).join("")}</dl>`;
}

function panelTraffic(days) {
  const max = Math.max(1, ...days.flatMap((day) => [day.visits, day.sessions]));
  const columns = days.map((day) => `<div class="panel-chart-day" title="${esc(`${day.label} · ${day.visits} vistas · ${day.sessions} personas`)}">
    <div class="panel-chart-bars"><b style="--height:${day.visits / max * 100}%"></b><i style="--height:${day.sessions / max * 100}%"></i></div><span>${esc(day.label)}</span></div>`).join("");
  return `<figure class="panel-card panel-telemetry"><figcaption class="panel-panel-heading"><h3>Tráfico de la tienda</h3><small>Últimos 14 días</small></figcaption>
    <div class="panel-chart-legend"><span>Vistas</span><span>Personas</span></div>
    <div class="panel-chart" aria-hidden="true" style="--chart-columns:${Math.max(1, days.length)}">${columns}</div>
    <details class="panel-disclosure panel-subform"><summary>Ver datos diarios</summary>
    <div class="table-wrap"><table><thead><tr><th scope="col">Fecha</th><th scope="col">Vistas</th><th scope="col">Personas</th></tr></thead>
    <tbody>${days.map((day) => `<tr><th scope="row">${esc(day.label)}</th><td>${esc(day.visits)}</td><td>${esc(day.sessions)}</td></tr>`).join("")}</tbody></table></div></details></figure>`;
}

function viewDashboard(data) {
  const top = data.topProduct;
  return adminShell("Resumen", `<div class="panel-stack">
    ${panelMetrics([
      { label: "Personas hoy", value: data.today.sessions, detail: fieldCount(data.today.visits, "página vista", "páginas vistas") },
      { label: "Personas en 7 días", value: data.week.sessions, detail: fieldCount(data.week.visits, "vista", "vistas"), tone: "gold" },
      { label: "Pedidos web", value: data.orders, detail: `${data.ordersPending} por cobrar · ${money(data.revenue)} aprobados`, tone: "red" },
      { label: "Unidades en inventario", value: data.units, detail: `${money(data.inventoryValue)} en existencia`, tone: "lime" },
    ], "Indicadores de la tienda")}
    <div class="panel-columns">${panelTraffic(data.days)}
      <article class="panel-card">
        <h3>Producto más visto</h3>
        ${top ? `<div class="panel-featured-product"><img src="${esc(productCover(top))}" alt=""><div><strong>${esc(top.name)}</strong>
          <p class="panel-meta">${fieldCount(top.views, "vista acumulada", "vistas acumuladas")}</p></div></div>` : fieldEmpty("Todavía nadie abre una ficha de producto.")}
        <div class="panel-subform"><h3>Stock bajo</h3>
        ${data.lowStock.length ? data.lowStock.map((item) => `<div class="sum-row"><span>${esc(item.name)}</span><strong class="warn">${item.stock} / mín. ${item.minStock}</strong></div>`).join("") : `<p class="panel-meta">El inventario está sobre el mínimo.</p>`}</div>
      </article>
    </div>
    <div class="panel-columns">
      <article class="panel-card">
        <h3>Pedidos recientes</h3>
        ${data.recentOrders.length ? data.recentOrders.map((order) => `<div class="sum-row"><span>${esc(order.reference)} · ${esc(order.name)}</span><span>${money(order.total)}</span></div>`).join("") : fieldEmpty("Todavía no hay pedidos web.")}
        <a class="panel-crumb panel-subform" href="#/panel/pedidos">Ver pedidos web →</a>
      </article>
      <article class="panel-card">
        <h3>Pagos de la tienda</h3>
        <p>${fieldPill(VM.config.wompiReady ? "Wompi conectado" : "Wompi pendiente de configuración", VM.config.wompiReady ? "aprobada" : "propuesta")}</p>
        <a class="panel-crumb" href="#/panel/wompi">Abrir configuración →</a>
      </article>
    </div></div>`, { description: "Consulta pedidos, tráfico y disponibilidad del catálogo en línea." });
}

const MAX_PRODUCT_PHOTOS = 8;

function inventoryPhotoTiles(photos) {
  return photos.map((photo, index) => `
    <li>
      <img src="${esc(photo.small || photo.src)}" alt="" decoding="async">
      <div class="inv-photo-actions">${index === 0 ? '<strong>Portada</strong>' :
        `<button type="button" data-act="inv-photo-cover" data-index="${index}" aria-label="Hacer portada la foto ${index + 1}">Usar de portada</button>`}
        <button type="button" data-act="inv-photo-remove" data-index="${index}" aria-label="Quitar foto ${index + 1}" ${photos.length <= 1 ? "disabled" : ""}>Quitar</button>
      </div>
    </li>`).join("");
}

function inventoryPhotos(product, creating) {
  const photos = creating ? [] : productPhotos(product);
  const preview = photos[0]?.small;
  return `<section class="inv-photo" data-inv-photos="${esc(JSON.stringify(photos))}" aria-label="Fotos del producto">
    <img class="inv-cover" data-inv-cover ${preview ? `src="${esc(preview)}"` : "hidden"} alt="">
    <label class="btn small">Añadir fotos<input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp"></label>
    <p class="fine" data-inv-photo-count aria-live="polite">${photos.length} / ${MAX_PRODUCT_PHOTOS} fotos · JPG, PNG o WebP</p>
    <ul class="inv-photo-list" data-inv-photo-list>${inventoryPhotoTiles(photos)}</ul>
  </section>`;
}

function viewInventory(payload) {
  const pageSize = 8;
  const filters = VM.invFilter || { name: "", line: "", sku: "" };
  const filtered = (payload.products || []).filter((product) => {
    const name = String(product.name || "").toLowerCase();
    const line = String(product.line || "").toLowerCase();
    const sku = String(product.sku || "").toLowerCase();
    return name.includes(String(filters.name || "").toLowerCase())
      && line.includes(String(filters.line || "").toLowerCase())
      && sku.includes(String(filters.sku || "").toLowerCase());
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, Number(VM.invPage || 1)), totalPages);
  VM.invPage = page;
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
  const rows = slice.map((product) => `
    <div class="inv-row" data-name="${esc(product.name)}" data-line="${esc(product.line || "")}" data-sku="${esc(product.sku || "")}">
      <button type="button" class="inv-row-main" data-act="inv-open" data-id="${esc(product.id)}">
        <img src="${esc(productCover(product))}" alt="" loading="lazy" decoding="async">
        <span><strong>${esc(product.name)}</strong><em>${esc(product.line || "")} · ${money(product.price)}</em></span>
        <b>${esc(product.sku || "")}</b>
      </button>
      <div class="inv-row-actions">
        <button type="button" class="btn small ghost" data-act="inv-open" data-id="${esc(product.id)}">Editar</button>
        <button type="button" class="btn small danger" data-act="inv-delete" data-id="${esc(product.id)}" data-name="${esc(product.name)}">Eliminar</button>
      </div>
    </div>`).join("");
  const open = (payload.products || []).find((product) => product.id === VM.invId);
  const creating = VM.invCreating;
  const draft = creating ? (VM.invDraft || {
    name: "", price: 36000, line: "Línea Molding", finish: "", size: "150 g", sku: "",
    category: "molding", summary: "", description: "", ingredients: "", stock: 12, minStock: 6,
    image: "assets/products/cera-brillo.jpg",
  }) : null;
  const editorProduct = open || draft;
  const editor = editorProduct ? `
    <div class="inv-modal">
      <button type="button" class="inv-back" data-act="inv-close" aria-label="Cerrar"></button>
      <form class="inv-card form" data-form="${creating ? "product-create" : "product"}" ${creating ? "" : `data-id="${esc(open.id)}"`}>
        ${inventoryPhotos(editorProduct, creating)}
        <div class="inv-fields">
          <h3 class="inv-form-title">${creating ? "Crear producto" : "Editar producto"}</h3>
          <label>Nombre<input name="name" required value="${esc(editorProduct.name || "")}"></label>
          <label>Precio<input name="price" type="number" min="0" required value="${Number(editorProduct.price || 0)}"></label>
          <label>Línea<input name="line" value="${esc(editorProduct.line || "")}"></label>
          <label>Categoría
            <select name="category">
              ${[["molding","Molding"],["kits","Kits"],["combos","Combos"],["limpieza","Limpieza"],["tratamiento","Tratamiento"],["kids","Kids"],["cuerpo","Cuerpo"]].map(([id, label]) => `<option value="${id}" ${String(editorProduct.category || "") === id ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
          <label>Acabado<input name="finish" value="${esc(editorProduct.finish || "")}"></label>
          <label>Contenido<input name="size" value="${esc(editorProduct.size || "")}"></label>
          <label>Referencia<input name="sku" value="${esc(editorProduct.sku || "")}"></label>
          <label>Stock<input name="stock" type="number" min="0" value="${Number(editorProduct.stock || 0)}"></label>
          <label>Mínimo<input name="minStock" type="number" min="0" value="${Number(editorProduct.minStock || 6)}"></label>
          <label class="wide">Frase<input name="summary" value="${esc(editorProduct.summary || "")}"></label>
          <label class="wide">Descripción<textarea name="description" rows="3">${esc(editorProduct.description || "")}</textarea></label>
          <label class="wide">Contiene<input name="ingredients" value="${esc(Array.isArray(editorProduct.ingredients) ? editorProduct.ingredients.join(" · ") : (editorProduct.ingredients || ""))}"></label>
          <div class="inv-actions">
            <button class="btn ghost" type="button" data-act="inv-close">Cerrar</button>
            ${creating ? "" : `<button class="btn danger" type="button" data-act="inv-delete" data-id="${esc(open.id)}" data-name="${esc(open.name)}">Eliminar</button>`}
            <button class="btn" type="submit">${creating ? "Crear" : "Guardar"}</button>
          </div>
        </div>
      </form>
    </div>` : "";
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
  return adminShell("Inventario", `<section class="panel-card">
    <div class="inv-toolbar">
      <div class="inv-tools">
        <input data-inv-filter="name" value="${esc(filters.name || "")}" placeholder="Buscar por nombre" aria-label="Buscar por nombre">
        <input data-inv-filter="line" value="${esc(filters.line || "")}" placeholder="Línea" aria-label="Buscar por línea">
        <input data-inv-filter="sku" value="${esc(filters.sku || "")}" placeholder="Referencia" aria-label="Buscar por referencia">
      </div>
      <button type="button" class="btn" data-act="inv-create">+ Crear producto</button>
    </div>
    <div class="inv-list">${rows || ""}</div>
    <p class="empty" id="inv-empty" ${filtered.length ? "hidden" : ""}>Ningún producto coincide.</p>
    <div class="inv-pager" ${filtered.length ? "" : "hidden"}>
      <button type="button" class="btn ghost small" data-act="inv-page" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Anterior</button>
      <div class="inv-pages">
        ${pages.map((n) => `<button type="button" class="inv-page-btn ${n === page ? "on" : ""}" data-act="inv-page" data-page="${n}">${n}</button>`).join("")}
      </div>
      <button type="button" class="btn ghost small" data-act="inv-page" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>Siguiente</button>
      <span class="fine">${filtered.length} producto${filtered.length === 1 ? "" : "s"} · pág. ${page}/${totalPages}</span>
    </div>
    </section>${editor}`, { description: "Busca referencias y actualiza los precios o las existencias de la tienda." });
}

function viewTracking(payload) {
  const data = payload.metrics;
  const topMax = Math.max(1, ...data.topAll.map((item) => item.views));
  return adminShell("Seguimiento", `<div class="panel-stack">
    ${panelMetrics([
      { label: "Personas hoy", value: data.today.sessions },
      { label: "Páginas vistas hoy", value: data.today.visits, tone: "gold" },
      { label: "Personas en 7 días", value: data.week.sessions, tone: "red" },
      { label: "Vistas por dispositivo", value: Object.values(data.devices).reduce((a, b) => a + b, 0), detail: Object.entries(data.devices).map(([key, value]) => `${key} ${value}`).join(" · "), tone: "lime" },
    ], "Indicadores de tráfico")}
    <div class="panel-columns">${panelTraffic(data.days)}
      <article class="panel-card">
        <h3>Páginas más vistas</h3>
        ${data.pages.length ? data.pages.map((page) => `<div class="sum-row"><span>${esc(page.path)}</span><strong>${page.views}</strong></div>`).join("") : `<p class="empty">Aún no hay navegación registrada.</p>`}
      </article>
    </div>
    <article class="panel-card">
      <h3>Producto más visto</h3>
      ${data.topAll.filter((item) => item.views > 0).map((item) => `
        <div class="sum-row" style="align-items:center">
          <span style="display:flex;gap:10px;align-items:center"><img src="${esc(productCover(item))}" alt="" style="width:64px;height:42px;object-fit:cover;border-radius:8px">${esc(item.name)}</span>
          <span style="flex:1;height:8px;background:#222;border-radius:99px;margin:0 12px;overflow:hidden"><b style="display:block;height:100%;width:${(item.views / topMax) * 100}%;background:var(--red)"></b></span>
          <strong>${item.views}</strong>
        </div>`).join("") || `<p class="empty">Cuando alguien abra un producto, aparecerá aquí.</p>`}
    </article>
    <article class="panel-card">
      <h3>Actividad reciente</h3>
      ${(payload.events || []).slice(0, 20).map((event) => `
        <div class="sum-row">
          <span>${esc(event.at.replace("T", " "))} · ${esc(event.device)} · ${esc(event.path)}</span>
          <span>${esc(event.productName || "")}</span>
        </div>`).join("") || `<p class="empty">Sin eventos.</p>`}
    </article></div>`, { description: "Revisa el tráfico y las páginas más consultadas de la tienda." });
}

function viewContact() {
  const phone = VM.config.whatsapp || "";
  return adminShell("Contacto", `
    <form class="form panel-card" data-form="contact" style="max-width:460px">
      <p class="fine">El número al que escriben los clientes.</p>
      <label>Celular<input name="phone" inputmode="tel" required value="${esc(phone)}" placeholder="573235835137"></label>
      <button class="btn" type="submit">Guardar número</button>
    </form>`);
}

function waTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
}

function viewVincularWhatsapp(data) {
  const info = data || {};
  const qrUrl = "/api/whatsapp/qr?mode=session&t=" + Date.now();
  const ready = Boolean(info.sessionReady);
  const statusLabel = ready
    ? "Vinculado"
    : (info.sessionStatus === "qr" || info.hasQr ? "Escanea el código" : "Preparando QR…");
  return `
    <section class="wa-app">
      <div class="wa-link">
        <div class="wa-link-copy">
          <h2>Vincula WhatsApp</h2>
          <ol>
            <li>Abre WhatsApp en tu celular</li>
            <li>Menú · <b>Dispositivos vinculados</b> · Vincular un dispositivo</li>
            <li>Escanea este código</li>
          </ol>
          <p class="wa-link-note">Estado: <b>${esc(statusLabel)}</b>${info.bridgeError ? " · " + esc(info.bridgeError) : ""}</p>
        </div>
        <div class="wa-link-qr">
          <div class="wa-qr-frame" id="wa-qr" data-wa-qr="" data-wa-qr-img="${esc(qrUrl)}" data-wa-session="1"></div>
          <p>${ready ? "Sesión conectada" : "QR de dispositivos vinculados"}</p>
        </div>
      </div>
    </section>`;
}

function waPersonName(person) {
  const name = (person.name || "").trim();
  if (name && !/^\+?[\d\s()-]+$|^\d+@lid$/i.test(name)) return name;
  const phone = person.phone || (/^\+?[\d\s()-]+$/.test(name) ? name : "");
  return phone ? "+" + phone.replace(/^\+/, "") : "Contacto de WhatsApp";
}

function waAvatar(person, account, eager = false) {
  const words = waPersonName(person).match(/\p{L}+/gu) || [];
  const initials = words.slice(0, 2).map(word => Array.from(word)[0].toUpperCase()).join("") || "?";
  const hasPhoto = account && /^\d{5,20}@(s\.whatsapp\.net|lid)$/.test(person.jid || "");
  const photo = hasPhoto ? apiUrl("/api/admin/whatsapp/profile-photo?" + new URLSearchParams({ account, jid: person.jid })) : "";
  return `<span class="wa-avatar" aria-hidden="true"><span>${esc(initials)}</span>${photo ?
    `<img data-wa-avatar src="${esc(photo)}" alt="" decoding="async" loading="${eager ? "eager" : "lazy"}">` : ""}</span>`;
}

function waBotSwitch(label, action, checked, chat) {
  return `<label class="wa-toggle">
    <input type="checkbox" role="switch" aria-label="${label}" data-act="${action}" ${chat ? `data-id="${esc(chat.id)}" data-jid="${esc(chat.jid || "")}"` : ""} ${checked ? "checked" : ""}>
    <span class="wa-switch-track" aria-hidden="true"></span>
    <span class="wa-switch-label" aria-hidden="true">${label}<span class="wa-switch-on">Activo</span><span class="wa-switch-off">En pausa</span></span>
  </label>`;
}

function waConversationStatus(data, chat) {
  if (chat.needsAdvisor) return "Espera atención del equipo";
  if (data.autoReply === false) return "Bot general en pausa";
  return chat.autoReply === false ? "Atención manual" : "Bot activo";
}

function viewWhatsapp(payload) {
  const data = payload || VM.waData || {};
  const tab = ["contactos", "envios"].includes(VM.parts[2]) ? VM.parts[2] : "chats";
  const phone = data.phone || VM.config.whatsapp || SITE.whatsapp || "573235835137";
  const chats = data.chats || [];
  const byJid = new Map(chats.map(chat => [chat.jid, chat]));
  const byPhone = new Map(chats.filter(chat => chat.phone).map(chat => [chat.phone, chat]));
  const directory = (data.contacts || []).map(person => byJid.get(person.jid) || byPhone.get(person.phone) ||
    { ...person, id: person.phone || person.jid, messages: [] }).sort((a, b) => waPersonName(a).localeCompare(waPersonName(b), "es"));
  const listRows = tab === "contactos" ? directory : chats;
  const active = [...chats, ...directory].find(chat => chat.id === VM.waChatId) ||
    (tab === "chats" && !fieldAppMobile() && !matchMedia("(max-width: 760px)").matches ? chats[0] : null);
  const search = VM.waSearch || "";
  const openUrl = data.openUrl || ("https://api.whatsapp.com/send/?phone=" + phone + "&text=&type=phone_number&app_absent=0");
  const qrUrl = "/api/whatsapp/qr?mode=session&t=" + Date.now();
  const sessionReady = Boolean(data.sessionReady);
  const linked = Boolean(sessionReady || data.ready);
  const list = listRows.map((chat) => {
    const last = (chat.messages || [])[(chat.messages || []).length - 1];
    const keywords = waSearchKey([chat.name, chat.phone, chat.jid].filter(Boolean).join(" "));
    return `
      <button type="button" class="wa-chat-item ${chat.id === active?.id ? "on" : ""}" data-act="wa-open" data-id="${esc(chat.id)}"
        data-wa-jid="${esc(chat.jid || "")}" data-wa-chat-option="${esc(keywords)}" ${keywords.includes(waSearchKey(search)) ? "" : "hidden"}>
        ${waAvatar(chat, data.account)}
        <span class="wa-chat-meta">
          <strong>${esc(waPersonName(chat))}</strong>
          <em>${esc((last && last.text) || (chat.phone ? "+" + chat.phone : "Abrir conversación"))}</em>
        </span>
        <small>${esc(waTime(chat.updatedAt))}</small>
      </button>`;
  }).join("");

  const dayFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
  let previousDay;
  const messages = ((active && active.messages) || []).map((msg) => {
    const url = msg.kind && data.account ? apiUrl("/api/admin/whatsapp/message-media?" +
      new URLSearchParams({ id: msg.id, jid: active.jid, account: data.account })) : "";
    const delivery = { pending: "Sin confirmar por WhatsApp", failed: "No enviado", sent: "Aceptado por WhatsApp",
      delivered: "Entregado", read: "Leído" }[msg.delivery] || "";
    const day = Number.isFinite(Date.parse(msg.at)) ? dayFormat.format(new Date(msg.at)) : "";
    const separator = day && day !== previousDay ? `<div class="wa-thread-day">${esc(day)}</div>` : "";
    previousDay = day;
    return `${separator}
    <div class="wa-bubble ${msg.from === "out" ? "out" : "in"}">
      ${url && msg.kind === "image" ? `<img src="${esc(url)}" alt="Imagen adjunta" loading="lazy">` : ""}
      ${url && msg.kind === "video" ? `<video controls preload="none" src="${esc(url)}"></video>` : ""}
      ${url && msg.kind === "audio" ? `<audio controls preload="none" src="${esc(url)}"></audio>` : ""}
      <p>${esc(msg.text)}</p>
      <span>${esc(waTime(msg.at))}${msg.bot ? " · bot" : ""}${delivery ? " · " + esc(delivery) : ""}</span>
    </div>`;
  }).join("");

  const statusLabel = sessionReady
    ? "Vinculado"
    : (data.sessionStatus === "qr" || data.hasQr ? "Escanea el código" : "Preparando QR…");
  const linkScreen = fieldAppMobile() ? '<p class="panel-card">Vincula la cuenta de WhatsApp desde un computador para ver los chats aquí.</p>' : `
    <div class="wa-link">
      <div class="wa-link-copy">
        <h2>Vincula WhatsApp</h2>
        <ol>
          <li>Abre WhatsApp en tu celular</li>
          <li>Menú · <b>Dispositivos vinculados</b> · Vincular un dispositivo</li>
          <li>Escanea este código (no uses la cámara normal)</li>
          <li>Cuando conecte, el bot Vinicius responde con el catálogo</li>
        </ol>
        <p class="wa-link-note">Estado: <b>${esc(statusLabel)}</b>${data.bridgeError ? " · " + esc(data.bridgeError) : ""}</p>
      </div>
      <div class="wa-link-qr">
        <div class="wa-qr-frame" id="wa-qr" data-wa-qr="" data-wa-qr-img="${esc(qrUrl)}" data-wa-session="1"></div>
        <p>${sessionReady ? "Conectado · +" + esc(phone) : "QR de dispositivos vinculados"}</p>
        <button type="button" class="wa-open-btn" data-act="wa-linked"${sessionReady ? "" : " disabled"}>Continuar al chat</button>
        <button type="button" class="wa-ghost-btn" data-act="wa-logout">Desvincular</button>
      </div>
    </div>`;

  const chatScreen = `
    <div class="wa-shell${active ? " wa-conversation-open" : ""}">
      <aside class="wa-sidebar">
        <header class="wa-side-head">
          <div>
            <strong>${tab === "contactos" ? "Contactos" : "Conversaciones"}</strong>
            <em>${sessionReady ? "Sesión vinculada" : (data.ready ? "API conectada" : "Sin vincular")}</em>
          </div>
          ${fieldAppMobile() ? "" : `<div class="wa-head-actions">${waBotSwitch("Bot general", "wa-auto-global", data.autoReply !== false)}
          <button type="button" class="wa-icon-btn" data-act="wa-settings" aria-label="Configuración de WhatsApp" title="Configuración">⚙</button></div>`}
        </header>
        <div class="wa-search"><input type="search" data-wa-chat-search aria-label="Buscar" placeholder="Buscar por nombre o número" value="${esc(search)}"></div>
        <div class="wa-chat-list">${list || `<div class="wa-empty-side">${tab === "contactos" ? "Los contactos guardados aparecerán cuando WhatsApp sincronice la agenda." : "Las conversaciones de la cuenta vinculada aparecerán aquí."}</div>`}</div>
      </aside>
      <section class="wa-stage">
        ${active ? `
          <header class="wa-conv-head">
            <button type="button" class="wa-chat-back" data-act="wa-chat-back" aria-label="Volver a conversaciones">←</button>
            ${waAvatar(active, data.account, true)}
            <div class="wa-conv-contact">
              <strong>${esc(waPersonName(active))}</strong>
              <em data-wa-conversation-status>${esc(waConversationStatus(data, active))}</em>
            </div>
            ${!fieldAppMobile() && /^\d{5,20}(?:@(s\.whatsapp\.net|lid))?$/.test(active.id) ?
              waBotSwitch("Bot de este chat", "wa-chat-auto", active.autoReply !== false, active) : ""}
          </header>
          <div class="wa-thread" id="wa-thread" data-chat="${esc(active.id)}" tabindex="0" aria-label="Mensajes">${messages}</div>
          <form class="wa-composer" data-form="wa-send" data-wa-compose>
            <input type="hidden" name="to" value="${esc(active.id)}">
            <input type="hidden" name="jid" value="${esc(active.jid || "")}">
            <input type="hidden" name="account" value="${esc(data.account || "")}">
            ${data.account ? '<label class="wa-attach"><input type="file" aria-label="Adjuntar fotos o videos" name="attachments" accept=".jpg,.jpeg,.png,.mp4" multiple><span aria-hidden="true">+</span><span data-wa-attachment-label>Adjuntar</span></label>' : ""}
            <input name="text" aria-label="Mensaje" placeholder="Escribe un mensaje" autocomplete="off" maxlength="3500">
            <button type="submit" aria-label="Enviar">Enviar <span aria-hidden="true">↗</span></button>
            <output data-campaign-media-progress role="status"></output>
          </form>` : `
          <div class="wa-empty-main">
            <div class="wa-empty-card">
              <h3>Vinicius Molding</h3>
              <p>Selecciona una conversación o busca un contacto para empezar.</p>
            </div>
          </div>`}
      </section>
    </div>`;

  const shopAnswers = [
    ["shipping", "Envíos y cobertura"], ["payments", "Medios de pago"], ["hours", "Horarios"],
    ["warranty", "Garantías y devoluciones"], ["wholesale", "Compras al por mayor"],
  ];
  const settings = `
    <form class="wa-api-form" data-form="wa-api" ${VM.waSettings ? "" : "hidden"}>
      <h3>WhatsApp</h3>
      <p class="fine">Número vinculado: <b>+${esc(phone || "—")}</b>. Se toma del WhatsApp que escanees; no se edita a mano.</p>
      <input type="hidden" name="phone" value="${esc(phone)}">
      <label>Token permanente (Cloud API opcional)<input name="token" value="${data.hasToken ? "********" : ""}" placeholder="EAAG..." autocomplete="off"></label>
      <label>Phone number ID<input name="phoneNumberId" value="${esc(data.phoneNumberId || "")}" placeholder="ID de Meta"></label>
      <label>Verify token<input name="verifyToken" value="${esc(data.verifyToken || "vinicius-wa")}"></label>
      <label class="wa-check"><input type="checkbox" name="autoReply" value="1" ${data.autoReply !== false ? "checked" : ""}> Seguir respondiendo automáticamente (bot Vinicius)</label>
      <p class="fine">Si lo apagas, el bot deja de contestar y solo respondes tú desde el panel.</p>
      <details>
        <summary>Respuestas de la tienda</summary>
        <p class="fine">Escribe información pública que el bot pueda compartir con clientes.</p>
        ${shopAnswers.map(([key, label]) => `<label>${label}<textarea name="shop-${key}" rows="2" maxlength="500">${esc(data.shopAnswers?.[key] || "")}</textarea></label>`).join("")}
      </details>
      <p class="fine">Webhook Meta: <code>${esc(data.webhookUrl || "")}</code></p>
      <div class="wa-api-actions">
        <button class="btn" type="submit">Guardar</button>
        <button class="btn ghost" type="button" data-act="wa-settings">Cerrar</button>
        <button class="btn danger" type="button" data-act="wa-logout">Desvincular WhatsApp</button>
      </div>
    </form>`;

  return adminShell("WhatsApp", `
    <div class="wa-app">
      <nav class="wa-workspace-nav" aria-label="WhatsApp">
        ${[["chats", "Chats"], ["contactos", "Contactos"], ["envios", "Envíos"]]
          .filter(([key]) => key !== "envios" || !fieldAppMobile())
          .map(([key, label]) => `<a href="#/panel/whatsapp${key === "chats" ? "" : "/" + key}" ${key === tab ? 'aria-current="page"' : ""}>${label}</a>`).join("")}
        ${linked && !VM.waShowQr && data.account ?
          '<button type="button" class="btn ghost wa-status-launch" data-wa-status-open>Publicar estado</button>' : ""}
      </nav>
      ${linked && !VM.waShowQr ? (tab === "envios" ? whatsappCampaigns(VM.waCampaigns, data) : chatScreen) : linkScreen}
      ${settings}
      ${linked && !VM.waShowQr && data.account ? whatsappStatusComposer(data.account) : ""}
    </div>`, { whatsapp: true });
}

const quoteChannel = quote => quote.source === "web" ? "Página web" : "WhatsApp";

function viewWhatsappQuotes(data) {
  const quote = data.quote;
  const phone = quote?.phone || "";
  const contact = /^\d{10,13}$/.test(phone) ? "https://wa.me/" + phone : "";
  if (quote) {
    const pdf = apiUrl("/api/staff/quotes?" + new URLSearchParams({ ref: quote.id, pdf: "1" }));
    return adminShell(quote.id, `<section class="panel-card"><h2>${esc(quote.name || "Cliente de WhatsApp")}</h2>
      <p class="panel-meta">${quoteChannel(quote)} · ${fieldDate(quote.at)}${quote.city ? " · " + esc(quote.city) : ""}${phone ? " · +" + esc(phone) : ""}</p>
      <div class="table-wrap"><table class="panel-order-table"><thead><tr><th>Producto</th><th>Cantidad</th><th>Unitario</th><th>Subtotal</th></tr></thead>
      <tbody>${quote.cart.map(row => `<tr><td data-label="Producto">${esc(row.name)}</td><td data-label="Cantidad">${row.qty}</td>
        <td data-label="Unitario">${money(row.price)}</td><td data-label="Subtotal">${money(row.qty * row.price)}</td></tr>`).join("")}
      <tr><th colspan="3">Total</th><td>${money(quote.total)}</td></tr></tbody></table></div>
      <div class="panel-form-actions"><a class="btn" href="${esc(pdf)}" download>Descargar PDF</a>
      ${contact ? `<a class="btn ghost" href="${esc(contact)}" target="_blank" rel="noopener">Contactar al cliente</a>` : ""}</div>
    </section>`, { back: { href: "#/panel/cotizaciones", label: "Cotizaciones" } });
  }
  return adminShell("Cotizaciones", `<section class="panel-card"><div class="panel-list">
    ${(data.quotes || []).map(inboxQuote).join("") ||
      fieldEmpty("Las cotizaciones confirmadas aparecerán aquí.")}</div></section>`);
}

let inboxTab = "alerts";
let inboxPage = 0;

function inboxQuote(quote) {
  const id = esc(quote.id);
  return `<article class="panel-row inbox-row ${quote.read ? "" : "inbox-unread"}">
    <a class="panel-row-main" href="#/panel/cotizaciones/${id}"><strong>${id} · ${esc(quote.name || quote.phone || "Cliente")}</strong>
      <small>${quoteChannel(quote)} · ${money(quote.total)} · ${fieldDate(quote.at)}${quote.read ? "" : " · Sin leer"}</small></a>
    <div class="inbox-actions">
      ${quote.read ? "" : `<button type="button" class="btn ghost small" data-act="notif-quote-read" data-id="${id}">Marcar leída</button>`}
      <button type="button" class="btn ghost small" data-act="notif-quote-remove" data-id="${id}">Quitar de la lista</button>
    </div></article>`;
}

function viewNotifications(payload) {
  const admin = fieldIsAdmin();
  const data = payload || VM.notifData || {};
  const notes = data.notifications || [];
  const quotes = data.quotes || [];
  const inQuotes = admin && inboxTab === "quotes";
  const advisorTabs = [["alerts", "Todos"], ["route", "Rutas"], ["cobro", "Cobros"], ["customer", "Clientes"]];
  const currentFilter = advisorTabs.some(([id]) => id === inboxTab) ? inboxTab : "alerts";
  const rows = inQuotes ? quotes : !admin && currentFilter !== "alerts" ? notes.filter(note => note.type === currentFilter) : notes;
  const pageSize = 6;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  inboxPage = Math.min(inboxPage, pages - 1);
  const visible = rows.slice(inboxPage * pageSize, (inboxPage + 1) * pageSize);
  const list = inQuotes ? visible.map(inboxQuote).join("") : visible.map(note => `
    <article class="panel-row inbox-row ${note.read ? "" : "inbox-unread"}">
      <div class="panel-row-main">
        <strong>${esc(note.title || "Aviso")}</strong>
        <span>${esc(note.body || "")}</span>
        <small>${fieldDate(note.at)}${note.read ? "" : " · Sin leer"}</small>
      </div>
      <div class="inbox-actions">
          <button type="button" class="btn ghost small" data-act="notif-open" data-id="${esc(note.id)}"
          data-href="${esc(note.href || "#/panel/notificaciones")}">Abrir</button>
          ${note.paymentHref ? `<button type="button" class="btn small" data-act="notif-open" data-id="${esc(note.id)}"
            data-href="${esc(note.paymentHref)}">Registrar pago</button>` : ""}
          ${note.read ? "" : `<button type="button" class="btn ghost small" data-act="notif-read" data-id="${esc(note.id)}">Marcar leída</button>`}
          <button type="button" class="btn ghost small" data-act="notif-remove" data-id="${esc(note.id)}">Eliminar</button>
      </div>
    </article>`).join("");
  return adminShell(admin ? "Notificaciones" : "Avisos de operaciones", `<div class="panel-stack"><section class="panel-card panel-inbox">
    <header class="panel-panel-heading">
      ${admin ? `<div class="inbox-actions" aria-label="Listas de seguimiento">
        <button class="btn ghost" data-act="notif-tab" data-tab="alerts" aria-pressed="${!inQuotes}">Alertas · ${Number(data.unread || 0)} sin leer</button>
        <button class="btn ghost" data-act="notif-tab" data-tab="quotes" aria-pressed="${inQuotes}">Cotizaciones recientes</button>
      </div>` : `<div class="inbox-actions" aria-label="Filtrar avisos por actividad">
        ${advisorTabs.map(([id, label]) => `<button type="button" class="btn ghost small" data-act="notif-tab" data-tab="${id}" aria-pressed="${currentFilter === id}">${label}${panelNoticeBadge(id === "alerts" ? "all" : id)}</button>`).join("")}
      </div>`}
      ${!inQuotes && data.unread ? '<button type="button" class="btn ghost small" data-act="notif-read-all">Marcar todas como leídas</button>' : ""}
    </header>
    <div class="panel-list" aria-label="${inQuotes ? "Cotizaciones recientes" : "Alertas"}">
      ${list || fieldEmpty(inQuotes ? "Sin cotizaciones recientes." : "Sin notificaciones.")}
    </div>
    ${pages > 1 ? `<div class="inbox-actions inbox-pages">
      <button type="button" class="btn ghost small" data-act="notif-page" data-page="${inboxPage - 1}" ${inboxPage === 0 ? "disabled" : ""}>Anterior</button>
      <small>${inboxPage + 1} de ${pages}</small>
      <button type="button" class="btn ghost small" data-act="notif-page" data-page="${inboxPage + 1}" ${inboxPage + 1 >= pages ? "disabled" : ""}>Siguiente</button>
    </div>` : ""}
    </section>${fieldPushControl()}</div>`, admin ? {} : { back: { href: "#/panel/rutas", label: "Rutas" } });
}

function viewWompi() {
  const wompi = VM.config.wompi || {};
  return adminShell("Wompi", `<div class="panel-columns"><section class="panel-card">
    <header class="panel-panel-heading"><h2>Llaves de la pasarela</h2></header>
    <form class="form" data-form="wompi">
      <label>Llave pública<input name="publicKey" required value="${esc(wompi.publicKey || "")}" autocomplete="off"></label>
      <label>Secreto de integridad<input name="integritySecret" type="password" required value="${esc(wompi.integritySecret || "")}" autocomplete="off"></label>
      <label>Secreto de eventos<input name="eventsSecret" type="password" value="${esc(wompi.eventsSecret || "")}" autocomplete="off"></label>
      <div class="panel-form-actions"><button class="btn" type="submit">Guardar Wompi</button></div>
    </form></section><section class="panel-card"><header class="panel-panel-heading"><h2>Estado</h2></header>
      ${fieldPill(VM.config.wompiReady ? "Conectado" : "Pendiente de configuración", VM.config.wompiReady ? "aprobada" : "propuesta")}
      <p class="panel-meta">URL para eventos</p><code class="panel-value">${esc(VM.config.webhookUrl || "/api/wompi/events")}</code></section></div>`);
}

function viewOrders(orders) {
  const rows = orders.map((order) => `
    <tr>
      <td data-label="Fecha">${esc((order.at || "").replace("T", " "))}</td>
      <td data-label="Referencia"><strong>${esc(order.reference)}</strong><div class="fine">${esc(order.customer?.name || "")} · ${esc(order.customer?.phone || "")}</div></td>
      <td data-label="Detalle">${(order.items || []).map((item) => `${item.qty} ${esc(item.name)}`).join("<br>")}</td>
      <td data-label="Total">${money(order.total)}</td>
      <td data-label="Estado"><span class="status ${esc(order.status)}">${esc(statusLabel(order.status))}</span>${order.simulated ? `<div class="fine">Simulado</div>` : ""}${order.transactionId ? `<div class="fine">${esc(order.transactionId)}</div>` : ""}</td>
    </tr>`).join("");
  return adminShell("Pedidos web", `
    <article class="panel-card"><header class="panel-panel-heading"><h2>Historial de la tienda</h2><small>${orders.length} ${orders.length === 1 ? "pedido" : "pedidos"}</small></header>
      ${orders.length ? `<div class="table-wrap panel-order-table">
        <table>
          <thead><tr><th>Fecha</th><th>Referencia</th><th>Detalle</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>` : fieldEmpty("Todavía no hay pedidos web.")}
    </article>`);
}
