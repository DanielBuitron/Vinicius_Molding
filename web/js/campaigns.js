const campaignMedia = new WeakMap();
const CAMPAIGN_FILE_LIMIT = 8;
const CAMPAIGN_TOTAL_LIMIT = 18000000;
const CAMPAIGN_CHUNK = 640000;

function waRecipientPicker(contacts) {
  const sorted = contacts.slice().sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  return `<fieldset class="campaign-media wa-recipient-picker">
    <legend>Contactos guardados</legend>
    <div class="wa-contacts-tools">
      <input type="search" data-wa-find-recipient placeholder="Buscar por nombre o número" aria-label="Buscar destinatarios">
      <button type="button" class="btn ghost" data-wa-pick-visible>Seleccionar visibles</button>
    </div>
    <p class="panel-meta" data-wa-selection role="status">0 contactos seleccionados</p>
    <div class="wa-recipients-list">${sorted.map(({ jid, name, phone }) =>
      `<label data-wa-recipient><input type="checkbox" name="contactIds" value="${esc(jid)}"> <span>${esc(name)} ${phone ? "· +" + esc(phone) : ""}</span></label>`
    ).join("") || fieldEmpty("Todavía no hay contactos sincronizados.")}</div>
  </fieldset>`;
}

function waMediaFields() {
  return `<fieldset class="campaign-media">
    <legend>Fotos y videos</legend>
    <label>Adjuntar archivos<input name="attachments" type="file" accept=".jpg,.jpeg,.png,.mp4" multiple></label>
    <p class="panel-meta">Hasta 8 archivos y 18 MB en total. JPG o PNG de hasta 5 MB y MP4 de hasta 16 MB.</p>
    <div class="panel-list" data-campaign-media-list></div>
    <p class="panel-meta" data-campaign-media-progress role="status"></p>
  </fieldset>`;
}

function whatsappCampaignHistory(items) {
  return items.filter(job => job.channel === "whatsapp").map(job => `<div class="panel-row">
    <div class="panel-row-main"><strong>${esc(job.title)}</strong><small>${esc([job.department, job.locality].filter(Boolean).join(" · ") || (job.source === "contacts" ? "Contactos de WhatsApp" : "Clientes de Vinicius"))} · ${fieldDate(job.createdAt)}</small></div>
    <div class="panel-row-end"><strong>${esc(job.status)}</strong><small>${job.sent} de ${job.total} enviados · ${job.failed} fallidos · ${job.skipped} omitidos${job.partial ? " · " + job.partial + " parciales" : ""}${job.uncertain ? " · " + job.uncertain + " por verificar" : ""}</small></div>
  </div>`).join("") || fieldEmpty("Aún no hay envíos.");
}

function whatsappCampaigns(data, workspace) {
  const departments = [...new Set(data.locations.map(([department]) => department).filter(Boolean))];
  const cities = [...new Set(data.locations.map(([, city]) => city))];
  return `<div class="panel-stack">
    <section class="panel-card"><h2>Nuevo envío</h2>
      <p class="panel-meta">${workspace.account ? "Cuenta vinculada · +" + esc(workspace.phone) : "Vincula tu cuenta para enviar por WhatsApp."}</p>
      <form class="form field-form" data-form="field-campaign" data-wa-compose>
        <input type="hidden" name="channel" value="whatsapp">
        <input type="hidden" name="transport" value="session">
        <label>Nombre del envío<input name="title" maxlength="100" required></label>
        <label>Destinatarios<select name="source"><option value="customers">Clientes de Vinicius</option><option value="contacts">Contactos de WhatsApp</option></select></label>
        <fieldset class="campaign-media wa-location-filters" data-wa-locations>
          <legend>Filtrar clientes autorizados</legend>
          <label>Departamento<select name="department"><option value="">Todos</option>${departments.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join("")}</select></label>
          <label>Ciudad o municipio<select name="locality"><option value="">Todos</option>${cities.map(city =>
            `<option value="${esc(city)}" data-departments="${esc(JSON.stringify(data.locations.filter(row => row[1] === city).map(row => row[0])))}">${esc(city)}</option>`).join("")}</select></label>
        </fieldset>
        <div class="campaign-media" data-wa-contact-source hidden>${waRecipientPicker(workspace.contacts || [])}
          <label class="wa-check"><input type="checkbox" name="contactPermission" value="1"> Los contactos seleccionados autorizaron recibir este envío comercial.</label>
        </div>
        <label class="campaign-media">Mensaje<textarea name="message" maxlength="3000" rows="5" placeholder="Hola {nombre}"></textarea></label>
        ${waMediaFields()}
        <div class="campaign-media">
          <p data-campaign-preview role="status" class="panel-meta"></p>
          <div data-wa-preview-list></div>
        </div>
        <div class="panel-form-actions">
          <button class="btn ghost" type="submit" value="preview">Revisar destinatarios</button>
          <button class="btn" type="submit" value="send" hidden>Confirmar envío</button>
        </div>
      </form>
    </section>
    <section class="panel-card"><header class="panel-panel-heading"><h2>Historial de envíos</h2>
      <button class="btn ghost" type="button" data-campaign-refresh>Actualizar estado</button></header>
      <div class="panel-list" data-wa-campaign-history>${whatsappCampaignHistory(data.campaigns)}</div>
    </section>
  </div>`;
}

function whatsappStatusComposer(account) {
  return `<dialog class="wa-status-dialog" data-wa-status-dialog aria-labelledby="wa-status-title">
    <form data-form="wa-status">
      <input type="hidden" name="account" value="${esc(account)}">
      <input type="file" name="attachments" accept=".jpg,.jpeg,.png,.mp4" hidden>
      <header class="wa-status-header"><h2 id="wa-status-title">Publicar estado</h2>
        <button type="button" class="btn ghost" data-wa-status-close aria-label="Cerrar editor">×</button>
      </header>
      <div class="wa-status-options" data-wa-status-options>
        <button type="button" class="btn ghost" data-wa-status-media>Fotos y videos</button>
        <button type="button" class="btn ghost" data-wa-status-text>Texto</button>
      </div>
      <div class="wa-status-editor" data-wa-status-editor hidden>
        <div class="wa-status-preview" data-wa-status-preview></div>
        <div class="wa-status-fields">
          <label><span data-wa-status-label>Escribe tu estado</span>
            <textarea name="text" rows="2" maxlength="700"></textarea>
          </label>
          <label data-wa-status-color>Fondo <input type="color" name="backgroundColor" value="#422331"></label>
          <button type="button" class="btn ghost" data-wa-status-media data-wa-status-replace hidden>Cambiar archivo</button>
        </div>
        <details class="wa-status-audience">
          <summary>Audiencia <span data-wa-status-count></span></summary>
          <label>Compartir con <select name="audience">
            <option value="default">Audiencia de WhatsApp</option>
            <option value="selected">Elegir contactos</option>
          </select></label>
          <div data-wa-status-contacts hidden></div>
        </details>
      </div>
      <p data-status-feedback role="status"></p>
      <p data-campaign-media-progress role="status"></p>
      <footer class="wa-status-footer" data-wa-status-actions hidden>
        <button type="button" class="btn ghost" data-wa-status-close>Cancelar</button>
        <button type="submit" class="btn" disabled>Publicar</button>
      </footer>
    </form>
  </dialog>`;
}

async function openWhatsappStatus(dialog) {
  const form = dialog.querySelector("form");
  const feedback = form.querySelector("[data-status-feedback]");
  const button = form.querySelector('button[type="submit"]');
  const fileInput = form.elements.attachments;
  const preview = form.querySelector("[data-wa-status-preview]");
  const color = form.elements.backgroundColor;
  const audience = form.elements.audience;
  const contacts = form.querySelector("[data-wa-status-contacts]");
  let mediaUrl = "";
  let ready = false;
  let mode = "";

  const refresh = () => {
    button.disabled = !ready || !!form.dataset.pending ||
      (mode === "text" && !form.elements.text.value.trim()) || (mode === "media" && !fileInput.files.length);
    if (mode === "text") {
      preview.style.backgroundColor = color.value;
      preview.textContent = form.elements.text.value || "Tu texto aparecerá aquí";
    }
  };
  const showEditor = kind => {
    mode = kind;
    form.dataset.statusKind = kind;
    form.querySelector("[data-wa-status-options]").hidden = true;
    form.querySelector("[data-wa-status-editor]").hidden = false;
    form.querySelector("[data-wa-status-actions]").hidden = false;
    form.querySelector("[data-wa-status-label]").textContent = kind === "text" ? "Escribe tu estado" : "Añadir comentario";
    form.querySelector("[data-wa-status-color]").hidden = kind !== "text";
    form.querySelector("[data-wa-status-replace]").hidden = kind === "text";
    preview.style.backgroundColor = "";
    refresh();
    form.elements.text.focus();
  };

  dialog.addEventListener("close", () => {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    // Recreate the empty composer for the next post.
    if (dialog.isConnected) dialog.outerHTML = whatsappStatusComposer(form.elements.account.value);
  }, { once: true });
  dialog.addEventListener("cancel", event => {
    if (form.dataset.pending) event.preventDefault();
  });
  form.addEventListener("click", event => {
    if (form.dataset.pending) return;
    if (event.target.closest("[data-wa-status-close]")) dialog.close();
    if (event.target.closest("[data-wa-status-media]")) fileInput.click();
    if (event.target.closest("[data-wa-status-text]")) showEditor("text");
  });
  form.addEventListener("input", refresh);
  audience.addEventListener("change", () => { contacts.hidden = audience.value !== "selected"; });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    const video = /\.mp4$/i.test(file.name);
    if ((!video && !/\.(jpe?g|png)$/i.test(file.name)) || !file.size || file.size > (video ? 16000000 : 5000000)
        || file.name.length > 120) {
      fileInput.value = "";
      if (mediaUrl) {
        URL.revokeObjectURL(mediaUrl);
        mediaUrl = "";
        preview.replaceChildren();
      }
      feedback.textContent = "Elige una foto JPG o PNG hasta 5 MB, o un video MP4 hasta 16 MB.";
      refresh();
      return;
    }
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = URL.createObjectURL(file);
    const item = document.createElement(video ? "video" : "img");
    if (video) {
      item.controls = true;
      item.playsInline = true;
      item.preload = "metadata";
    } else item.alt = "Vista previa de la foto del estado";
    item.src = mediaUrl;
    preview.replaceChildren(item);
    showEditor("media");
    if (ready) feedback.textContent = "";
  });
  dialog.showModal();
  feedback.textContent = "Consultando la audiencia de WhatsApp…";
  try {
    const query = new URLSearchParams({ account: form.elements.account.value });
    const data = await api("/api/admin/whatsapp/status-audience?" + query);
    if (!dialog.open || !dialog.isConnected) return;
    const rows = data.contacts || [];
    ready = rows.length > 0;
    contacts.innerHTML = waRecipientPicker(rows);
    form.querySelector("[data-wa-status-count]").textContent = fieldCount(rows.length, "contacto", "contactos");
    feedback.textContent = ready ? "" : "No hay contactos disponibles en tu audiencia de WhatsApp.";
    refresh();
  } catch (error) {
    feedback.textContent = error.message;
  }
}


function invalidateCampaign(form) {
  form.dataset.campaignRevision = String(Number(form.dataset.campaignRevision || 0) + 1);
  delete form.dataset.fingerprint;
  delete form.dataset.requestId;
  form.querySelector('[value="send"]').hidden = true;
  form.querySelector("[data-campaign-preview]").textContent = "";
  form.querySelector("[data-wa-preview-list]").textContent = "";
}

function syncCampaignFields(form) {
  const byContact = form.elements.source.value === "contacts";
  form.querySelector("[data-wa-locations]").disabled = byContact;
  form.querySelector("[data-wa-locations]").hidden = byContact;
  const contactSource = form.querySelector("[data-wa-contact-source]");
  contactSource.hidden = !byContact;
  form.elements.contactPermission.required = byContact;
  form.elements.contactPermission.disabled = !byContact;
  const department = form.elements.department.value;
  const cities = form.elements.locality;
  for (const option of cities.options) {
    option.disabled = Boolean(option.value && department && !JSON.parse(option.dataset.departments).includes(department));
    option.hidden = option.disabled;
  }
  if (cities.selectedOptions[0]?.disabled) cities.value = "";
}

function waSearchKey(value) {
  return String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function updateWaSelection(form) {
  const selection = form.querySelector("[data-wa-selection]");
  if (selection) {
    selection.textContent = fieldCount(form.querySelectorAll('[name="contactIds"]:checked').length,
      "contacto seleccionado", "contactos seleccionados");
  }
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
  const input = event.target;
  if (input.matches("[data-wa-chat-search]")) {
    VM.waSearch = input.value;
    const search = waSearchKey(VM.waSearch);
    for (const button of document.querySelectorAll("[data-wa-chat-option]")) {
      button.hidden = !button.dataset.waChatOption.includes(search);
    }
    return;
  }
  if (input.matches("[data-wa-find-recipient]")) {
    const filter = waSearchKey(input.value);
    for (const label of input.closest("fieldset").querySelectorAll("[data-wa-recipient]")) {
      label.hidden = !waSearchKey(label.textContent).includes(filter);
    }
    return;
  }
  if (input.name === "contactIds" && input.form) updateWaSelection(input.form);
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
  const pick = event.target.closest("[data-wa-pick-visible]");
  if (pick) {
    const checks = [...pick.closest("fieldset").querySelectorAll('[data-wa-recipient]:not([hidden]) input')];
    const selected = !checks.every(input => input.checked);
    checks.forEach(input => { input.checked = selected; });
    updateWaSelection(pick.form);
    if (pick.form.dataset.form === "field-campaign") invalidateCampaign(pick.form);
  }
  if (event.target.closest("[data-campaign-refresh]")) {
    api(FIELD_API + "/campaigns").then(data => {
      const list = document.querySelector("[data-wa-campaign-history]");
      if (list) list.innerHTML = whatsappCampaignHistory(data.campaigns);
    }).catch(error => toast(error.message));
  }
  const statusDialog = event.target.closest("[data-wa-status-open]") &&
    document.querySelector("[data-wa-status-dialog]:not([open])");
  if (statusDialog) openWhatsappStatus(statusDialog);
  const button = event.target.closest("[data-campaign-remove]");
  if (button) {
    const form = button.form;
    showCampaignFiles(form, (campaignMedia.get(form) || []).filter((_, index) => index !== Number(button.dataset.campaignRemove)));
    form.elements.attachments.focus();
  }
});

window.addEventListener("hashchange", () => document.querySelector("[data-wa-status-dialog][open]")?.close());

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
  if (!data.message.trim() && !files.length) throw new Error("Escribe un mensaje o agrega una foto o un video.");
  const contactIds = data.source === "contacts" ? new FormData(form).getAll("contactIds") : [];
  if (data.source === "contacts" && (!contactIds.length || !data.contactPermission)) {
    throw new Error("Selecciona los contactos y confirma que autorizaron el envío.");
  }
  if (files.length && !await uploadCampaignFiles(form, files, revision)) return;
  const result = await api(FIELD_API + "/campaigns", {
    method: "POST", body: { ...data, contactIds, preview, mediaIds: files.map(item => item.id),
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
      (result.ready ? "." : ". Vincula la cuenta de WhatsApp para enviar.");
    form.querySelector("[data-wa-preview-list]").innerHTML = result.recipients?.length ?
      "<ul>" + result.recipients.map(row => `<li>${esc(row.name)} · ${esc(row.address.includes("@") ? "Contacto de WhatsApp" : row.address)}</li>`).join("") + "</ul>" : "";
    form.dataset.fingerprint = result.fingerprint;
    form.dataset.requestId = crypto.randomUUID();
    form.querySelector('[value="send"]').hidden = !result.total || !result.ready;
    return;
  }
  toast("Campaña puesta en cola");
  render();
}

async function waUploadSelection(form) {
  const files = Array.from(form.elements.attachments?.files || []);
  if (!files.length) return [];
  if (files.length > CAMPAIGN_FILE_LIMIT ||
      files.reduce((sum, file) => sum + file.size, 0) > CAMPAIGN_TOTAL_LIMIT ||
      files.some(file => !/\.(jpg|jpeg|png|mp4)$/i.test(file.name) || !file.size ||
        file.size > (/\.mp4$/i.test(file.name) ? 16000000 : 5000000))) {
    throw new Error("Revisa los archivos. Se aceptan fotos JPG o PNG de hasta 5 MB y videos MP4 de hasta 16 MB.");
  }
  const uploads = files.map(file => ({ file, id: crypto.randomUUID(), offset: 0 }));
  if (!await uploadCampaignFiles(form, uploads, form.dataset.campaignRevision)) throw new Error("La carga se interrumpió.");
  return uploads.map(item => item.id);
}
