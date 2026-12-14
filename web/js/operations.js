const FIELD_API = "/api/operations";
const FIELD_TABS = ["rutas", "clientes", "cobros", "usuarios", "perfil"];
const FIELD_ROLES = { admin: "Administrador", asesor: "Asesor comercial" };
const FIELD_STATES = { propuesta: "Por revisar", observada: "Con observaciones", aprobada: "Aprobada", en_curso: "En curso", finalizada: "Finalizada" };
const FIELD_ACTIONS = {
  proponer: "Propuso la ruta", aprobar: "Aprobó la ruta", observar: "Dejó observaciones", reenviar: "Reenvió la propuesta",
  "agregar-parada": "Agregó una parada", "marcar-parada": "Registró una parada", "registrar-valor-parada": "Registró el valor de una parada",
  iniciar: "Inició la ruta", llegada: "Registró la llegada", entrega: "Confirmó una entrega",
  salida: "Registró la salida", finalizar: "Finalizó la ruta",
};
const FIELD_ZONES = ["Norte", "Sur", "Oriente", "Occidente"];
const FIELD_DEPARTMENTS = [
  "Amazonas", "Antioquia", "Arauca", "Atlántico", "Bogotá, D. C.", "Bolívar", "Boyacá", "Caldas",
  "Caquetá", "Casanare", "Cauca", "Cesar", "Chocó", "Córdoba", "Cundinamarca", "Guainía", "Guaviare",
  "Huila", "La Guajira", "Magdalena", "Meta", "Nariño", "Norte de Santander", "Putumayo", "Quindío",
  "Risaralda", "San Andrés, Providencia y Santa Catalina", "Santander", "Sucre", "Tolima", "Valle del Cauca",
  "Vaupés", "Vichada",
];
const FIELD_DOCUMENTS = {
  CC: "Cédula de ciudadanía", CE: "Cédula de extranjería", NIT: "NIT", TI: "Tarjeta de identidad",
  TE: "Tarjeta de extranjería", PEP: "Permiso especial de permanencia", PPT: "Permiso por protección temporal",
  PASAPORTE: "Pasaporte", DE: "Documento de identificación extranjero",
};
const fieldDateTime = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" });
const fieldDate = (iso) => fieldDateTime.format(new Date(iso));
const fieldToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Bogota" });
const fieldMoney = (amount) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(amount);
const fieldEndpoint = (part, id) => `${FIELD_API}/${part}/${encodeURIComponent(id)}`;
const fieldIsAdmin = () => VM.user?.role === "admin";
const fieldOption = (value, label, selected = "") => `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`;
const fieldLink = (tab, id) => `#/panel/${tab}/${encodeURIComponent(id)}`;
const fieldCount = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;
let fieldCustomerQuery = new URLSearchParams();
const fieldSelectedCustomers = new Set();
const fieldHasCustomerFilter = () => Boolean(fieldCustomerQuery.get("q")?.trim() || fieldCustomerQuery.get("type"));

function fieldDuration(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

function fieldCreateButton(id, label) {
  return `<button type="button" class="btn" data-panel-open="${id}" aria-expanded="false" aria-controls="${id}">${label}</button>`;
}

function fieldCreatePanel(id, title, body) {
  return `<section class="panel-card panel-create" id="${id}" aria-label="${title}" hidden>
    <header class="panel-panel-heading"><h2>${title}</h2><button class="btn ghost" type="button" data-panel-close="${id}">Cancelar</button></header>${body}</section>`;
}

function fieldPill(label, state = "") {
  return `<span class="panel-pill state-${esc(state)}">${esc(label)}</span>`;
}

function fieldEmpty(message) {
  return `<p class="panel-empty">${esc(message)}</p>`;
}

function fieldUsers(users) {
  const editor = (user = {}) => `<form class="form field-form" data-form="field-user" data-id="${esc(user.id)}">
    <label>Nombre<input name="name" value="${esc(user.name)}" maxlength="80" required></label>
    <label>Usuario<input name="username" value="${esc(user.username)}" ${user.id ? "readonly" : "required minlength='3' maxlength='40'"} autocomplete="off"></label>
    <label>Rol<select name="role" ${user.id === VM.user.id ? "disabled" : ""} required>${Object.entries(FIELD_ROLES).map(([id, label]) => fieldOption(id, label, user.role || "asesor")).join("")}</select></label>
    ${user.id && user.id !== VM.user.id ? `<label>Acceso<select name="active">${fieldOption("true", "Activo", String(user.active))}${fieldOption("false", "Desactivado", String(user.active))}</select></label>` : ""}
    ${user.id === VM.user.id ? "" : `<label>${user.id ? "Nueva clave (opcional)" : "Clave inicial"}<input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="128" ${user.id ? "" : "required"}></label>`}
    <button class="btn" type="submit">${user.id ? "Guardar usuario" : "Crear usuario"}</button>
  </form>`;
  const list = users.map((user) => `<details class="field-record panel-disclosure"><summary class="panel-record-summary">
    <span class="panel-record-title"><strong>${esc(user.name)}</strong><small>@${esc(user.username)} · ${esc(FIELD_ROLES[user.role])}</small></span>
    ${fieldPill(user.active ? "Activo" : "Desactivado", user.active ? "finalizada" : "")}</summary>${editor(user)}</details>`).join("");
  return adminShell("Usuarios y roles", `${fieldCreatePanel("new-user", "Nuevo usuario", editor())}
    <section class="panel-card"><header class="panel-panel-heading"><h2>Equipo</h2><small>${fieldCount(users.filter((user) => user.active).length, "cuenta activa", "cuentas activas")} · ${users.length} en total</small></header>
      <div class="panel-list panel-record-list">${list}</div></section>`, {
    description: "Gestiona el acceso del equipo y los permisos de cada cuenta.",
    actions: fieldCreateButton("new-user", "Crear usuario"),
  });
}

function fieldProfile() {
  return adminShell("Mi perfil", `<div class="panel-columns"><section class="panel-card"><header class="panel-panel-heading"><h2>${esc(VM.user.name)}</h2></header>
    <dl class="field-facts"><div><dt>Usuario</dt><dd>${esc(VM.user.username)}</dd></div><div><dt>Rol</dt><dd>${esc(FIELD_ROLES[VM.user.role])}</dd></div></dl>${fieldPushControl()}</section>
    <section class="panel-card"><header class="panel-panel-heading"><h2>Cambiar clave</h2></header>
      <form class="form" data-form="field-password"><label>Clave actual<input type="password" name="current" autocomplete="current-password" required></label>
      <label>Nueva clave<input type="password" name="next" autocomplete="new-password" minlength="10" maxlength="128" aria-describedby="panel-new-password" required></label>
      <small class="panel-meta" id="panel-new-password">Usa al menos 10 caracteres.</small>
      <div class="panel-form-actions"><button type="submit" class="btn">Guardar nueva clave</button></div></form></section></div>`);
}

function fieldLocationLabel(location) {
  return [location.locality || location.city, location.department, location.zone].filter(Boolean).join(" · ");
}

function fieldLocationKind(location) {
  return location.kind === "pueblo" ? "pueblo" : location.zone ? "ciudad-zona" : "ciudad";
}

function fieldLocationInputs(location = {}, { kindName = "localityKind", cityName = "city" } = {}) {
  const kind = fieldLocationKind(location);
  const zoned = kind === "ciudad-zona";
  const departments = [...new Set([...FIELD_DEPARTMENTS, location.department].filter(Boolean))];
  const zones = [...new Set([...FIELD_ZONES, location.zone].filter(Boolean))];
  return `<label>Departamento<select name="department" required><option value="">Selecciona departamento</option>
      ${departments.map((department) => fieldOption(department, department, location.department)).join("")}</select></label>
    <label>Ciudad o municipio<input name="${cityName}" value="${esc(location[cityName])}" maxlength="100" required></label>
    <label>Tipo de población<select name="${kindName}" data-location-kind>
      ${fieldOption("ciudad", "Ciudad", kind)}${fieldOption("pueblo", "Municipio", kind)}${fieldOption("ciudad-zona", "Ciudad grande (por zona)", kind)}
    </select></label>
    <label data-field-zone ${zoned ? "" : "hidden"}>Localidad o zona<select name="zone" ${zoned ? "required" : "disabled"}>
      <option value="">Selecciona una zona</option>${zones.map((zone) => fieldOption(zone, zone, location.zone)).join("")}</select></label>`;
}

function fieldProposal(route = {}) {
  return `<form class="form field-form" data-form="field-route-proposal" data-id="${esc(route.id)}">
    ${fieldLocationInputs(route, { kindName: "kind", cityName: "locality" })}
    <label>Tiempo estimado (min)<input type="number" name="estimateMinutes" min="1" max="1440" value="${esc(route.estimateMinutes)}" required></label>
    <button class="btn" type="submit">${route.id ? "Reenviar propuesta" : "Enviar propuesta"}</button>
  </form>`;
}

const fieldRouteGroup = (status) => status === "en_curso" || status === "finalizada" ? status : "pendientes";

function fieldRouteCounts(routes) {
  return routes.reduce((result, route) => {
    result[fieldRouteGroup(route.status)] += 1;
    result.toReview += Number(route.status === "propuesta");
    result.delivered += route.deliveredCount;
    return result;
  }, { todas: routes.length, pendientes: 0, en_curso: 0, finalizada: 0, toReview: 0, delivered: 0 });
}

function fieldRouteMetrics(counts) {
  return panelMetrics([
    { label: "Por revisar", value: counts.toReview, tone: "gold" },
    { label: "Rutas en curso", value: counts.en_curso },
    { label: "Entregas registradas", value: counts.delivered, detail: fieldCount(counts.finalizada, "ruta finalizada", "rutas finalizadas"), tone: "red" },
  ], "Indicadores de rutas");
}

function updateFieldRouteFilters(list, group, updateCounts = false) {
  const advisorId = list.querySelector("[data-route-advisor]")?.value || "";
  const advisorRoutes = [];
  let visible = 0;
  for (const row of list.querySelectorAll("[data-route-row]")) {
    const matches = !advisorId || row.dataset.routeAdvisorId === advisorId;
    row.hidden = !matches || (group !== "todas" && row.dataset.routeRow !== group);
    if (!row.hidden) visible += 1;
    if (matches && updateCounts) {
      advisorRoutes.push({ status: row.dataset.routeStatus, deliveredCount: Number(row.dataset.routeDelivered) });
    }
  }
  list.querySelector("[data-route-empty]").hidden = visible > 0;
  if (updateCounts) {
    const counts = fieldRouteCounts(advisorRoutes);
    list.querySelectorAll("[data-route-filter]").forEach((button) => {
      button.querySelector("small").textContent = counts[button.dataset.routeFilter];
    });
    list.parentElement.querySelector("[data-route-metrics]").innerHTML = fieldRouteMetrics(counts);
  }
}

function fieldRoutes(routes) {
  const advisor = VM.user.role === "asesor";
  const filters = [["todas", "Todas"], ["pendientes", "Pendientes"], ["en_curso", "En curso"], ["finalizada", "Finalizadas"]];
  const counts = fieldRouteCounts(routes);
  const advisors = new Map();
  if (!advisor) {
    for (const route of routes) {
      if (route.advisorId && !advisors.has(route.advisorId)) {
        advisors.set(route.advisorId, route.advisorName || "Asesor comercial");
      }
    }
  }
  const advisorSelector = !advisor ? `<label class="route-advisor-filter">Asesor comercial<select data-route-advisor>
    <option value="">Todos los asesores</option>
    ${[...advisors].sort((a, b) => a[1].localeCompare(b[1], "es")).map(([id, name]) => fieldOption(id, name)).join("")}
    </select></label>` : "";
  const pushControl = fieldAppInstalled() ? `<section class="panel-card" aria-label="Avisos del dispositivo">${fieldPushControl()}</section>` : "";
  const body = `<div class="panel-stack">${pushControl}${advisor ? fieldCreatePanel("new-route", "Proponer ruta", fieldProposal()) : ""}
    <div data-route-metrics>${fieldRouteMetrics(counts)}</div>
    <section class="panel-card" data-route-list><header class="panel-panel-heading"><h2>${advisor ? "Mis rutas" : "Rutas del equipo"}</h2>${advisorSelector}</header>
      <div class="panel-filter" role="group" aria-label="Filtrar rutas por estado">${filters.map(([id, label]) =>
        `<button type="button" data-route-filter="${id}" aria-pressed="${id === "todas"}">${label} <small>${counts[id]}</small></button>`).join("")}</div>
      <div class="panel-list">${routes.map((route) => `<a class="panel-row" data-route-row="${fieldRouteGroup(route.status)}"
        data-route-advisor-id="${esc(route.advisorId)}" data-route-status="${esc(route.status)}" data-route-delivered="${esc(route.deliveredCount)}" href="${fieldLink("rutas", route.id)}">
        <div class="panel-row-main"><strong class="panel-row-title">${esc(fieldLocationLabel(route))}</strong>
          <small>${advisor ? (route.kind === "ciudad" ? "Ciudad" : "Municipio") : esc(route.advisorName)} · ${fieldDate(route.createdAt)}</small></div>
        <div class="panel-row-end">${fieldPill(FIELD_STATES[route.status], route.status)}<small>${fieldDuration(route.estimateMinutes * 60)} de recorrido estimado · ${fieldCount(route.deliveredCount, "entrega", "entregas")}</small></div></a>`).join("")}</div>
      <p class="panel-empty" role="status" data-route-empty ${routes.length ? "hidden" : ""}>${routes.length ? "No hay rutas con estos filtros." : "Todavía no hay rutas registradas."}</p></section></div>`;
  return adminShell("Rutas de entrega", body, {
    description: advisor ? "Propón recorridos y registra tus entregas." : "Revisa propuestas y consulta las entregas del equipo.",
    actions: advisor ? `<a class="btn ghost" href="#/panel/notificaciones" data-field-notices data-notice-count="all">Avisos${panelNoticeBadge("all")}</a>
      ${fieldCreateButton("new-route", "Proponer ruta")}` : "",
  });
}

function fieldRouteAction(route, action, label, siteId = "", primary = false) {
  return `<form data-form="field-route-action" data-id="${esc(route.id)}">
    <input type="hidden" name="action" value="${action}">${siteId ? `<input type="hidden" name="siteId" value="${esc(siteId)}">` : ""}
    <button class="btn${primary ? "" : " ghost"}" type="submit">${label}</button></form>`;
}

function fieldTrackMarkup(points, stops = [], active = false) {
  if (!points.length) return `<p class="empty">${active ? "Esperando la primera ubicación GPS. Activa el permiso de ubicación para ver al asesor en el mapa." : "La ruta aún no tiene posiciones registradas."}</p>`;
  const latitudes = points.map((point) => point.lat);
  const longitudes = points.map((point) => point.lng);
  const last = points.at(-1);
  const latitude = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const longitude = (Math.min(...longitudes) + Math.max(...longitudes)) / 2;
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  const spanX = (Math.max(...longitudes) - Math.min(...longitudes)) * longitudeScale;
  const spanY = Math.max(...latitudes) - Math.min(...latitudes);
  const scale = Math.min(550 / Math.max(spanX, 0.00001), 218 / Math.max(spanY, 0.00001));
  const plot = (point) => [300 + (point.lng - longitude) * longitudeScale * scale, 132 - (point.lat - latitude) * scale];
  const [x, y] = plot(last);
  const [startX, startY] = plot(points[0]);
  return `<svg class="field-track" viewBox="0 0 600 264" role="img" aria-label="Trazado de las posiciones GPS de la ruta">
    <polyline points="${points.map((point) => plot(point).join(",")).join(" ")}" fill="none" stroke="#00c8c2" stroke-width="4" stroke-linejoin="round" />
    ${stops.map((stop, index) => { const [cx, cy] = plot(stop); return `<circle cx="${cx}" cy="${cy}" r="8" fill="#f8b84e"><title>Parada ${index + 1} · ${esc(stop.name)}</title></circle>`; }).join("")}
    <circle cx="${startX}" cy="${startY}" r="6" fill="#00c8c2"/><circle cx="${x}" cy="${y}" r="${active ? 9 : 7}" fill="${active ? "#2584ff" : "#e52c3b"}"/></svg>`;
}

function fieldTrackSummary(points) {
  const last = points.at(-1);
  return last ? `Última posición · ${fieldDate(last.at)} · ${fieldCount(points.length, "punto", "puntos")}` : "";
}

const fieldCoordinates = (points) => points.map(({ lat, lng }) => [lat, lng]);
const fieldDistance = (metres) => (Number(metres) >= 1000 ? (metres / 1000).toFixed(2).replace(".", ",") + " km" : (Number(metres) || 0) + " m");

const fieldRouteTrack = (route) => ({ path: fieldCoordinates(route.points), stops: route.mapStops || [] });
const fieldRouteStopCount = (route) => route.stops.filter((stop) => stop.registeredAt || stop.arrivedAt).length;
const fieldRouteDeliveryCount = (route) => route.stops.filter((stop) => stop.deliveredAt).length;

function fieldStopDelivery(route, stop, advisor) {
  if (stop.payment) {
    const { orderId, amount, method, remaining } = stop.payment;
    return `<div class="field-actions"><strong>Recogido ${fieldMoney(amount)} · ${esc(method)}</strong>
      <small>Saldo después del pago ${fieldMoney(remaining)}</small>
      <a class="panel-crumb" href="${fieldLink("clientes", stop.customerId)}?cobro=${encodeURIComponent(orderId)}">Ver registro del pago</a></div>`;
  }
  const entry = stop.delivery;
  if (entry) {
    const labels = { contado: "Contado", credito: "Crédito", consignacion: "Consignación", saldo: "Saldo por cobrar" };
    return `<div class="field-actions"><strong>${esc(labels[entry.terms])} · ${fieldMoney(entry.total)}</strong>
      <a class="panel-crumb" href="${fieldLink("clientes", entry.customerId)}">Ver en la ficha del cliente</a></div>`;
  }
  if (!advisor || !stop.customerId || !(stop.registeredAt || stop.deliveredAt)) return "";
  return `<details class="panel-subform panel-disclosure"><summary>Registrar entrega o saldo</summary>
    <form class="form" data-form="field-route-stop-delivery" data-id="${esc(route.id)}">
      <input type="hidden" name="stopId" value="${esc(stop.id)}">
      <div class="field-form">${fieldDeliveryFields()}</div>
      <div class="panel-form-actions"><button class="btn" type="submit">Guardar en la parada</button></div>
    </form></details>`;
}

function fieldStopRecords(route, advisor, active) {
  const open = route.stops.some((stop) => stop.arrivedAt && !stop.departedAt);
  return route.stops.map((stop) => {
    const location = [stop.address, fieldLocationLabel(stop)].filter(Boolean).join(" · ");
    const title = stop.customerName || stop.name;
    if (stop.registeredAt) {
      const label = { normal: "Registrada", cliente: "Visita", entrega: "Entrega de mercancía", saldo: "Saldo por cobrar", cobro: "Recojo de dinero" }[stop.kind];
      return `<article class="field-record"><div class="panel-stop-heading"><div><strong class="panel-row-title">${esc(title)}</strong>
        <p class="panel-meta">${fieldDate(stop.registeredAt)}${location ? " · " + esc(location) : ""}</p></div>
        ${fieldPill(label, stop.deliveredAt ? "finalizada" : "en_curso")}</div>
        ${fieldStopDelivery(route, stop, advisor)}</article>`;
    }
    const status = stop.deliveredAt ? fieldPill("Entregada", "finalizada") : stop.departedAt ? fieldPill("Sin entrega", "observada") :
      stop.arrivedAt ? fieldPill("En visita", "en_curso") : fieldPill("Pendiente");
    let actions = "";
    if (advisor && active && !stop.arrivedAt && !open) actions = fieldRouteAction(route, "llegada", "Registrar llegada", stop.id);
    if (advisor && active && stop.arrivedAt && !stop.departedAt) {
      actions = `${stop.deliveredAt ? "" : fieldRouteAction(route, "entrega", "Confirmar entrega", stop.id, true)}${fieldRouteAction(route, "salida", "Registrar salida", stop.id)}`;
    }
    return `<article class="field-record"><div class="panel-stop-heading"><div><strong class="panel-row-title">${esc(title)}</strong><p class="panel-meta">${esc(location)}</p></div>${status}</div>
      ${stop.arrivedAt ? `<p class="panel-meta">Llegada ${fieldDate(stop.arrivedAt)}${stop.departedAt ? ` · Salida ${fieldDate(stop.departedAt)} · ${fieldDuration(stop.durationSeconds)}` : ""}</p>` : ""}
      ${actions ? `<div class="field-actions">${actions}</div>` : ""}${fieldStopDelivery(route, stop, advisor)}</article>`;
  }).join("") || fieldEmpty("Aún no hay paradas registradas en esta ruta.");
}

function fieldStopForm(route, selected = null) {
  const listId = `route-customer-options-${route.id}`;
  const selectedLabel = selected ? selected.name + (selected.document ? " · " + selected.document : "") : "";
  return `<form class="form field-form panel-subform" data-form="field-route-stop" data-id="${esc(route.id)}">
    <label>Tipo de parada<select name="kind" data-route-stop-kind>
      ${fieldOption("normal", "Parada normal", selected ? "cliente" : "normal")}
      ${fieldOption("cliente", "Visita a cliente", selected ? "cliente" : "normal")}
      ${fieldOption("entrega", "Entrega de mercancía")}${fieldOption("saldo", "Saldo por cobrar")}
      ${fieldOption("cobro", "Recojo de dinero")}</select></label>
    <label class="field-route-customer-field">Cliente
      <div class="field-route-customer-picker" data-route-customer-picker>
        <input type="search" data-route-customer-search role="combobox" aria-autocomplete="list" aria-expanded="false"
          aria-controls="${esc(listId)}" autocomplete="off" placeholder="Escribe el nombre, documento o teléfono"
          value="${esc(selectedLabel)}">
        <input type="hidden" name="customerId" value="${esc(selected?.id)}">
        <div class="field-route-customer-options" id="${esc(listId)}" role="listbox" hidden></div>
      </div>
      <small class="panel-meta" data-route-customer-status role="status">Escribe para buscar. No se carga toda la libreta.</small>
    </label>
    <fieldset class="field-form" data-stop-kind="entrega" hidden disabled>${fieldDeliveryFields(true)}</fieldset>
    <fieldset class="field-form" data-stop-kind="saldo" hidden disabled>
      <label>Saldo que quedó por cobrar (COP)<input name="balance" type="number" inputmode="numeric" min="1" max="999999999" required></label>
    </fieldset>
    <fieldset class="field-form" data-stop-kind="cobro" hidden disabled>
      <label>Saldo al que se aplica el pago<select name="orderId" required><option value="">Selecciona el saldo</option></select></label>
      <label>Dinero recogido (COP)<input name="amount" type="number" inputmode="numeric" min="1" max="999999999" required></label>
      <label>Medio de pago<select name="method"><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
      <small class="panel-meta" data-stop-payment-status role="status"></small>
    </fieldset>
    <div class="panel-form-actions"><button class="btn" type="submit">Guardar parada con GPS</button>
      <a class="btn ghost" href="#/panel/clientes/nuevo?ruta=${esc(route.id)}">Registrar cliente nuevo</a></div></form>`;
}

async function updateStopPaymentChoices(form) {
  const customerId = form.elements.customerId.value;
  const select = form.elements.orderId;
  const amount = form.elements.amount;
  const status = form.querySelector("[data-stop-payment-status]");
  const request = {};
  form.stopPaymentRequest = request;
  select.replaceChildren(new Option("Selecciona el saldo", ""));
  amount.value = "";
  status.textContent = "";
  if (form.elements.kind.value !== "cobro" || !customerId) return;
  status.textContent = "Consultando saldos pendientes…";
  try {
    const { orders } = await api(fieldEndpoint("customers", customerId));
    if (form.stopPaymentRequest !== request || !form.isConnected) return;
    const pending = orders.filter((order) => order.balance > 0 && order.recordedBy === VM.user.id);
    for (const order of pending) {
      const option = new Option(`${order.deliveredOn} · ${fieldMoney(order.balance)} pendientes`, order.id);
      option.dataset.balance = order.balance;
      select.add(option);
    }
    if (pending.length === 1) select.value = pending[0].id;
    amount.max = select.selectedOptions[0]?.dataset.balance || 999999999;
    status.textContent = pending.length ? "" : "Este cliente no tiene saldos que puedas cobrar desde tu cuenta.";
  } catch (error) {
    if (form.stopPaymentRequest === request && form.isConnected) status.textContent = error.message;
  }
}

function fieldRoute(route, selectedCustomer = null) {
  const advisor = VM.user.role === "asesor";
  const active = route.status === "en_curso";
  const actual = route.actualSeconds;
  const difference = actual === null ? null : actual - route.estimateMinutes * 60;
  const lastObservation = route.history.findLast((event) => event.action === "observar");
  const stage = ({ propuesta: 0, observada: 0, aprobada: 1, en_curso: 2, finalizada: 3 })[route.status];
  const canStart = advisor && route.status === "aprobada";
  const canFinish = advisor && active && !route.stops.some((stop) => stop.arrivedAt && !stop.departedAt);
  const body = `<div class="panel-stack">
    <section class="panel-card"><header class="panel-panel-heading"><h2>Resumen de ruta</h2>${fieldPill(FIELD_STATES[route.status], route.status)}</header>
      <div class="panel-route-state"><ol class="panel-stage-strip" aria-label="Etapas de la ruta">${["Propuesta", "Aprobación", "Entregas", "Cierre"].map((label, index) =>
      `<li${index < stage ? ' class="is-done"' : index === stage ? ' aria-current="step"' : ""}>${label}</li>`).join("")}</ol></div>
      <dl class="field-facts"><div><dt>Estimado</dt><dd>${fieldDuration(route.estimateMinutes * 60)}</dd></div>
        <div><dt>Tiempo real</dt><dd>${actual === null ? "Pendiente" : fieldDuration(actual)}</dd></div>
        <div><dt>Diferencia</dt><dd>${difference === null ? "Pendiente" : difference === 0 ? "A tiempo" : `${fieldDuration(Math.abs(difference))} ${difference > 0 ? "más" : "menos"}`}</dd></div>
        <div><dt>Entregas registradas</dt><dd data-field-deliveries>${fieldRouteDeliveryCount(route)}</dd></div>
        <div><dt>Distancia GPS</dt><dd data-field-distance>${fieldDistance(route.distanceMeters)}</dd></div></dl>
      ${lastObservation ? `<p class="field-note"><strong>Última observación de ${esc(lastObservation.by)}</strong><br>${esc(lastObservation.note)}</p>` : ""}
      ${!advisor && route.status === "propuesta" ? `<form class="form panel-subform" data-form="field-route-action" data-id="${esc(route.id)}"><label>Observaciones<textarea name="note" rows="2" maxlength="500"></textarea></label>
        <div class="field-actions"><button class="btn" type="submit" name="action" value="aprobar">Aprobar ruta</button><button class="btn ghost" type="submit" name="action" value="observar">Devolver con observaciones</button></div></form>` : ""}
      ${advisor && route.status === "observada" ? `<div class="panel-subform">${fieldProposal(route)}</div>` : ""}
    </section>
    <section class="panel-card"><header class="panel-panel-heading"><h2>${active ? "Ubicación en tiempo real" : "Recorrido GPS"}</h2>
      ${fieldMapActions()}</header>
      <div data-field-track="${esc(route.id)}" data-field-active="${active}" data-field-path="${esc(JSON.stringify(fieldRouteTrack(route)))}"
        data-field-exact-end="${Boolean(route.gpsAtFinish)}"
        data-field-stop-revision="${esc(route.history.at(-1)?.at)}">
        <div data-field-track-drawing>${fieldTrackMarkup(route.points, route.mapStops, active)}</div>
        <div class="field-map-viewport" data-map-canvas role="region" aria-label="Recorrido GPS sobre el mapa de calles" hidden></div>
        <p class="panel-meta field-track-summary" data-map-status role="status"></p>
        <ul class="field-map-legend" data-map-legend aria-label="Leyenda del recorrido" hidden>
          <li class="field-map-start">Inicio</li>
          <li class="field-map-stop" data-map-stop-legend hidden>Paradas</li>
          <li class="${active ? "field-map-current" : "field-map-end"}">${active ? "Ubicación actual" : route.gpsAtFinish ? "Fin" : "Última posición registrada"}</li>
        </ul>
        <p class="panel-meta field-track-summary" data-field-track-summary>${fieldTrackSummary(route.points)}</p>
        ${advisor && active ? `<form class="panel-subform" data-form="field-gps" data-id="${esc(route.id)}" data-started-at="${esc(route.startedAt)}"><button class="btn ghost" type="submit" data-field-gps-button>Activar ubicación en vivo</button></form>
          <p class="panel-meta">La ubicación en vivo y las paradas se registran mientras la ruta está activa. Mantén Vinicius Rutas en primer plano.</p>
          <p class="panel-meta" data-field-gps-status role="status"></p>` : ""}
      </div>
    </section><section class="panel-card"><header class="panel-panel-heading"><h2>Paradas</h2><small data-field-stop-count>${fieldCount(fieldRouteStopCount(route), "parada registrada", "paradas registradas")}</small></header>
      ${advisor && active ? fieldStopForm(route, selectedCustomer) : ""}
      <div class="panel-list panel-record-list" data-field-stop-records>${fieldStopRecords(route, advisor, active)}</div>
    </section><details class="panel-card panel-disclosure"><summary>Historial de la ruta <small class="panel-meta">${route.history.length} movimientos</small></summary><ol class="field-history panel-history">
      ${route.history.slice().reverse().map((event) => `<li><strong>${FIELD_ACTIONS[event.action]}</strong><small>${fieldDate(event.at)} · ${esc(event.by)}</small>${event.note ? `<span>${esc(event.note)}</span>` : ""}</li>`).join("")}</ol></details></div>`;
  return adminShell(fieldLocationLabel(route), body, {
    back: { href: "#/panel/rutas", label: "Rutas de entrega" },
    description: `${route.kind === "ciudad" ? "Ciudad" : "Municipio"} · ${route.advisorName}`,
    actions: canStart ? fieldRouteAction(route, "iniciar", "Iniciar ruta", "", true) : advisor && active ?
      `<button type="button" class="btn" data-route-goto-stop>Registrar parada</button>${canFinish ? fieldRouteAction(route, "finalizar", "Finalizar ruta") : ""}` : "",
  });
}

function fieldSiteInputs(location = {}) {
  return `<label>Nombre comercial<input name="business" maxlength="100" required></label><label>Dirección<input name="address" maxlength="170" required></label>
    ${fieldLocationInputs(location)}<label>Persona de contacto<input name="contact" maxlength="90"></label>`;
}

function contactPreferences(customer = {}) {
  return `<fieldset class="field-contact-preferences"><legend>Permisos de contacto comercial</legend>
    <label><input name="allowWhatsAppCampaigns" type="checkbox" ${customer.allowWhatsAppCampaigns ? "checked" : ""}> WhatsApp</label>
    <label><input name="allowEmailCampaigns" type="checkbox" ${customer.allowEmailCampaigns ? "checked" : ""}> Correo electrónico</label>
  </fieldset>`;
}

function fieldImportWorkbook() {
  return `<details class="panel-card panel-disclosure">
    <summary>Importar clientes desde Excel</summary>
    <div class="field-actions panel-subform">
      <button class="btn ghost" type="button" data-field-xlsx="template">Descargar plantilla</button>
    </div>
    <form class="form panel-subform" data-form="field-import">
      <label>Archivo Excel<input type="file" name="workbook" accept=".xlsx" required></label>
      <p class="panel-meta">Puedes usar la plantilla o un reporte de terceros de hasta 3.000 filas.</p>
      <div data-field-import-result role="status"></div>
      <div class="field-actions">
        <button class="btn ghost" type="submit" value="preview">Revisar archivo</button>
        <button class="btn" type="submit" value="apply" hidden>Importar filas válidas</button>
      </div>
    </form>
  </details>`;
}

function fieldDirectoryResults(customers) {
  const exporting = fieldIsAdmin() && (customers.length || fieldSelectedCustomers.size);
  return `<p class="panel-meta" role="status">${fieldCount(customers.length, "coincidencia", "coincidencias")}</p>
    ${exporting ? `<div class="field-actions directory-export" aria-label="Exportar clientes a Excel">
      ${customers.length ? '<button class="btn ghost small" type="button" data-field-select-matches>Seleccionar coincidencias</button>' : ""}
      <small data-field-selection-count role="status">${fieldCount(fieldSelectedCustomers.size, "seleccionado", "seleccionados")}</small>
      <button class="btn ghost small" type="button" data-field-clear-selection ${fieldSelectedCustomers.size ? "" : "disabled"}>Limpiar selección</button>
      <button class="btn ghost small" type="button" data-field-xlsx="export" ${fieldSelectedCustomers.size ? "" : "disabled"}>Exportar selección a Excel</button>
    </div>` : ""}
    <div class="panel-list">${customers.map(customer => `<div class="panel-row directory-row">
      ${exporting ? `<input type="checkbox" data-field-select-customer value="${esc(customer.id)}"
        aria-label="Seleccionar ${esc(customer.name)}" ${fieldSelectedCustomers.has(customer.id) ? "checked" : ""}>` : ""}
      <a class="panel-row-main" href="${fieldLink("clientes", customer.id)}"><strong class="panel-row-title">${esc(customer.name)}</strong>
        <small>${esc(customer.documentType)} ${esc(customer.document)} · ${esc(customer.phone)}${customer.email ? " · " + esc(customer.email) : ""}</small></a>
      <div class="panel-row-end"><small>${fieldCount(customer.sites.length, "sede", "sedes")}</small></div>
    </div>`).join("") || fieldEmpty("No se encontraron clientes con esos filtros.")}</div>`;
}

function fieldCustomerRegistration(route) {
  const back = route ? fieldLink("rutas", route.id) : "#/panel/clientes";
  const location = route ? { ...route, city: route.locality } : {};
  return adminShell("Registrar cliente", `<div class="panel-stack">${fieldImportWorkbook()}<section class="panel-card"><form class="form" data-form="field-customer" data-return-route="${esc(route?.id)}"><fieldset><legend>Datos del cliente</legend><div class="field-form">
      <label>Nombre<input name="name" maxlength="100" required></label><label>Tipo de documento<select name="documentType">${Object.entries(FIELD_DOCUMENTS).map(([value, label]) => fieldOption(value, label)).join("")}</select></label>
      <label>Número de documento<input name="document" maxlength="36" required></label><label>Teléfono<input name="phone" type="tel" maxlength="30" required></label>
      <label>Correo electrónico (opcional)<input name="email" type="email" maxlength="130"></label>
      </div></fieldset><fieldset><legend>Primera sede</legend><div class="field-form">${fieldSiteInputs(location)}</div></fieldset>
      ${contactPreferences()}<div class="panel-form-actions"><button class="btn" type="submit">Guardar cliente</button>
      <a class="btn ghost" href="${back}">Cancelar</a></div></form></section></div>`, {
    back: { href: back, label: route ? "Volver a la ruta" : "Clientes y sedes" },
  });
}

function fieldCustomers(customers) {
  const filtered = fieldHasCustomerFilter();
  return adminShell("Clientes y sedes", `<section class="panel-card"><header class="panel-panel-heading"><h2>Directorio</h2></header>
      <form class="form field-form panel-search directory-search" data-form="field-search" role="search" aria-label="Buscar clientes"><label>Nombre, documento, celular o correo<input type="search" name="q" value="${esc(fieldCustomerQuery.get("q"))}" autocomplete="off"></label>
        <label>Tipo de documento<select name="type"><option value="">Todos</option>${Object.entries(FIELD_DOCUMENTS).map(([value, label]) => fieldOption(value, label, fieldCustomerQuery.get("type"))).join("")}</select></label>
        <button class="btn ghost" data-field-clear-search type="button" ${filtered ? "" : "hidden"}>Limpiar filtros</button></form>
      <div data-field-customers ${filtered ? "" : "hidden"}>${filtered ? fieldDirectoryResults(customers) : ""}</div></section>`, {
    description: "Consulta los contactos, las sedes y el historial de cada cliente.",
    actions: '<a class="btn" href="#/panel/clientes/nuevo">Registrar cliente</a>',
  });
}

function fieldOrder(order, admin) {
  if (order.terms === "consignacion") {
    const remaining = order.merchandiseRemaining;
    const editable = admin || order.recordedBy === VM.user.id;
    return `<details class="field-record panel-disclosure"><summary class="panel-record-summary">
      <span class="panel-record-title"><strong>Consignación</strong><small>${esc(order.deliveredOn)}</small></span>
      ${fieldPill(remaining ? fieldMoney(remaining) + " en mercancía" : "Conciliada", remaining ? "propuesta" : "finalizada")}</summary>
      <p class="panel-meta">Mercancía entregada ${fieldMoney(order.total)} · Revisar ${esc(order.reviewOn)}</p>
      ${editable ? `<form class="form field-form panel-subform" data-form="field-consignment" data-id="${esc(order.id)}">
        <input type="hidden" name="previous" value="${remaining}">
        <label>Valor de la mercancía que queda (COP)<input type="number" name="remaining" min="0" max="${order.total}" value="${remaining}" required></label>
        <button class="btn ghost" type="submit">Actualizar consignación</button>
      </form>` : ""}</details>`;
  }
  const frequency = { semanal: "semanal", quincenal: "quincenal", mensual: "a un mes", bimestral: "a dos meses" };
  const terms = order.frequency ? `Crédito ${frequency[order.frequency]}` : order.terms === "saldo" ? "Saldo por cobrar" : order.terms === "contado" ? "Contado" :
    order.mode === "consignacion" ? "Consignación" : "Entrega";
  const canRecordPayment = admin || order.recordedBy === VM.user.id;
  return `<details class="field-record panel-disclosure" data-field-order="${esc(order.id)}" ${VM.qs.get("cobro") === order.id ? "open" : ""}><summary class="panel-record-summary"><span class="panel-record-title"><strong>${esc(terms)}</strong><small>${esc(order.deliveredOn)}</small></span>
    ${fieldPill(order.balance ? `Saldo ${fieldMoney(order.balance)}` : "Pagado", order.balance ? "propuesta" : "finalizada")}</summary>
    <p class="panel-meta">Total ${fieldMoney(order.total)}${order.reviewOn ? ` · Revisar ${esc(order.reviewOn)}` : ""}</p>
    <div class="panel-order-details">
    ${order.dues.length ? `<div><strong>Vencimientos</strong><ul>${order.dues.map((due) => `<li>${esc(due.dueOn)} · ${fieldMoney(due.balance)} pendientes de ${fieldMoney(due.amount)}</li>`).join("")}</ul></div>` : ""}
    ${order.payments.length ? `<div><strong>Abonos recibidos</strong><ul>${order.payments.map((row) => `<li>${esc(row.paidOn)} · ${fieldMoney(row.amount)} · ${esc(row.method)} · ${esc(row.by)}</li>`).join("")}</ul></div>` : ""}</div>
    ${canRecordPayment && order.balance ? `<form class="form field-form panel-subform" data-form="field-payment" data-id="${esc(order.id)}">
      <label>Importe (COP)<input type="number" name="amount" min="1" max="${order.balance}" required></label>
      <label>Fecha<input type="date" name="paidOn" value="${fieldToday()}" min="${esc(order.deliveredOn)}" required></label>
      <label>Medio de pago<select name="method"><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
      <div class="panel-form-actions"><button class="btn" type="submit">Registrar abono</button>
        <button class="btn ghost" type="submit" value="full" formnovalidate>Marcar pagado</button></div></form>` : ""}
    ${admin && order.mode === "venta" && order.balance > order.dues.reduce((sum, due) => sum + due.balance, 0) ?
      `<form class="form field-form panel-subform" data-form="field-schedule" data-id="${esc(order.id)}">
        <label>Fecha acordada del saldo<input type="date" name="dueOn" min="${esc(order.dues.at(-1)?.dueOn || order.deliveredOn)}" required></label>
        <button class="btn" type="submit">Guardar fecha</button>
      </form>` : ""}
  </details>`;
}

function fieldDeliveryFields(optional = false) {
  return `<label>Tipo de registro<select name="terms" data-delivery-terms ${optional ? "" : "required"}>
          <option value="">${optional ? "Solo guardar parada" : "Selecciona"}</option><option value="contado">Contado</option>
          <option value="credito">Crédito</option><option value="consignacion">Consignación</option><option value="saldo">Saldo por cobrar</option></select></label>
        <label data-delivery-total ${optional ? "hidden" : ""}><span data-delivery-amount>Valor entregado (COP)</span>
          <input name="total" type="number" min="1" max="999999999" step="1" inputmode="numeric" required ${optional ? "disabled" : ""}></label>
        <label data-field-frequency hidden>Plazo<select name="frequency" disabled><option value="">Selecciona</option>
          <option data-credit-only value="semanal">Semanal · 7 días</option><option data-credit-only value="quincenal">Quincenal · 15 días</option>
          <option value="mensual">1 mes</option><option value="bimestral">2 meses</option>
        </select></label>`;
}

function fieldDeliveryData({ total, terms, frequency }) {
  return { total: Number(total), terms, frequency };
}

function fieldCustomer({ customer, orders }) {
  const admin = fieldIsAdmin();
  const balance = orders.reduce((total, order) => total + order.balance, 0);
  const merchandise = orders.reduce((total, order) => total + (order.merchandiseRemaining || 0), 0);
  const register = `<form class="form" data-form="field-delivery" data-id="${esc(customer.id)}">
      <div class="field-form">${customer.sites.length > 1 ? `<label>Sede<select name="siteId">${customer.sites.map((site) =>
        fieldOption(site.id, site.name + " · " + fieldLocationLabel(site))).join("")}</select></label>` : ""}
      ${fieldDeliveryFields()}</div>
      <p class="panel-meta" data-delivery-hint>El registro quedará con la fecha de hoy.</p>
      <div class="panel-form-actions"><button class="btn" type="submit">Guardar registro</button></div></form>`;
  const channel = customer.collectionChannel || "panel";
  const emailEditor = customer.canEditEmail ? `<form class="form field-form panel-subform" data-form="field-email" data-id="${esc(customer.id)}">
    <input type="hidden" name="previous" value="${esc(customer.email)}">
    <label>Correo electrónico<input name="email" type="email" maxlength="130" autocomplete="off" value="${esc(customer.email)}" required></label>
    <div class="panel-form-actions"><button class="btn ghost" type="submit">Guardar correo</button></div>
  </form>` : "";
  const collectionSettings = `<form class="form field-form panel-subform" data-form="field-collection" data-id="${esc(customer.id)}">
    <label>Avisos de cobro al cliente<select name="channel">
      ${fieldOption("panel", "Solo en el panel", channel)}
      ${customer.email ? fieldOption("email", "Correo electrónico", channel) : ""}
      ${fieldOption("whatsapp", "WhatsApp", channel)}
      ${fieldOption("both", "Correo y WhatsApp", channel)}</select></label>
    <button class="btn ghost" type="submit">Guardar canal autorizado</button>
  </form>`;
  return adminShell(customer.name, `${fieldCreatePanel("new-delivery", "Registrar entrega o saldo", register)}
    <div class="panel-stack"><section class="panel-card"><header class="panel-panel-heading"><h2>Contacto</h2></header><dl class="field-facts">
      <div><dt>Documento</dt><dd>${esc(customer.documentType)} ${esc(customer.document)}${customer.verificationDigit ? "-" + esc(customer.verificationDigit) : ""}</dd></div>
      <div><dt>Teléfono</dt><dd>${esc(customer.phone)}${customer.phoneExtension ? " · Ext. " + esc(customer.phoneExtension) : ""}</dd></div>
      ${!emailEditor && customer.email ? `<div><dt>Correo electrónico</dt><dd>${esc(customer.email)}</dd></div>` : ""}</dl>
      ${emailEditor}
      ${admin ? collectionSettings + `<details class="panel-subform panel-disclosure"><summary>Permisos comerciales</summary>
      <form class="form" data-form="field-permissions" data-id="${esc(customer.id)}">
        ${contactPreferences(customer)}<div class="panel-form-actions"><button class="btn ghost" type="submit">Guardar permisos</button></div>
      </form></details>` : ""}</section>
    <div class="panel-columns">${admin || orders.length ? `<section class="panel-card"><header class="panel-panel-heading"><h2>Entregas y saldos</h2>
      <small>Por cobrar ${fieldMoney(balance)} · En consignación ${fieldMoney(merchandise)}</small></header>
      <div class="panel-list panel-record-list">${orders.map((order) => fieldOrder(order, admin)).join("") || fieldEmpty("Este cliente aún no tiene entregas registradas.")}</div></section>` : ""}
    <section class="panel-card"><header class="panel-panel-heading"><h2>Sedes</h2><small>${fieldCount(customer.sites.length, "registrada", "registradas")}</small></header>
      <div class="panel-list panel-record-list">${customer.sites.map((site) => `<article class="field-record"><strong class="panel-row-title">${esc(site.name)}</strong><p class="panel-meta">${esc(site.address)} · ${esc(fieldLocationLabel(site))}</p>${site.contact ? `<p class="panel-meta">Contacto · ${esc(site.contact)}</p>` : ""}</article>`).join("")}</div>
      <details class="panel-subform panel-disclosure"><summary>Agregar sede</summary><form class="form field-form" data-form="field-site" data-id="${esc(customer.id)}">${fieldSiteInputs()}<div class="panel-form-actions"><button class="btn ghost" type="submit">Guardar sede</button></div></form></details></section></div></div>`, {
    back: { href: "#/panel/clientes", label: "Clientes y sedes" },
    actions: fieldCreateButton("new-delivery", "Registrar entrega o saldo"),
  });
}

async function fieldView(tab, id) {
  if (tab === "perfil") return fieldProfile();
  if (tab === "usuarios") return fieldUsers((await api(FIELD_API + "/users")).users);
  if (tab === "cobros") return fieldReceivables(await api(FIELD_API + "/receivables"));
  if (tab === "clientes") {
    if (id === "nuevo") {
      const routeId = VM.qs.get("ruta");
      const info = VM.user.role === "asesor" && /^[a-f0-9]{24}$/.test(routeId) ?
        await api(fieldEndpoint("routes", routeId)).catch(() => null) : null;
      return fieldCustomerRegistration(info?.route.status === "en_curso" ? info.route : null);
    }
    if (id) return fieldCustomer(await api(fieldEndpoint("customers", id)));
    const data = fieldHasCustomerFilter() ? await api(FIELD_API + "/customers?" + fieldCustomerQuery) : { customers: [] };
    return fieldCustomers(data.customers);
  }
  if (!id) {
    const { routes } = await api(FIELD_API + "/routes");
    return fieldRoutes(routes);
  }
  const customerId = VM.qs.get("cliente");
  const selectedCustomer = VM.user.role === "asesor" && /^[a-f0-9]{24}$/.test(customerId || "") ?
    api(fieldEndpoint("customers", customerId)).catch(() => ({ customer: null })) : Promise.resolve({ customer: null });
  const [{ route }, selected] = await Promise.all([api(fieldEndpoint("routes", id)), selectedCustomer]);
  return fieldRoute(route, selected.customer);
}

let fieldGps;
let fieldTrackPoll;
let fieldRouteMap;

function cacheFieldGps(state) {
  try {
    if (state.queue.length) sessionStorage.setItem(state.cacheKey, JSON.stringify(state.queue));
    else sessionStorage.removeItem(state.cacheKey);
  } catch (_) { /* the active trace stays in memory */ }
}

function restoreFieldGps(id) {
  const cacheKey = "vm-route-points:" + VM.user?.id + ":" + id;
  let queue = [];
  try { queue = JSON.parse(sessionStorage.getItem(cacheKey) || "[]"); } catch (_) { /* fresh route */ }
  const last = queue.at(-1);
  return { id, watch: null, cacheKey, queue, lastAt: last ? Date.parse(last.at) : 0,
    last: last ? { latitude: last.lat, longitude: last.lng, accuracy: last.accuracy } : null, message: "Ubicación en pausa." };
}

function setFieldGpsStatus(state, message) {
  if (fieldGps !== state) return;
  if (message) state.message = message;
  const plot = document.querySelector("[data-field-track]");
  if (plot?.dataset.fieldTrack !== state.id) return;
  const button = plot.querySelector("[data-field-gps-button]");
  const status = plot.querySelector("[data-field-gps-status]");
  if (button) {
    button.disabled = Boolean(state.closing);
    button.textContent = state.watch == null ? "Activar ubicación en vivo" : "Pausar ubicación";
  }
  if (status) status.textContent = state.message;
}

function pauseFieldGps(state) {
  if (!state || state.watch == null) return;
  navigator.geolocation.clearWatch(state.watch);
  state.watch = null;
}

async function flushFieldGps(state) {
  if (state.sync) return state.sync;
  if (!state.queue.length) return;
  const points = state.queue.slice(0, 60);
  state.sync = api(fieldEndpoint("routes", state.id) + "/points", { method: "POST", body: { points } }).then(() => {
    state.queue.splice(0, points.length);
    cacheFieldGps(state);
    if (!state.closing) setFieldGpsStatus(state, state.watch == null ? "Ubicación en pausa." : "Ubicación compartida con el equipo.");
  }).catch((error) => {
    if (error.status >= 400 && error.status < 500) {
      pauseFieldGps(state);
      setFieldGpsStatus(state, error.message);
    } else setFieldGpsStatus(state, `${state.queue.length} posiciones pendientes de sincronizar.`);
    throw error;
  }).finally(() => { state.sync = null; });
  return state.sync;
}

window.addEventListener("online", () => {
  if (fieldGps) flushFieldGps(fieldGps).catch(() => {});
});

function startFieldGps(id, startedAt) {
  if (!navigator.geolocation || !window.isSecureContext) throw new Error("Abre el panel por HTTPS para compartir ubicación.");
  if (VM.user?.role !== "asesor" || !Number.isFinite(startedAt)) return;
  if (fieldGps && fieldGps.id !== id) {
    pauseFieldGps(fieldGps);
    flushFieldGps(fieldGps).catch(() => {});
  }
  if (fieldGps?.id !== id) fieldGps = restoreFieldGps(id);
  const state = fieldGps;
  if (state.watch != null || state.closing) return;
  state.startedAt = startedAt;
  state.watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
    if (fieldGps !== state || state.watch == null || timestamp - state.lastAt < 7000) return;
    if (!Number.isFinite(coords.accuracy) || coords.accuracy > 100) {
      setFieldGpsStatus(state, "Esperando una señal GPS más precisa.");
      return;
    }
    if (state.last && timestamp - state.lastAt < 30000) {
      const north = (coords.latitude - state.last.latitude) * 111320;
      const east = (coords.longitude - state.last.longitude) * 111320 * Math.cos(coords.latitude * Math.PI / 180);
      if (Math.hypot(north, east) < Math.max(8, Math.min(22, coords.accuracy / 2))) return;
    }
    if (timestamp < startedAt) {
      setFieldGpsStatus(state, "Esperando una posición registrada durante la ruta.");
      return;
    }
    if (state.queue.length >= 480) {
      setFieldGpsStatus(state, "Hay posiciones pendientes. Restablece la conexión para seguir registrando.");
      return;
    }
    state.lastAt = timestamp;
    state.last = coords;
    state.queue.push({ id: crypto.randomUUID(), lat: coords.latitude, lng: coords.longitude,
      accuracy: coords.accuracy, at: new Date(timestamp).toISOString() });
    cacheFieldGps(state);
    flushFieldGps(state).catch(() => {});
  }, (error) => {
    if (error.code === 1) pauseFieldGps(state);
    setFieldGpsStatus(state, error.code === 1 ? "No se concedió permiso de ubicación." : "Buscando señal GPS.");
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
  setFieldGpsStatus(state, "Esperando permiso o señal de ubicación.");
}

function toggleFieldGps(id, startedAt) {
  if (fieldGps?.id === id && fieldGps.watch != null) {
    pauseFieldGps(fieldGps);
    setFieldGpsStatus(fieldGps, "Ubicación en pausa.");
    return;
  }
  startFieldGps(id, startedAt);
}

function fieldRoutePosition(id) {
  return new Promise((resolve, reject) => {
    const position = (coords) => ({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
    function fallback() {
      if (fieldGps?.id === id && fieldGps.last && Date.now() - fieldGps.lastAt <= 15000 && fieldGps.last.accuracy <= 100) {
        resolve(position(fieldGps.last));
      } else reject(new Error("No se obtuvo una ubicación GPS precisa. Activa la ubicación y vuelve a intentarlo."));
    }
    if (!navigator.geolocation || !window.isSecureContext) return fallback();
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (Number.isFinite(coords.accuracy) && coords.accuracy <= 100) resolve(position(coords));
      else fallback();
    }, fallback, { enableHighAccuracy: true, maximumAge: 0, timeout: 7000 });
  });
}

async function rememberFieldStart(id) {
  const gps = fieldGps;
  if (gps?.id !== id || gps.lastAt) return;
  try {
    const point = await fieldRoutePosition(id);
    if (gps !== fieldGps || gps?.id !== id || gps.closing || gps.watch == null || gps.lastAt) return;
    gps.lastAt = Date.now();
    gps.last = { latitude: point.lat, longitude: point.lng, accuracy: point.accuracy };
    gps.queue.push({ ...point, id: crypto.randomUUID(), at: new Date(gps.lastAt).toISOString() });
    cacheFieldGps(gps);
    await flushFieldGps(gps);
  } catch (_) { /* A later position from the GPS watch may be recorded. */ }
}

async function finishFieldRoute(id, endpoint, data) {
  const gps = fieldGps?.id === id ? fieldGps : restoreFieldGps(id);
  const wasSharing = gps.watch != null;
  gps.closing = true;
  pauseFieldGps(gps);
  setFieldGpsStatus(gps, "Guardando el recorrido antes de cerrar.");
  try {
    const position = await fieldRoutePosition(id).catch(() => null);
    if (position) data.position = position;
    if (gps.queue.length) {
      while (gps.queue.length) await flushFieldGps(gps);
    }
    const result = await api(endpoint, { method: "PATCH", body: data });
    if (fieldGps === gps) fieldGps = null;
    return result;
  } catch (error) {
    gps.closing = false;
    if (wasSharing && fieldGps === gps && (!error.status || error.status >= 500)) {
      startFieldGps(id, gps.startedAt);
    } else setFieldGpsStatus(gps, "Ubicación en pausa.");
    if (gps.queue.length) {
      throw new Error(`Quedan ${gps.queue.length} posiciones por guardar. ${error.status ? error.message : "Recupera la conexión y vuelve a finalizar la ruta."}`);
    }
    throw error;
  }
}

function leaveFieldRoute(parts) {
  if (parts[0] !== "panel") {
    fieldCustomerQuery = new URLSearchParams();
    fieldSelectedCustomers.clear();
  }
  if (fieldGps && parts[0] !== "panel") {
    const previous = fieldGps;
    pauseFieldGps(previous);
    flushFieldGps(previous).catch(() => {});
    fieldGps = null;
  }
  clearInterval(fieldTrackPoll);
  fieldRouteMap?.dispose();
  fieldRouteMap = null;
}

function mountFieldTrack() {
  const plot = document.querySelector("[data-field-track]");
  if (!plot) return;
  const id = plot.dataset.fieldTrack;
  const track = JSON.parse(plot.dataset.fieldPath);
  fieldRouteMap = mountFieldRouteMap(plot, track);
  if (plot.dataset.fieldActive !== "true") {
    if (fieldGps?.id === id) {
      pauseFieldGps(fieldGps);
      fieldGps = null;
    }
    return;
  }
  const gpsForm = plot.querySelector('[data-form="field-gps"]');
  const stopForm = document.querySelector('[data-form="field-route-stop"]');
  if (VM.qs.has("sede") && stopForm?.elements.siteId.value) {
    stopForm.scrollIntoView({ block: "center" });
    stopForm.elements.kind.focus({ preventScroll: true });
  }
  if (gpsForm && !fieldGps) {
    fieldGps = restoreFieldGps(id);
    try { startFieldGps(id, Date.parse(gpsForm.dataset.startedAt)); }
    catch (error) { setFieldGpsStatus(fieldGps, error.message); }
  }
  let pointCount = track.path.length;
  let stopRevision = plot.dataset.fieldStopRevision;
  let syncing = false;
  if (fieldGps?.id === id) setFieldGpsStatus(fieldGps);
  fieldTrackPoll = setInterval(async () => {
    if (!plot.isConnected || document.hidden || syncing) return;
    syncing = true;
    try {
      if (fieldGps?.id === id) await flushFieldGps(fieldGps).catch(() => {});
      const { route } = await api(fieldEndpoint("routes", id));
      if (!plot.isConnected) return;
      if (route.status !== "en_curso") return render();
      const revision = route.history.at(-1)?.at;
      if (route.points.length > pointCount || revision !== stopRevision) {
        pointCount = route.points.length;
        plot.querySelector("[data-field-track-drawing]").innerHTML = fieldTrackMarkup(route.points, route.mapStops, true);
        plot.querySelector("[data-field-track-summary]").textContent = fieldTrackSummary(route.points);
        fieldRouteMap?.update(fieldRouteTrack(route));
        const distance = document.querySelector("[data-field-distance]");
        if (distance) distance.textContent = fieldDistance(route.distanceMeters);
      }
      if (revision !== stopRevision) {
        stopRevision = revision;
        document.querySelector("[data-field-stop-records]").innerHTML = fieldStopRecords(route, Boolean(gpsForm), true);
        document.querySelector("[data-field-stop-count]").textContent = fieldCount(fieldRouteStopCount(route), "parada registrada", "paradas registradas");
        document.querySelector("[data-field-deliveries]").textContent = fieldRouteDeliveryCount(route);
      }
    } catch (error) {
      if (plot.isConnected && (error.status === 401 || error.status === 403)) render();
    } finally { syncing = false; }
  }, 8000);
}

function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo Excel."));
    reader.readAsDataURL(file);
  });
}

async function importFieldCustomers(form, submitter) {
  const file = form.elements.workbook.files[0];
  if (!file) throw new Error("Selecciona el archivo Excel.");
  if (file.size > 690000) throw new Error("El Excel es demasiado grande. Divide los clientes en varios archivos.");
  const preview = submitter?.value !== "apply";
  const result = await api(FIELD_API + "/customers/import", {
    method: "POST", body: { file: await fileBase64(file), preview },
  });
  if (!form.isConnected || form.elements.workbook.files[0] !== file) return;
  const panel = form.querySelector("[data-field-import-result]");
  const rowText = result.errors.map(row => `<li>Fila ${row.row}. ${esc(row.message)}</li>`).join("");
  panel.innerHTML = `<p>${fieldCount(result.accepted, preview ? "fila válida" : "cliente importado", preview ? "filas válidas" : "clientes importados")}.</p>
    ${rowText ? `<details><summary>Ver ${fieldCount(result.errors.length, "fila con observaciones", "filas con observaciones")}</summary><ul>${rowText}</ul></details>` : ""}`;
  form.querySelector('[value="apply"]').hidden = !preview || !result.accepted;
  if (!preview) form.reset();
}

let fieldCustomerSearch;
let fieldSearchTimer;

function filterFieldCustomers(form, debounce = false) {
  clearTimeout(fieldSearchTimer);
  fieldCustomerSearch?.abort();
  fieldCustomerQuery = new URLSearchParams(new FormData(form));
  const active = fieldHasCustomerFilter();
  const results = form.nextElementSibling;
  form.querySelector("[data-field-clear-search]").hidden = !active;
  results.hidden = !active;
  if (!active) {
    results.replaceChildren();
    return;
  }
  fieldCustomerSearch = new AbortController();
  const { signal } = fieldCustomerSearch;
  const path = FIELD_API + "/customers?" + fieldCustomerQuery;
  results.innerHTML = '<p class="panel-meta" role="status">Buscando coincidencias…</p>';
  const load = async () => {
    if (signal.aborted || !form.isConnected) return;
    try {
      const { customers } = await api(path, { signal });
      if (!signal.aborted && form.isConnected) results.innerHTML = fieldDirectoryResults(customers);
    } catch (error) {
      if (!signal.aborted && form.isConnected) results.innerHTML = `<p class="panel-meta" role="alert">${esc(error.message)}</p>`;
    }
  };
  if (debounce) fieldSearchTimer = setTimeout(load, 250);
  else return load();
}

function syncFieldCustomerSelection(results) {
  const checkboxes = [...results.querySelectorAll("[data-field-select-customer]")];
  for (const box of checkboxes) box.checked = fieldSelectedCustomers.has(box.value);
  const count = fieldSelectedCustomers.size;
  results.querySelector(".directory-export").hidden = !checkboxes.length && !count;
  results.querySelector("[data-field-selection-count]").textContent = fieldCount(count, "seleccionado", "seleccionados");
  results.querySelector("[data-field-clear-selection]").disabled = !count;
  const exportButton = results.querySelector('[data-field-xlsx="export"]');
  exportButton.disabled = !count || exportButton.dataset.downloading === "true";
  const selectButton = results.querySelector("[data-field-select-matches]");
  if (selectButton) selectButton.disabled = checkboxes.every(box => box.checked);
}

async function downloadFieldCustomers(mode) {
  const selection = [...fieldSelectedCustomers];
  const exportOptions = mode === "export" ? { method: "POST", body: { ids: selection } } : undefined;
  if (exportOptions && !selection.length) return;
  const { file } = await api(FIELD_API + "/customers/" + mode, exportOptions);
  const content = Uint8Array.from(atob(file), (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([content], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = mode === "template" ? "Plantilla clientes Vinicius.xlsx" : "Clientes seleccionados Vinicius.xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function closeRouteCustomerOptions(form) {
  const search = form?.querySelector("[data-route-customer-search]");
  const options = form?.querySelector("[role=listbox]");
  if (!search || !options) return;
  options.hidden = true;
  search.setAttribute("aria-expanded", "false");
  search.removeAttribute("aria-activedescendant");
}

function chooseRouteCustomer(option) {
  const form = option.closest('[data-form="field-route-stop"]');
  if (!form) return;
  const search = form.querySelector("[data-route-customer-search]");
  const options = form.querySelector("[role=listbox]");
  const customerId = form.elements.customerId;
  search.value = option.dataset.customerLabel;
  customerId.value = option.dataset.customerId;
  form.querySelector("[data-route-customer-status]").textContent = "Cliente seleccionado. Puedes cambiarlo escribiendo otro nombre.";
  closeRouteCustomerOptions(form);
  updateStopPaymentChoices(form);
}

function searchRouteCustomer(search) {
  const form = search.form;
  const options = form.querySelector("[role=listbox]");
  const status = form.querySelector("[data-route-customer-status]");
  const term = search.value.trim();
  clearTimeout(form.fieldCustomerSearchTimer);
  form.fieldCustomerSearchRequest = {};
  form.elements.customerId.value = "";
  options.replaceChildren();
  closeRouteCustomerOptions(form);
  updateStopPaymentChoices(form);
  if (term.length < 2) {
    status.textContent = "Escribe al menos 2 caracteres para buscar.";
    return;
  }
  status.textContent = "Buscando clientes…";
  const request = {};
  form.fieldCustomerSearchRequest = request;
  form.fieldCustomerSearchTimer = setTimeout(async () => {
    try {
      const query = new URLSearchParams({ q: term, suggest: "1" });
      const { customers, hasMore } = await api(`${FIELD_API}/customers?${query}`);
      if (!form.isConnected || form.fieldCustomerSearchRequest !== request || search.value.trim() !== term) return;
      options.innerHTML = customers.map((customer, index) => {
        const label = customer.name + (customer.document ? " · " + customer.document : "");
        const optionId = `${options.id}-${index}`;
        return `<button class="field-route-customer-option" id="${esc(optionId)}" type="button" role="option" aria-selected="false"
          data-route-customer-option data-customer-id="${esc(customer.id)}" data-customer-label="${esc(label)}">${esc(label)}</button>`;
      }).join("");
      options.hidden = customers.length === 0;
      search.setAttribute("aria-expanded", String(customers.length > 0));
      status.textContent = customers.length ? `${hasMore ? "Primeras 12 coincidencias" : fieldCount(customers.length, "coincidencia", "coincidencias")}. Elige el cliente.` : "No encontramos clientes con ese nombre, documento o teléfono.";
    } catch (error) {
      if (form.isConnected && form.fieldCustomerSearchRequest === request) status.textContent = error.message;
    }
  }, 220);
}

document.addEventListener("input", (event) => {
  const input = event.target;
  if (input.matches('[data-form="field-search"] [name="q"]') && !event.isComposing) filterFieldCustomers(input.form, true);
  if (input.matches("[data-route-customer-search]") && !event.isComposing) searchRouteCustomer(input);
});

document.addEventListener("change", (event) => {
  const control = event.target;
  if (control.matches('[data-form="field-search"] [name="type"]')) filterFieldCustomers(control.form);
  if (!control.matches("[data-field-select-customer]")) return;
  if (control.checked) fieldSelectedCustomers.add(control.value);
  else fieldSelectedCustomers.delete(control.value);
  syncFieldCustomerSelection(control.closest("[data-field-customers]"));
});

document.addEventListener("click", async (event) => {
  const customerOption = event.target.closest("[data-route-customer-option]");
  if (customerOption) {
    chooseRouteCustomer(customerOption);
    return;
  }
  if (!event.target.closest("[data-route-customer-picker]")) {
    document.querySelectorAll('[data-form="field-route-stop"]').forEach(closeRouteCustomerOptions);
  }
  const selection = event.target.closest("[data-field-select-matches], [data-field-clear-selection]");
  if (selection) {
    const results = selection.closest("[data-field-customers]");
    if (selection.hasAttribute("data-field-clear-selection")) fieldSelectedCustomers.clear();
    else for (const box of results.querySelectorAll("[data-field-select-customer]")) fieldSelectedCustomers.add(box.value);
    syncFieldCustomerSelection(results);
    return;
  }
  const button = event.target.closest("[data-field-xlsx]");
  if (!button || button.disabled) return;
  button.disabled = true;
  button.dataset.downloading = "true";
  try { await downloadFieldCustomers(button.dataset.fieldXlsx); }
  catch (error) { toast(error.message); }
  finally {
    delete button.dataset.downloading;
    if (button.isConnected) {
      const results = button.closest("[data-field-customers]");
      if (results) syncFieldCustomerSelection(results);
      else button.disabled = false;
    }
  }
});

async function submitFieldForm(form, data, submitter) {
  const kind = form.dataset.form;
  const id = form.dataset.id;
  if (kind === "field-gps") return toggleFieldGps(id, Date.parse(form.dataset.startedAt));
  if (kind === "field-route-stop" && data.kind !== "normal" && !data.customerId) {
    const search = form.querySelector("[data-route-customer-search]");
    search.focus();
    throw new Error("Escribe el nombre del cliente y selecciónalo de la lista.");
  }
  if (kind === "field-search") {
    clearTimeout(fieldSearchTimer);
    return filterFieldCustomers(form);
  }
  if (kind === "field-import") return importFieldCustomers(form, submitter);
  if (kind === "field-campaign") return submitFieldCampaign(form, data, submitter);
  if (kind === "field-customer" || kind === "field-permissions") {
    for (const name of ["allowWhatsAppCampaigns", "allowEmailCampaigns"]) data[name] = form.elements[name].checked;
  }
  let endpoint;
  let method = "POST";
  if (kind === "field-user") {
    endpoint = id ? fieldEndpoint("users", id) : FIELD_API + "/users";
    if (id) method = "PATCH";
    if ("active" in data) data.active = data.active === "true";
    if (form.elements.password) data.password = form.elements.password.value;
  } else if (kind === "field-password") {
    endpoint = "/api/auth/password";
    data = { current: form.elements.current.value, next: form.elements.next.value };
  } else if (kind === "field-route-proposal" || kind === "field-route-action" || kind === "field-route-stop" || kind === "field-route-stop-delivery") {
    endpoint = id ? fieldEndpoint("routes", id) : FIELD_API + "/routes";
    if (id) method = "PATCH";
    if (kind === "field-route-proposal") {
      data.estimateMinutes = Number(data.estimateMinutes);
      if (id) data.action = "reenviar";
    } else if (kind === "field-route-stop") {
      const signature = JSON.stringify(data);
      if (form.fieldStopKey?.signature !== signature) {
        const button = submitter || form.querySelector('button[type="submit"]');
        button.textContent = "Buscando ubicación…";
        try {
          form.fieldStopKey = { signature, id: crypto.randomUUID(), position: await fieldRoutePosition(id) };
        } finally {
          button.textContent = "Guardar parada con GPS";
        }
      }
      const delivery = data.kind === "saldo" ? { terms: "saldo", total: Number(data.balance) } :
        data.terms ? fieldDeliveryData(data) : null;
      const payment = data.kind === "cobro" ? { orderId: data.orderId, amount: Number(data.amount), method: data.method } : null;
      data = { action: "marcar-parada", kind: data.kind, customerId: data.customerId,
        requestId: form.fieldStopKey.id, position: form.fieldStopKey.position,
        ...(delivery ? { delivery } : {}), ...(payment ? { payment } : {}) };
    } else if (kind === "field-route-stop-delivery") {
      data = { action: "registrar-valor-parada", stopId: data.stopId, delivery: fieldDeliveryData(data) };
    } else {
      data.action ||= submitter?.value;
      if (data.action === "entrega") data.position = await fieldRoutePosition(id).catch(() => null);
    }
  } else if (kind === "field-calendar-link") {
    endpoint = FIELD_API + "/receivables/calendar";
    data.enabled = data.enabled === "true";
  } else if (kind === "field-collection") {
    endpoint = fieldEndpoint("customers", id) + "/collection";
    method = "PATCH";
  } else if (kind === "field-email") {
    endpoint = fieldEndpoint("customers", id) + "/email";
    method = "PATCH";
  } else if (kind === "field-schedule") {
    endpoint = fieldEndpoint("orders", id) + "/schedule";
  } else if (kind === "field-permissions") {
    endpoint = fieldEndpoint("customers", id) + "/permissions";
    method = "PATCH";
  } else if (kind === "field-customer") endpoint = FIELD_API + "/customers";
  else if (kind === "field-site") endpoint = fieldEndpoint("customers", id) + "/sites";
  else if (kind === "field-payment") {
    endpoint = fieldEndpoint("orders", id) + "/payments";
    data.amount = submitter?.value === "full" ? Number(form.elements.amount.max) : Number(data.amount);
    const signature = JSON.stringify(data);
    if (form.fieldPaymentKey?.signature !== signature) form.fieldPaymentKey = { signature, id: crypto.randomUUID() };
    data.requestId = form.fieldPaymentKey.id;
  } else if (kind === "field-consignment") {
    endpoint = fieldEndpoint("orders", id) + "/consignment";
    data.remaining = Number(data.remaining);
    data.previous = Number(data.previous);
  } else if (kind === "field-delivery") {
    endpoint = fieldEndpoint("customers", id) + "/deliveries";
    Object.assign(data, fieldDeliveryData(data));
    const signature = JSON.stringify(data);
    if (form.fieldSaleKey?.signature !== signature) form.fieldSaleKey = { signature, id: crypto.randomUUID() };
    data.requestId = form.fieldSaleKey.id;
  } else throw new Error("Acción del panel desconocida.");

  const result = kind === "field-route-action" && data.action === "finalizar"
    ? await finishFieldRoute(id, endpoint, data)
    : await api(endpoint, { method, body: data });
  if (!form.isConnected) return;
  if (result.user?.id === VM.user?.id && result.user) VM.user = result.user;
  let destination = !id && result.route ? fieldLink("rutas", result.route.id) :
    !id && result.customer ? fieldLink("clientes", result.customer.id) : "";
  if (kind === "field-customer" && form.dataset.returnRoute && result.customer) {
    destination = fieldLink("rutas", form.dataset.returnRoute) + "?cliente=" + encodeURIComponent(result.customer.id);
  }
  if (data.action === "iniciar" && result.route) {
    try {
      startFieldGps(result.route.id, Date.parse(result.route.startedAt));
      rememberFieldStart(result.route.id);
    } catch (error) { toast(error.message); }
  }
  if (kind === "field-route-stop" && (VM.qs.has("cliente") || VM.qs.has("sede"))) {
    history.replaceState(null, "", fieldLink("rutas", id));
  }
  toast((data.delivery || data.payment) && kind === "field-route-stop" ? "Parada y registro guardados" : "Cambios guardados");
  if (destination) location.hash = destination;
  else render();
}

document.addEventListener("change", (event) => {
  const control = event.target;
  if (control.matches("[data-route-advisor]")) {
    const list = control.closest("[data-route-list]");
    const active = list.querySelector('[data-route-filter][aria-pressed="true"]');
    updateFieldRouteFilters(list, active.dataset.routeFilter, true);
    return;
  }
  const form = control.closest("[data-form^='field-']");
  if (!form) return;
  if (form.dataset.form === "field-import") {
    form.querySelector('[value="apply"]').hidden = true;
    form.querySelector("[data-field-import-result]").replaceChildren();
  }
  if (control.matches("[data-route-stop-kind]")) {
    form.querySelector("[data-route-customer-search]").required = control.value !== "normal";
    for (const fields of form.querySelectorAll("[data-stop-kind]")) {
      fields.hidden = fields.disabled = fields.dataset.stopKind !== control.value;
    }
    updateStopPaymentChoices(form);
  }
  if (form.dataset.form === "field-route-stop" && control.name === "customerId") {
    updateStopPaymentChoices(form);
  }
  if (form.dataset.form === "field-route-stop" && control.name === "orderId") {
    form.elements.amount.max = control.selectedOptions[0]?.dataset.balance || 999999999;
    form.elements.amount.value = "";
  }
  if (control.matches("[data-location-kind]")) {
    const zoned = control.value === "ciudad-zona";
    const zone = form.elements.zone;
    zone.closest("[data-field-zone]").hidden = zone.disabled = !zoned;
    zone.required = zoned;
    if (!zoned) zone.value = "";
  }
  if (control.matches("[data-delivery-terms]")) {
    const frequency = form.elements.frequency;
    const terms = control.value;
    const total = form.elements.total;
    if (!control.required) total.closest("[data-delivery-total]").hidden = total.disabled = !terms;
    const scheduled = terms === "credito" || terms === "consignacion";
    frequency.closest("[data-field-frequency]").hidden = frequency.disabled = !scheduled;
    frequency.required = scheduled;
    for (const option of frequency.querySelectorAll("[data-credit-only]")) option.hidden = option.disabled = terms === "consignacion";
    if (frequency.selectedOptions[0]?.disabled) frequency.value = "";
    form.querySelector("[data-delivery-amount]").textContent = terms === "saldo" ? "Saldo que quedó debiendo (COP)" :
      terms === "consignacion" ? "Valor de la mercancía (COP)" : "Valor entregado (COP)";
    const hints = {
      credito: "El vencimiento y los avisos se agendan al guardar.",
      consignacion: "El valor se suma a la mercancía en consignación. La fecha de revisión se agenda al guardar.",
      saldo: "Escribe el importe que sigue pendiente. Se recordará cada dos días hasta que se pague.",
    };
    const hint = form.querySelector("[data-delivery-hint]");
    if (hint) hint.textContent = hints[terms] || "El registro quedará con la fecha de hoy.";
  }
});

document.addEventListener("click", (event) => {
  const menu = document.querySelector(".panel-mobile-nav[open]");
  if (menu && !menu.contains(event.target)) menu.open = false;

  if (event.target.closest("[data-route-goto-stop]")) {
    const form = document.querySelector('[data-form="field-route-stop"]');
    form.scrollIntoView({ block: "center" });
    form.elements.kind.focus({ preventScroll: true });
    return;
  }

  const disclosure = event.target.closest("[data-panel-open], [data-panel-close]");
  if (disclosure) {
    const id = disclosure.dataset.panelOpen || disclosure.dataset.panelClose;
    const panel = document.getElementById(id);
    if (!panel) return;
    const opener = document.querySelector(`[data-panel-open="${id}"]`);
    const show = !disclosure.hasAttribute("data-panel-close") && panel.hidden;
    panel.hidden = !show;
    opener.setAttribute("aria-expanded", String(show));
    if (show) {
      panel.scrollIntoView({ block: "nearest" });
      panel.querySelector("form :is(input, select, textarea):enabled")?.focus({ preventScroll: true });
    } else opener.focus();
    return;
  }

  const filter = event.target.closest("[data-route-filter]");
  if (filter) {
    const group = filter.dataset.routeFilter;
    const list = filter.closest("[data-route-list]");
    list.querySelectorAll("[data-route-filter]").forEach((button) => button.setAttribute("aria-pressed", String(button === filter)));
    updateFieldRouteFilters(list, group);
    return;
  }

  if (event.target.closest("[data-field-clear-search]")) {
    const form = event.target.closest("form");
    form.elements.q.value = "";
    form.elements.type.value = "";
    filterFieldCustomers(form);
    form.elements.q.focus();
    return;
  }

});

document.addEventListener("keydown", (event) => {
  const search = event.target.closest?.("[data-route-customer-search]");
  if (search) {
    const options = [...search.form.querySelectorAll("[data-route-customer-option]")];
    const active = options.findIndex((option) => option.id === search.getAttribute("aria-activedescendant"));
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
      const next = event.key === "ArrowDown" ? (active + 1) % options.length : (active <= 0 ? options.length - 1 : active - 1);
      options.forEach((option, index) => option.setAttribute("aria-selected", String(index === next)));
      search.setAttribute("aria-activedescendant", options[next].id);
      options[next].scrollIntoView({ block: "nearest" });
      return;
    }
    if (event.key === "Enter" && options.length && !search.form.elements.customerId.value) {
      event.preventDefault();
      chooseRouteCustomer(options[active >= 0 ? active : 0]);
      return;
    }
    if (event.key === "Escape") {
      closeRouteCustomerOptions(search.form);
      return;
    }
  }
  if (event.key !== "Escape") return;
  const menu = document.querySelector(".panel-mobile-nav[open]");
  if (menu) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});
