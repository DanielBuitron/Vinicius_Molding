let collectionMonth = "";

const collectionDelivery = {
  panel: "Aviso en el panel", pendiente: "Esperando canal", enviando: "Envío en curso",
  enviado: "Enviado al cliente", fallido: "Envío fallido", incierto: "Envío por verificar",
};
const collectionChannelName = { email: "Correo", whatsapp: "WhatsApp" };

const calendarInviteStatus = {
  pendiente: "Invitación de calendario en cola automática",
  enviando: "Enviando invitación de calendario",
  enviado: "Invitación de calendario enviada",
  fallido: "Falló el envío de la invitación",
  incierto: "Envío de calendario por verificar",
  sin_correo: "Esperando conexión del correo de Vinicius",
};

const collectionLink = day => "#/panel/cobros" + (day ? "?fecha=" + day : "");
const collectionSelectedDay = () => /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(VM.qs?.get("fecha") || "")
  ? VM.qs.get("fecha") : "";

function collectionCalendar(data, selected, today) {
  const month = (selected || collectionMonth || today).slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const padding = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const heading = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const eventTypes = [
    { key: "due", label: "Cobros", rows: data.dues, date: "dueOn" },
    { key: "reminder", label: "Recordatorios", rows: data.reminders, date: "noticeOn" },
    { key: "review", label: "Revisiones", rows: data.reviews, date: "dueOn" },
  ];
  const days = new Map();
  for (const type of eventTypes) {
    for (const row of type.rows) {
      const day = row[type.date];
      const counts = days.get(day) || {};
      counts[type.key] = (counts[type.key] || 0) + 1;
      days.set(day, counts);
    }
  }
  const calendar = Array.from({ length: count }, (_, index) => {
    const day = month + "-" + String(index + 1).padStart(2, "0");
    const events = days.get(day) || {};
    const active = eventTypes.filter(type => events[type.key]);
    const label = active.map(type => `${type.label} ${events[type.key]}`).join(", ");
    return `<a class="collection-day${day === today ? " today" : ""}${day === selected ? " selected" : ""}" href="${collectionLink(day)}"
      ${day === selected ? 'aria-current="date"' : ""} aria-label="${day}${label ? ` · ${label}` : ""}"><span>${index + 1}</span>
      ${active.length ? `<span class="collection-counts">${active.map(type =>
        `<small class="${type.key}" title="${type.label}">${events[type.key]}</small>`).join("")}</span>` : ""}</a>`;
  }).join("");
  return `<section class="panel-card collection-calendar" aria-label="Calendario de cobros">
    <header class="panel-panel-heading"><h2>${esc(heading)}</h2><div class="field-actions">
      <button type="button" class="btn ghost" data-collection-month="-1" aria-label="Mes anterior">‹</button>
      <button type="button" class="btn ghost" data-collection-month="1" aria-label="Mes siguiente">›</button>
    </div></header>
    <div class="collection-calendar-grid">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(label => `<span>${label}</span>`).join("")}
      ${'<span aria-hidden="true"></span>'.repeat(padding)}${calendar}</div>
    <div class="collection-legend">${eventTypes.map(type => `<span class="${type.key}">${type.label}</span>`).join("")}</div>
  </section>`;
}

function collectionReminderAction(row, today) {
  const isCurrent = !row.noticeOn || row.noticeOn === today;
  const channels = row.reminderChannels || [row.reminderChannel].filter(channel => collectionChannelName[channel]);
  const states = isCurrent ? row.automaticReminderStates || {} : {};
  const whatsAppState = isCurrent && (row.manualReminderState || states.whatsapp);
  const calendar = row.calendarInviteState
    ? `<small>${calendarInviteStatus[row.calendarInviteState]} · ${esc(row.calendarInviteDay)}</small>`
    : "";
  if (row.automation && channels.length) {
    return `<div class="collection-row-action">
      ${channels.map(channel => `<small>${collectionChannelName[channel]} · ${collectionDelivery[channel === "whatsapp" ? whatsAppState : states[channel]] || "Recordatorio automático"}</small>`).join("")}
      ${channels.includes("whatsapp") && whatsAppState === "fallido" && row.reminderPhone ? `<button type="button" class="btn ghost small"
        data-collection-send="${esc(row.id)}">Reintentar por WhatsApp</button>` : ""}
      ${calendar}
    </div>`;
  }
  return `<div class="collection-row-action">
      ${row.reminderPhone ? `<small>WhatsApp +${esc(row.reminderPhone)}</small>
        ${["enviado", "enviando", "incierto"].includes(whatsAppState) ? `<small>${collectionDelivery[whatsAppState]}</small>` :
          `<button type="button" class="btn ghost small" data-collection-send="${esc(row.id)}">Enviar mensaje de recordatorio</button>`}` :
        '<small>Sin número de WhatsApp válido</small>'}
      ${calendar}
    </div>`;
}

function collectionRows(rows, today, review = false) {
  return rows.map(row => {
    const state = row.dueOn < today ? ["Vencido", "vencido"] : row.dueOn === today ? ["Hoy", "hoy"] : ["Programado", ""];
    return `<article class="panel-row collection-row"><div class="panel-row-main"><a href="${fieldLink("clientes", row.customerId)}">
      <strong class="panel-row-title">${esc(row.customerName || row.siteName)}</strong></a><small>${esc(row.dueOn)}${review ?
        (row.merchandiseRemaining ? " · " + fieldMoney(row.merchandiseRemaining) + " en consignación" : "") :
        " · " + fieldMoney(row.balance)}</small></div>
      ${fieldPill(...state)}${review ? "" : collectionReminderAction(row, today)}</article>`;
  }).join("");
}

function collectionGoogleMail(settings) {
  if (!settings) return "";
  const results = {
    conectado: "Gmail quedó autorizado para enviar los correos de cobro.",
    sesion: "Vuelve a pulsar Conectar con Google para iniciar una nueva autorización.",
    permiso: "Google necesita tu autorización para enviar los correos.",
    cuenta: "Selecciona la cuenta de Google que registraste para los cobros.",
    error: "Google no pudo completar la conexión. Revisa la configuración y vuelve a intentarlo.",
  };
  const result = results[VM.qs?.get("correo")];
  const status = settings.connected ? `Conectado · ${settings.email}`
    : settings.configured ? `Falta autorizar · ${settings.email}` : "Falta configurar Google";
  return `<section class="panel-card">
    <header class="panel-panel-heading"><div><h2>Correo de cobros</h2>
      <p class="section-desc">${esc(status)}</p></div>
      ${settings.configured ? `<button type="button" class="btn ghost" data-collection-google-connect>
        ${settings.connected ? "Volver a conectar Google" : "Conectar con Google"}</button>` : ""}
    </header>
    ${result ? `<p role="status">${esc(result)}</p>` : ""}
    <details${settings.configured ? "" : " open"}>
      <summary>${settings.configured ? "Cambiar configuración de Google" : "Configurar Google por primera vez"}</summary>
      <p>Abre Google Cloud con el correo de Vinicius, crea un cliente de tipo Aplicación web en modo Personal
        y habilita Gmail API en ese proyecto.</p>
      <p><a class="btn ghost small" href="https://console.cloud.google.com/auth/overview/personal" target="_blank" rel="noopener noreferrer">Crear cliente en Google</a>
        <a class="btn ghost small" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener noreferrer">Habilitar Gmail API</a></p>
      <form data-collection-google-setup>
        <div class="field-form-grid">
          <label>URL de redirección autorizada<input type="url" readonly value="${esc(settings.redirect)}" onfocus="this.select()"></label>
          <label>Correo de Google<input name="email" type="email" required value="${esc(settings.email)}" autocomplete="off"></label>
          <label>Archivo JSON del cliente de Google<input name="credentials" type="file" accept=".json,application/json" required></label>
        </div>
        <div class="field-actions"><button class="btn primary" type="submit">Guardar configuración</button></div>
      </form>
    </details>
  </section>`;
}

function fieldReceivables(data) {
  const today = fieldToday();
  const selected = collectionSelectedDay();
  if (selected) collectionMonth = selected.slice(0, 7);
  const dues = data.dues.filter(row => !selected || row.dueOn === selected);
  const reviews = data.reviews.filter(row => !selected || row.dueOn === selected);
  const reminders = data.reminders.filter(row => selected ? row.noticeOn === selected : row.noticeOn >= today);
  const notices = data.notifications.filter(note => note.day === (selected || today));
  const balance = data.dues.reduce((total, row) => total + row.balance, 0);
  return adminShell("Agenda de cobros", `<div class="panel-stack">${collectionGoogleMail(data.googleMail)}${panelMetrics([
    { label: "Saldo agendado", value: fieldMoney(balance) },
    { label: "Vencen hoy", value: data.dues.filter(row => row.dueOn === today).length, tone: "gold" },
    { label: "Vencidos", value: data.dues.filter(row => row.dueOn < today).length, tone: "red" },
  ], "Indicadores de cobro")}
  <div class="panel-columns">${collectionCalendar(data, selected, today)}
    <section class="panel-card collection-details"><header class="panel-panel-heading">
      <h2>${selected ? esc(selected) : "Vencimientos pendientes"}</h2>
      ${selected ? `<a class="btn ghost small" href="${collectionLink("")}">Ver todos</a>` :
        `<a class="btn ghost small" href="${collectionLink(today)}">Ver hoy</a>`}</header>
      ${notices.length ? `<div class="collection-notices"><h3>${selected ? "Avisos del día" : "Avisos de hoy"}</h3>
        <div class="panel-list">${notices.map(note => `<article class="panel-row inbox-row${note.read ? "" : " inbox-unread"}">
          <div class="panel-row-main"><strong>${esc(note.title)}</strong><small>${esc(note.body)}</small></div>
          <small>${Object.entries(note.deliveries || {}).map(([channel, state]) =>
            `${collectionChannelName[channel]} · ${collectionDelivery[state]}`).join("<br>") ||
            esc(collectionDelivery[note.delivery] || "")}</small></article>`).join("")}</div></div>` : ""}
      <div class="panel-list">${collectionRows(dues, today) || fieldEmpty("No hay cobros pendientes en esta vista.")}</div>
      ${reminders.length ? `<h3>Recordatorios de cobro</h3><div class="panel-list">${reminders.slice(0, selected ? reminders.length : 12).map(row =>
        `<article class="panel-row"><div class="panel-row-main"><a href="${fieldLink("clientes", row.customerId)}"><strong class="panel-row-title">${esc(row.customerName || row.siteName)}</strong></a>
        <small>Aviso ${esc(row.noticeOn)} · Cobro ${esc(row.dueOn)} · ${fieldMoney(row.balance)}</small></div>
        ${!dues.some(due => due.id === row.id) ? collectionReminderAction(row, today) : ""}</article>`).join("")}</div>` : ""}
      ${reviews.length ? `<h3>Revisión de consignaciones</h3><div class="panel-list">${collectionRows(reviews, today, true)}</div>` : ""}
    </section>
  </div>
  ${fieldIsAdmin() && data.undated.length ? `<section class="panel-card"><header class="panel-panel-heading"><h2>Ventas por completar</h2></header>
    <div class="panel-list">${data.undated.map(row => `<a class="panel-row" href="${fieldLink("clientes", row.customerId)}">
      <div class="panel-row-main"><strong>${esc(row.customerName || row.siteName)}</strong><small>Falta fecha acordada · ${fieldMoney(row.balance)}</small></div></a>`).join("")}</div></section>` : ""}
  </div>`, { description: "Consulta los cobros, sus recordatorios y las revisiones de consignación." });
}

document.addEventListener("submit", async event => {
  const form = event.target.closest("[data-collection-google-setup]");
  if (!form) return;
  event.preventDefault();
  const button = form.querySelector("button[type=submit]");
  if (button.disabled) return;
  button.disabled = true;
  try {
    const file = form.elements.credentials.files[0];
    if (!file || file.size > 20000) throw new Error("Selecciona el archivo JSON que descargaste de Google.");
    let credentials;
    try {
      credentials = JSON.parse(await file.text());
    } catch {
      throw new Error("Selecciona un archivo JSON válido de Google.");
    }
    await api("/api/admin/collection-email", { method: "POST", body: { email: form.elements.email.value.trim(), credentials } });
    toast("Configuración guardada. Pulsa Conectar con Google para autorizar el correo.");
    if (VM.parts[1] === "cobros") await render();
  } catch (err) {
    toast(err.message || "No se pudo guardar la configuración de Google.");
  } finally {
    button.disabled = false;
  }
});

document.addEventListener("click", async event => {
  const connect = event.target.closest("[data-collection-google-connect]");
  if (connect) {
    if (connect.disabled) return;
    connect.disabled = true;
    try {
      const { url } = await api("/api/admin/collection-email/connect", { method: "POST", body: {} });
      location.assign(url);
    } catch (err) {
      toast(err.message || "No se pudo abrir el inicio de sesión de Google.");
      connect.disabled = false;
    }
    return;
  }
  const month = event.target.closest("[data-collection-month]");
  if (month) {
    const [year, number] = (collectionSelectedDay() || collectionMonth || fieldToday()).slice(0, 7).split("-").map(Number);
    collectionMonth = new Date(Date.UTC(year, number - 1 + Number(month.dataset.collectionMonth), 1)).toISOString().slice(0, 7);
    if (collectionSelectedDay()) location.hash = collectionLink("");
    else render();
    return;
  }
  const send = event.target.closest("[data-collection-send]");
  if (!send || send.disabled) return;
  send.disabled = true;
  send.textContent = "Enviando…";
  try {
    await api(`/api/operations/receivables/${encodeURIComponent(send.dataset.collectionSend)}/reminder`, { method: "POST", body: {} });
    toast("Recordatorio enviado por WhatsApp.");
  } catch (err) {
    toast(err.message || "No se pudo enviar el recordatorio.");
  }
  if (VM.parts[1] === "cobros") render();
});
