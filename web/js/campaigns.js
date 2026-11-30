function fieldCampaigns(data) {
  const channelName = (channel) => channel === "whatsapp" ? "WhatsApp" : "Correo";
  const list = data.campaigns.map((job) => `<div class="panel-row">
    <div class="panel-row-main"><strong>${esc(job.title)}</strong><small>${channelName(job.channel)} · ${esc(job.locality || job.scope)} · ${fieldDate(job.createdAt)}</small></div>
    <div class="panel-row-end"><strong>${esc(job.status)}</strong><small>${job.sent} de ${job.total} enviados · ${job.failed} fallidos · ${job.skipped} omitidos${job.uncertain ? " · " + job.uncertain + " por verificar" : ""}</small></div>
  </div>`).join("");
  return adminShell("Campañas", `<div class="panel-stack">
    <section class="panel-card"><h2>Nueva campaña</h2>
      <p class="panel-meta">WhatsApp ${data.channels.whatsapp ? "conectado" : "pendiente de Cloud API"} · Correo ${data.channels.email ? "conectado" : "pendiente de SMTP"}</p>
      <form class="form field-form" data-form="field-campaign">
        <label>Nombre de la campaña<input name="title" maxlength="100" required></label>
        <label>Canal<select name="channel"><option value="whatsapp">WhatsApp</option><option value="email">Correo electrónico</option></select></label>
        <label>Destinatarios<select name="scope"><option value="general">Todas las localidades</option><option value="ciudad">Ciudades</option><option value="pueblo">Pueblos</option></select></label>
        <label data-campaign-locality hidden>Buscar localidad<input name="locality" maxlength="100" placeholder="Por ejemplo Cali" disabled></label>
        <label data-campaign-channel="whatsapp">Plantilla de Meta aprobada<input name="template" maxlength="100" placeholder="nombre_de_la_plantilla" required></label>
        <label data-campaign-channel="whatsapp">Idioma de la plantilla<input name="language" maxlength="12" value="es_CO" required></label>
        <label data-campaign-channel="whatsapp">Variables del cuerpo (una por línea)<textarea name="variables" rows="3" maxlength="1200" placeholder="{nombre}"></textarea></label>
        <label data-campaign-channel="email" hidden>Asunto<input name="subject" maxlength="120" required disabled></label>
        <label data-campaign-channel="email" hidden>Mensaje<textarea name="message" maxlength="4000" rows="6" placeholder="Hola {nombre}" required disabled></textarea></label>
        <p data-campaign-preview role="status" class="panel-meta"></p>
        <div class="panel-form-actions">
          <button class="btn ghost" type="submit" value="preview">Revisar destinatarios</button>
          <button class="btn" type="submit" value="send" hidden>Confirmar envío</button>
        </div>
      </form>
    </section>
    <section class="panel-card"><header class="panel-panel-heading"><h2>Historial</h2>
      <button class="btn ghost" type="button" data-campaign-refresh>Actualizar estado</button></header>
      <div class="panel-list">${list || fieldEmpty("Aún no hay campañas.")}</div>
    </section></div>`, { description: "Filtra por localidad y contacta a clientes que autorizaron el canal." });
}

function invalidateCampaign(form) {
  delete form.dataset.fingerprint;
  delete form.dataset.requestId;
  form.querySelector('[value="send"]').hidden = true;
  form.querySelector("[data-campaign-preview]").textContent = "";
}

document.addEventListener("input", (event) => {
  const form = event.target.closest('[data-form="field-campaign"]');
  if (!form) return;
  invalidateCampaign(form);
  for (const label of form.querySelectorAll("[data-campaign-channel]")) {
    label.hidden = label.dataset.campaignChannel !== form.elements.channel.value;
    label.querySelector("input, textarea").disabled = label.hidden;
  }
  const locality = form.querySelector("[data-campaign-locality]");
  locality.hidden = form.elements.scope.value === "general";
  locality.querySelector("input").disabled = locality.hidden;
});

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-campaign-refresh]")) render();
});

async function submitFieldCampaign(form, data, submitter) {
  const preview = submitter?.value !== "send";
  if (!preview && !form.dataset.fingerprint) return;
  const result = await api(FIELD_API + "/campaigns", {
    method: "POST", body: { ...data, preview, fingerprint: form.dataset.fingerprint, requestId: form.dataset.requestId },
  });
  if (result.preview) {
    form.querySelector("[data-campaign-preview]").textContent =
      fieldCount(result.total, "destinatario autorizado", "destinatarios autorizados") +
      (result.ready ? "." : ". Conecta el proveedor del canal para enviar.");
    form.dataset.fingerprint = result.fingerprint;
    form.dataset.requestId = crypto.randomUUID();
    form.querySelector('[value="send"]').hidden = !result.total || !result.ready;
    return;
  }
  toast("Campaña puesta en cola");
  render();
}
