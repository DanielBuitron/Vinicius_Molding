const campaignMedia = new WeakMap();
const CAMPAIGN_FILE_LIMIT = 8;
const CAMPAIGN_TOTAL_LIMIT = 18000000;
const CAMPAIGN_CHUNK = 640000;

function fieldCampaigns(data) {
  const desktop = !fieldAppMobile();
  const channelName = (channel) => channel === "whatsapp" ? "WhatsApp" : "Correo";
  const list = data.campaigns.map((job) => `<div class="panel-row">
    <div class="panel-row-main"><strong>${esc(job.title)}</strong><small>${channelName(job.channel)} · ${esc(job.locality || job.scope)} · ${fieldDate(job.createdAt)}</small></div>
    <div class="panel-row-end"><strong>${esc(job.status)}</strong><small>${job.sent} de ${job.total} enviados · ${job.failed} fallidos · ${job.skipped} omitidos${job.partial ? " · " + job.partial + " parciales" : ""}${job.uncertain ? " · " + job.uncertain + " por verificar" : ""}</small>
    ${job.attachments ? `<small>${fieldCount(job.attachments, "archivo adjunto", "archivos adjuntos")}</small>` : ""}</div>
  </div>`).join("");
  return adminShell("Campañas", `<div class="panel-stack">
    <section class="panel-card"><h2>Nueva campaña</h2>
      <p class="panel-meta">${desktop ? `WhatsApp ${data.channels.whatsapp ? "conectado" : "pendiente de Cloud API"} · ` : ""}Correo ${data.channels.email ? "conectado" : "pendiente de SMTP"}</p>
      ${desktop ? "" : '<p class="panel-meta">Las campañas de WhatsApp se gestionan desde un computador.</p>'}
      <form class="form field-form" data-form="field-campaign">
        <label>Nombre de la campaña<input name="title" maxlength="100" required></label>
        <label>Canal<select name="channel">${desktop ? '<option value="whatsapp">WhatsApp</option>' : ""}<option value="email">Correo electrónico</option></select></label>
        <label>Destinatarios<select name="scope"><option value="general">Todas las localidades</option><option value="ciudad">Ciudades</option><option value="pueblo">Pueblos</option></select></label>
        <label data-campaign-locality hidden>Buscar localidad<input name="locality" maxlength="100" placeholder="Por ejemplo Cali" disabled></label>
        <label data-campaign-channel="whatsapp" data-campaign-template="text">Plantilla de Meta aprobada<input name="template" maxlength="100" placeholder="nombre_de_la_plantilla" required></label>
        <label data-campaign-channel="whatsapp" data-campaign-template="image" hidden>Plantilla aprobada para fotos<input name="imageTemplate" maxlength="100" placeholder="plantilla_con_imagen" required disabled></label>
        <label data-campaign-channel="whatsapp" data-campaign-template="video" hidden>Plantilla aprobada para videos<input name="videoTemplate" maxlength="100" placeholder="plantilla_con_video" required disabled></label>
        <label data-campaign-channel="whatsapp">Idioma de la plantilla<input name="language" maxlength="12" value="es_CO" required></label>
        <label data-campaign-channel="whatsapp">Variables del cuerpo (una por línea)<textarea name="variables" rows="3" maxlength="1200" placeholder="{nombre}"></textarea></label>
        <label data-campaign-channel="email" hidden>Asunto<input name="subject" maxlength="120" required disabled></label>
        <label data-campaign-channel="email" hidden>Mensaje<textarea name="message" maxlength="4000" rows="6" placeholder="Hola {nombre}" required disabled></textarea></label>
        <fieldset class="campaign-media">
          <legend>Fotos y videos</legend>
          <label>Adjuntar archivos<input name="attachments" type="file" accept=".jpg,.jpeg,.png,.mp4" multiple aria-describedby="campaign-attachment-help"></label>
          <p class="panel-meta" id="campaign-attachment-help">Hasta 8 archivos y 18 MB en total. JPG o PNG de hasta 5 MB y MP4 de hasta 16 MB.</p>
          <p class="panel-meta" data-campaign-media-hint hidden>WhatsApp envía un mensaje por archivo. Usa plantillas aprobadas con el encabezado de imagen o video que corresponda.</p>
          <div class="panel-list" data-campaign-media-list></div>
          <p class="panel-meta" data-campaign-media-progress role="status"></p>
        </fieldset>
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
  form.dataset.campaignRevision = String(Number(form.dataset.campaignRevision || 0) + 1);
  delete form.dataset.fingerprint;
  delete form.dataset.requestId;
  form.querySelector('[value="send"]').hidden = true;
  form.querySelector("[data-campaign-preview]").textContent = "";
}

function syncCampaignFields(form) {
  const files = campaignMedia.get(form) || [];
  const whatsapp = form.elements.channel.value === "whatsapp";
  for (const label of form.querySelectorAll("[data-campaign-channel]")) {
    const template = label.dataset.campaignTemplate;
    const useTemplate = !template || (template === "text" ? !files.length : files.some(item => item.kind === template));
    label.hidden = label.dataset.campaignChannel !== form.elements.channel.value || !useTemplate;
    label.querySelector("input, textarea").disabled = label.hidden;
  }
  const locality = form.querySelector("[data-campaign-locality]");
  locality.hidden = form.elements.scope.value === "general";
  locality.querySelector("input").disabled = locality.hidden;
  form.querySelector("[data-campaign-media-hint]").hidden = !whatsapp || !files.length;
}

function showCampaignFiles(form, files) {
  campaignMedia.set(form, files);
  const list = form.querySelector("[data-campaign-media-list]");
  list.innerHTML = files.map(({ file }, index) => `<div class="panel-row"><div class="panel-row-main">
    <strong>${esc(file.name)}</strong><small>${(file.size / 1000000).toLocaleString("es-CO", { maximumFractionDigits: 2 })} MB</small></div>
    <button class="btn ghost" type="button" data-campaign-remove="${index}" aria-label="Quitar ${esc(file.name)}">Quitar</button></div>`).join("");
  form.querySelector("[data-campaign-media-progress]").textContent = "";
  invalidateCampaign(form);
  syncCampaignFields(form);
}

document.addEventListener("input", (event) => {
  const form = event.target.closest('[data-form="field-campaign"]');
  if (!form || event.target.name === "attachments") return;
  invalidateCampaign(form);
  syncCampaignFields(form);
});

document.addEventListener("change", (event) => {
  const input = event.target;
  if (!input.matches('[data-form="field-campaign"] input[name="attachments"]')) return;
  const form = input.form;
  const progress = form.querySelector("[data-campaign-media-progress]");
  const current = campaignMedia.get(form) || [];
  const files = Array.from(input.files);
  input.value = "";
  const newFiles = [];
  for (const file of files) {
    const kind = /\.mp4$/i.test(file.name) ? "video" : /\.(jpg|jpeg|png)$/i.test(file.name) ? "image" : "";
    if (!kind || !file.size || file.size > (kind === "video" ? 16000000 : 5000000) || file.name.length > 120) {
      progress.textContent = "Revisa el formato, tamaño o nombre de " + file.name + ".";
      return;
    }
    if (![...current, ...newFiles].some(item => item.file.name === file.name && item.file.size === file.size &&
        item.file.lastModified === file.lastModified)) newFiles.push({ file, kind, id: crypto.randomUUID(), offset: 0 });
  }
  const next = [...current, ...newFiles];
  if (next.length > CAMPAIGN_FILE_LIMIT || next.reduce((total, item) => total + item.file.size, 0) > CAMPAIGN_TOTAL_LIMIT) {
    progress.textContent = "Selecciona hasta 8 archivos que sumen 18 MB.";
    return;
  }
  showCampaignFiles(form, next);
});

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-campaign-refresh]")) render();
  const button = event.target.closest("[data-campaign-remove]");
  if (button) {
    const form = button.form;
    showCampaignFiles(form, (campaignMedia.get(form) || []).filter((_, index) => index !== Number(button.dataset.campaignRemove)));
    form.elements.attachments.focus();
  }
});

async function uploadCampaignFiles(form, files, revision) {
  const progress = form.querySelector("[data-campaign-media-progress]");
  for (const item of files) {
    while (item.offset < item.file.size) {
      if (!form.isConnected || revision !== form.dataset.campaignRevision) return false;
      const part = item.file.slice(item.offset, item.offset + CAMPAIGN_CHUNK);
      progress.textContent = "Subiendo " + item.file.name + "… " + Math.floor(item.offset / item.file.size * 100) + "%";
      const result = await api(FIELD_API + "/campaigns/media", {
        method: "POST", body: { uploadId: item.id, name: item.file.name, total: item.file.size, offset: item.offset, chunk: await fileBase64(part) },
      });
      if (!Number.isInteger(result.offset) || result.offset <= item.offset ||
          result.offset > item.file.size || (result.offset === item.file.size && !result.complete)) {
        throw new Error("La carga quedó incompleta. Vuelve a seleccionar el archivo.");
      }
      item.offset = result.offset;
    }
  }
  if (revision !== form.dataset.campaignRevision) return false;
  progress.textContent = fieldCount(files.length, "archivo listo", "archivos listos");
  return true;
}

async function submitFieldCampaign(form, data, submitter) {
  const preview = submitter?.value !== "send";
  if (!preview && !form.dataset.fingerprint) return;
  const revision = form.dataset.campaignRevision;
  const files = campaignMedia.get(form) || [];
  if (files.length && !await uploadCampaignFiles(form, files, revision)) return;
  const result = await api(FIELD_API + "/campaigns", {
    method: "POST", body: { ...data, preview, mediaIds: files.map(item => item.id),
      fingerprint: form.dataset.fingerprint, requestId: form.dataset.requestId },
  });
  if (result.preview) {
    if (!form.isConnected || revision !== form.dataset.campaignRevision) return;
    const packageLabel = result.attachments ? " · " + (data.channel === "whatsapp"
      ? fieldCount(result.messagesPerRecipient, "mensaje por persona", "mensajes por persona")
      : fieldCount(result.attachments, "archivo adjunto por correo", "archivos adjuntos por correo")) : "";
    form.querySelector("[data-campaign-preview]").textContent =
      fieldCount(result.total, "destinatario autorizado", "destinatarios autorizados") +
      packageLabel +
      (result.ready ? "." : ". Conecta el proveedor del canal para enviar.");
    form.dataset.fingerprint = result.fingerprint;
    form.dataset.requestId = crypto.randomUUID();
    form.querySelector('[value="send"]').hidden = !result.total || !result.ready;
    return;
  }
  toast("Campaña puesta en cola");
  render();
}
