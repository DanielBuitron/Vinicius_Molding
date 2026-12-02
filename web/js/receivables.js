let collectionMonth = "";
let collectionDay = "";

const collectionDelivery = {
  panel: "Aviso en el panel", pendiente: "Esperando canal", enviando: "Enviando al cliente",
  enviado: "Enviado al cliente", fallido: "Envío fallido", incierto: "Envío por verificar",
};

function collectionCalendar(data) {
  const today = fieldToday();
  const month = collectionMonth || today.slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const padding = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const heading = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const days = new Map();
  for (const row of [...data.dues, ...data.reviews]) days.set(row.dueOn, (days.get(row.dueOn) || 0) + 1);
  for (const row of data.reminders) days.set(row.noticeOn, (days.get(row.noticeOn) || 0) + 1);
  const calendar = Array.from({ length: count }, (_, index) => {
    const day = month + "-" + String(index + 1).padStart(2, "0");
    const events = days.get(day) || 0;
    return `<button type="button" class="collection-day${day === today ? " today" : ""}"
      data-collection-day="${day}" aria-pressed="${day === collectionDay}"
      aria-label="${day} · ${fieldCount(events, "evento", "eventos")}"><span>${index + 1}</span>${events ? `<small>${events}</small>` : ""}</button>`;
  }).join("");
  return `<section class="panel-card collection-calendar" aria-label="Calendario de cobros">
    <header class="panel-panel-heading"><h2>${esc(heading)}</h2><div class="field-actions">
      <button type="button" class="btn ghost" data-collection-month="-1" aria-label="Mes anterior">‹</button>
      <button type="button" class="btn ghost" data-collection-month="1" aria-label="Mes siguiente">›</button>
    </div></header>
    <div class="collection-calendar-grid">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(label => `<span>${label}</span>`).join("")}
      ${'<span aria-hidden="true"></span>'.repeat(padding)}${calendar}</div>
  </section>`;
}

function collectionRows(rows, review = false) {
  const today = fieldToday();
  return rows.map(row => {
    const state = row.dueOn < today ? ["Vencido", "vencido"] : row.dueOn === today ? ["Hoy", "hoy"] : ["Programado", ""];
    return `<div class="panel-row"><a class="panel-row-main" href="${fieldLink("clientes", row.customerId)}">
      <strong class="panel-row-title">${esc(row.siteName)}</strong><small>${esc(row.dueOn)}${review ?
        (row.merchandiseRemaining ? " · " + fieldMoney(row.merchandiseRemaining) + " en consignación" : "") :
        " · " + fieldMoney(row.balance)}</small></a>
      ${fieldPill(...state)}</div>`;
  }).join("");
}

function fieldReceivables(data) {
  const today = fieldToday();
  const dues = data.dues.filter(row => !collectionDay || row.dueOn === collectionDay);
  const reviews = data.reviews.filter(row => !collectionDay || row.dueOn === collectionDay);
  const reminders = data.reminders.filter(row => collectionDay ? row.noticeOn === collectionDay : row.noticeOn >= today);
  const balance = data.dues.reduce((total, row) => total + row.balance, 0);
  return adminShell("Agenda de cobros", `<div class="panel-stack">${panelMetrics([
    { label: "Saldo agendado", value: fieldMoney(balance) },
    { label: "Vencen hoy", value: data.dues.filter(row => row.dueOn === today).length, tone: "gold" },
    { label: "Vencidos", value: data.dues.filter(row => row.dueOn < today).length, tone: "red" },
  ], "Indicadores de cobro")}
  <div class="panel-columns">${collectionCalendar(data)}
    <section class="panel-card"><header class="panel-panel-heading"><h2>${collectionDay ? esc(collectionDay) : "Vencimientos pendientes"}</h2>
      ${collectionDay ? '<button class="btn ghost" type="button" data-collection-day="">Ver todos</button>' : ""}</header>
      <div class="panel-list">${collectionRows(dues) || fieldEmpty("No hay cobros pendientes en esta vista.")}</div>
      ${reminders.length ? `<h3>Recordatorios de cobro</h3><div class="panel-list">${reminders.slice(0, collectionDay ? reminders.length : 12).map((row) =>
        `<a class="panel-row" href="${fieldLink("clientes", row.customerId)}"><span class="panel-row-main"><strong class="panel-row-title">${esc(row.siteName)}</strong>
        <small>Aviso ${esc(row.noticeOn)} · Cobro ${esc(row.dueOn)} · ${fieldMoney(row.balance)}</small></span></a>`).join("")}</div>` : ""}
      ${reviews.length ? `<h3>Revisión de consignaciones</h3><div class="panel-list">${collectionRows(reviews, true)}</div>` : ""}
    </section>
  </div>
  ${data.notifications.length ? `<section class="panel-card"><header class="panel-panel-heading"><h2>Avisos automáticos</h2></header>
    <div class="panel-list">${data.notifications.slice(0, 12).map(note => `<a class="panel-row" href="${esc(note.href)}">
      <div class="panel-row-main"><strong>${esc(note.title)}</strong><small>${esc(note.body)}</small></div>
      <span>${esc(collectionDelivery[note.delivery] || "")}</span></a>`).join("")}</div></section>` : ""}
  ${fieldIsAdmin() && data.undated.length ? `<section class="panel-card"><header class="panel-panel-heading"><h2>Ventas por completar</h2></header>
    <div class="panel-list">${data.undated.map(row => `<a class="panel-row" href="${fieldLink("clientes", row.customerId)}">
      <div class="panel-row-main"><strong>${esc(row.siteName)}</strong><small>Falta fecha acordada · ${fieldMoney(row.balance)}</small></div></a>`).join("")}</div></section>` : ""}
  ${fieldIsAdmin() ? `<details class="panel-card panel-disclosure"${data.calendarUrl ? " open" : ""}><summary>Calendario externo</summary>
    <p class="panel-meta">Suscríbete una vez al enlace privado para consultar fechas en tu calendario.</p>
    ${data.calendarUrl ? `<label>Enlace privado<input readonly data-collection-calendar-url value="${esc(data.calendarUrl)}"></label>
      <button class="btn ghost" type="button" data-copy-collection-calendar>Copiar enlace</button>` : ""}
    <form class="panel-subform" data-form="field-calendar-link"><input type="hidden" name="enabled" value="${!data.calendarUrl}">
      <button class="btn ghost" type="submit">${data.calendarUrl ? "Revocar enlace" : "Habilitar enlace privado"}</button></form></details>` : ""}
  </div>`, { description: "Consulta los cobros, sus recordatorios y las revisiones de consignación." });
}

document.addEventListener("click", (event) => {
  const date = event.target.closest("[data-collection-day]");
  if (date) {
    collectionDay = date.dataset.collectionDay;
    render();
  }
  const month = event.target.closest("[data-collection-month]");
  if (month) {
    const [year, number] = (collectionMonth || fieldToday().slice(0, 7)).split("-").map(Number);
    collectionMonth = new Date(Date.UTC(year, number - 1 + Number(month.dataset.collectionMonth), 1)).toISOString().slice(0, 7);
    collectionDay = "";
    render();
  }
  if (event.target.closest("[data-copy-collection-calendar]")) {
    const value = document.querySelector("[data-collection-calendar-url]");
    navigator.clipboard.writeText(value.value).then(() => toast("Enlace copiado"), () => value.select());
  }
});
