const WEBSITE_TEXT_AREAS = [
  ["inicio", "Inicio", [
    ["Presentación", ["inicio.slogan", "inicio.kicker", "inicio.intro", "inicio.scroll", "inicio.stages"]],
    ["Descubre tu estilo", ["inicio.discover", "inicio.question", "inicio.natural", "inicio.texture", "inicio.control",
      "inicio.structure", "inicio.care", "inicio.product", "inicio.add", "inicio.all"]],
    ["Recomendaciones y modo de uso", ["inicio.use", "inicio.waxBenefit", "inicio.shampooBenefit", "inicio.useShampoo",
      "inicio.useDry", "inicio.useSemiDry", "inicio.usePaste"]],
    ...["Caja", "Envase", "Abierto", "Textura"].map((label, index) => [`Apertura · ${label}`, [`inicio.escena.${index}.`]]),
  ]],
  ["navegacion", "Menú y pie de página", [
    ["Menú superior", ["nav."]], ["Pie de página", ["footer."]],
  ]],
  ["catalogo", "Catálogo y fichas", [
    ["Catálogo", ["catalog.heading", "catalog.title", "catalog.empty", "catalog.categories", "catalog.count", "catalog.rating", "catalog.orders"]],
    ["Búsqueda y filtros", ["catalog.search", "catalog.sort", "catalog.sort.", "catalog.all", "catalog.need", "catalog.need."]],
    ["Categorías del catálogo", ["cat."]],
    ["Tarjetas y combos", ["catalog.add", "catalog.addNamed", "catalog.view", "catalog.includes", "catalog.component.", "catalog.benefit."]],
    ["Ficha y disponibilidad", ["product.", "stock."]],
    ["Galería de fotos", ["gallery.", "catalog.prev", "catalog.next"]], ["Empaque en 3D", ["package."]],
  ]],
  ["compras", "Carrito, pedidos y WhatsApp", [
    ["Carrito", ["cart."]], ["Confirmación de pedido", ["checkout.", "order."]],
    ["Catálogo de WhatsApp", ["shop."]], ["Contacto y mensajes", ["contact.", "wa."]],
  ]],
  ["testimonios", "Testimonios", [
    ["Valoraciones", ["voices."]], ["Formulario de reseña", ["rating."]],
    ...TESTIMONIOS.map((_, index) => [`Testimonio ${index + 1}`, [`review.${index}.`]]),
  ]],
  ["marca", "Marca y buscadores", [
    ["Identidad de marca", ["brand."]], ["Títulos y descripción del sitio", ["title.", "seo."]],
    ["Presentación 3D", ["home."]],
  ]],
];
const WEBSITE_TEXT_LABELS = {
  "inicio.slogan": "Título principal",
  "inicio.kicker": "Texto sobre el título principal",
  "inicio.intro": "Texto introductorio",
  "inicio.scroll": "Botón para recorrer la presentación",
  "inicio.stages": "Nombre del selector de pasos",
  "inicio.discover": "Título de Descubre tu estilo",
  "inicio.question": "Pregunta del recomendador",
  "inicio.waxBenefit": "Beneficio de la cera moldeadora",
  "inicio.shampooBenefit": "Beneficio del shampoo",
  "inicio.useShampoo": "Cómo aplicar el shampoo",
  "inicio.useDry": "Cómo aplicar en cabello seco",
  "inicio.useSemiDry": "Cómo aplicar en cabello seco o semiseco",
  "inicio.usePaste": "Cómo aplicar la pasta moldeadora",
  "catalog.heading": "Título del catálogo",
  "catalog.includes": "Título de los productos incluidos",
  "footer.blurb": "Presentación al pie de página",
  "nav.login": "Enlace de inicio de sesión",
  "title.home": "Título del sitio en la pestaña",
  "seo.description": "Descripción para buscadores",
  "voices.ordersValue": "Número de pedidos mostrado",
  "voices.ratingValue": "Valor de la calificación",
  "voices.originalValue": "Porcentaje junto a productos originales",
  "checkout.fine": "Instrucciones antes de abrir WhatsApp",
  "shop.lede": "Introducción del catálogo de WhatsApp",
  "shop.doneText": "Mensaje de cotización enviada",
};
const WEBSITE_LAYOUT_NAMES = {
  home: "Pantalla de inicio", menu: "Menú superior", catalog: "Categorías del catálogo", footer: "Pie de página",
};
const WEBSITE_SECTION_NAMES = {
  presentacion: "Presentación de la marca", estilo: "Descubre tu estilo", inicio: "Inicio", catalogo: "Catálogo",
  testimonios: "Testimonios", login: "Iniciar sesión", marca: "Marca", enlaces: "Enlaces", asesor: "Asesor",
  redes: "Redes sociales", idioma: "Idioma y moneda",
};

function websiteEditorDefaults(lang) {
  const defaults = websiteTextDefaults(lang);
  const language = ["es", "en", "zh"].indexOf(lang);
  for (const [key, translations] of Object.entries(CAMPAIGN_COPY)) defaults["inicio." + key] = translations[language];
  defaults["inicio.slogan"] = defaults["inicio.slogan"].replaceAll("|", "\n");
  CAMPAIGN_STORY.forEach((scene, index) => {
    for (const field of ["label", "title", "text"]) defaults[`inicio.escena.${index}.${field}`] = scene[field][language];
  });
  TESTIMONIOS.forEach((review, index) => {
    for (const field of ["name", "text", "product"]) defaults[`review.${index}.${field}`] = review[field];
  });
  delete defaults["title.panel"];
  return defaults;
}

function websiteTextLabel(key, spanish) {
  if (WEBSITE_TEXT_LABELS[key]) return WEBSITE_TEXT_LABELS[key];
  if (key.startsWith("inicio.escena.")) return { label: "Nombre del paso", title: "Título del paso", text: "Descripción del paso" }[key.split(".").at(-1)];
  if (key.startsWith("review.")) return { name: "Nombre", product: "Producto", text: "Testimonio" }[key.split(".").at(-1)];
  const original = spanish.replaceAll("<br>", " ").replace(/\s+/g, " ");
  return original.length > 66 ? original.slice(0, 65).replace(/\s+\S*$/, "") + "…" : original;
}

function websiteTextRows(website, lang, entries, context = false) {
  return entries.map(({ key, label, original, path }) => {
    const value = website.texts[lang]?.[key] || original;
    const placeholders = [...new Set(original.match(/\{\w+\}/g) || [])];
    return `<details class="website-copy-row" name="website-copy" data-website-copy-row>
      <summary><span class="website-copy-info">
        ${context ? `<small>${esc(path)}</small>` : ""}
        <strong>${esc(label)}</strong>
        <span data-website-copy-preview${value === label ? " hidden" : ""}>${esc(value)}</span>
      </span><span class="website-copy-action" aria-hidden="true"><span>Editar</span><span>Cerrar</span></span></summary>
      <div class="website-copy-field">
        <textarea name="${esc(key)}" aria-label="${esc(label)}" data-website-copy maxlength="1000" rows="${value.length > 105 ? 5 : 3}">${esc(value)}</textarea>
        <div class="website-copy-foot">
          ${placeholders.length ? `<small>Conserva ${esc(placeholders.join(", "))} para insertar los datos automáticamente.</small>` : ""}
          <button type="button" class="btn ghost small" data-website-copy-reset${website.texts[lang]?.[key] ? "" : " hidden"}>Restaurar original</button>
        </div>
      </div>
    </details>`;
  }).join("");
}

function websiteOrderRow(id, label, visible) {
  return `<li data-website-row="${esc(id)}"><strong>${esc(label)}</strong><div class="field-actions">
    ${typeof visible === "boolean" ? `<label><input type="checkbox" data-website-visible ${visible ? "checked" : ""}> Visible</label>` : ""}
    <button type="button" class="btn ghost small" data-website-move="-1" aria-label="Subir ${esc(label)}">↑</button>
    <button type="button" class="btn ghost small" data-website-move="1" aria-label="Bajar ${esc(label)}">↓</button></div></li>`;
}

function websiteBundleRows(products, website) {
  const bundles = products.filter(row => ["kits", "combos"].includes(row.category));
  const ranks = new Map(website.bundleOrder.map((id, index) => [id, index]));
  return bundles.sort((a, b) => (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size))
    .map(row => websiteOrderRow(row.id, row.name)).join("");
}

function websiteProductIndex(inventory) {
  const byId = new Map(CATALOG_ADDITIONS.map(row => [row.id, { ...row, fallback: true }]));
  for (const row of inventory) {
    if (!LEGACY_ACCESSORIES.has(row.id)) byId.set(row.id, catalogEntry(row));
  }
  return [...byId.values()];
}

function websiteProductOptions(products, selected = "") {
  return products.slice().sort((a, b) => a.name.localeCompare(b.name, "es")).map(row =>
    `<option value="${esc(row.id)}"${row.id === selected ? " selected" : ""}>${esc(row.name)}</option>`).join("");
}

function websiteComponentRow(products, comboId, [id, count = 1, presentation = ""] = []) {
  const options = products.filter(row => row.id !== comboId && !["kits", "combos"].includes(row.category));
  if (id && !options.some(row => row.id === id)) options.push({ id, name: id });
  return `<div class="website-component" data-website-component>
    <label>Producto<select name="component" required><option value="">Elige un producto</option>${websiteProductOptions(options, id)}</select></label>
    <label>Cantidad<input name="quantity" type="number" min="1" max="99" value="${count}" required></label>
    <label>Presentación<select name="presentation">${[["", "Normal"], ["box", "En caja"], ["jar", "En envase"], ["skinRoller", "Skin Roller"]]
      .map(([value, label]) => `<option value="${value}"${value === presentation ? " selected" : ""}>${label}</option>`).join("")}</select></label>
    <button type="button" class="btn ghost small" data-website-remove>Quitar</button>
  </div>`;
}

function websiteProductForm(row, products, bundle) {
  const item = row || {};
  const contents = item.bundleContents || BUNDLE_CONTENTS[item.id] || [];
  return `<form class="website-product-form" data-website-product="${bundle ? "bundle" : "product"}" data-id="${esc(item.id || "")}">
    <h3>${esc(item.name || "Nuevo combo")}</h3>
    <div class="website-fields">
      <label>Nombre<input name="name" value="${esc(item.name || "")}" minlength="2" maxlength="120" required></label>
      ${bundle ? `<label>Categoría<select name="category"><option value="combos">Combos</option>
        <option value="kits"${item.category === "kits" ? " selected" : ""}>Kits</option></select></label>` : ""}
      ${bundle ? `<label>Precio en pesos<input name="price" type="number" min="0" max="999999999" value="${item.price || ""}" placeholder="Consultar por WhatsApp"></label>
        <label>Unidades disponibles<input name="stock" type="number" min="0" max="999999" value="${item.stock || 0}" required></label>
      ` : [["line", "Línea"], ["finish", "Acabado"], ["size", "Presentación"], ["sku", "Referencia"]].map(([key, label]) =>
        `<label>${label}<input name="${key}" maxlength="80" value="${esc(item[key] || "")}"></label>`).join("")}
      <label class="website-wide">Descripción breve<textarea name="summary" maxlength="240" rows="2">${esc(item.summary || "")}</textarea></label>
      <label class="website-wide">Descripción de la ficha<textarea name="description" maxlength="800" rows="3">${esc(item.description || "")}</textarea></label>
      <label class="website-visible"><input type="checkbox" name="active" ${item.active !== false ? "checked" : ""}> Mostrar en el catálogo</label>
    </div>
    ${bundle ? `<fieldset class="website-bundle"><legend>Productos incluidos</legend>
      <div data-website-components>${contents.map(component => websiteComponentRow(products, item.id, component)).join("")}</div>
      <button type="button" class="btn ghost small" data-website-add>Agregar producto</button></fieldset>` : ""}
    <div class="field-actions">
      <button class="btn primary" type="submit">Guardar ${bundle ? "combo" : "ficha"}</button>
      ${item.id && !item.fallback ? `<a class="btn ghost" href="#/panel/inventario/${esc(item.id)}">Editar fotos en Inventario</a>` : ""}
      ${item.id && item.active !== false ? `<a class="btn ghost" href="#/producto/${esc(item.id)}" target="_blank" rel="noopener">Ver ficha publicada</a>` : ""}
    </div>
    <p class="panel-meta" data-website-product-feedback role="status"></p>
  </form>`;
}

function viewWebsiteEditor(website) {
  const categoryNames = Object.fromEntries(localizedCatalog().map(row => [row.id, row.name]));
  return adminShell("Personalización de página web", `<div class="panel-stack website-editor" data-website-editor>
    <nav class="website-tabs" aria-label="Personalización de página web">
      ${[["texts", "Textos"], ["layout", "Organización"], ["bundles", "Combos y kits"], ["products", "Fichas de producto"]].map(([id, label]) =>
        `<button type="button" class="btn ghost" data-website-tab="${id}" aria-pressed="${id === "texts"}">${label}</button>`).join("")}
    </nav>
    <section class="panel-card website-text-panel" data-website-panel="texts" aria-labelledby="website-text-title">
      <header class="website-toolbar">
        <h2 id="website-text-title">Textos de la tienda</h2>
        <div class="website-text-tools">
          <label>Buscar<input type="search" data-website-search placeholder="Ej. título principal"></label>
          <label>Idioma<select data-website-language><option value="es">Español</option><option value="en">Inglés</option><option value="zh">Chino</option></select></label>
        </div>
      </header>
      <div class="website-text-workspace">
        <nav class="website-text-nav" aria-label="Partes de la tienda" data-website-text-nav>
          ${WEBSITE_TEXT_AREAS.map(([id, title], index) => `<button type="button" data-website-area="${id}" aria-pressed="${index === 0}">${title}</button>`).join("")}
        </nav>
        <label class="website-mobile-areas">Sección<select data-website-area-select>
          ${WEBSITE_TEXT_AREAS.map(([id, title]) => `<option value="${id}">${title}</option>`).join("")}
        </select></label>
        <div class="website-copy-workspace">
          <div class="website-copy-heading">
            <h3 data-website-copy-title>Inicio</h3>
            <label data-website-subsections>Parte de la página<select data-website-subsection></select></label>
          </div>
          <div class="website-copy-list" data-website-texts></div>
        </div>
      </div>
    </section>
    <section class="panel-card" data-website-panel="layout" hidden>
      <header class="website-toolbar"><h2>Orden y visibilidad</h2>
        <label>Sección<select data-website-layout-select>${Object.entries({ ...WEBSITE_LAYOUT_NAMES, social: "Enlaces de redes sociales" })
          .map(([group, label]) => `<option value="${group}">${label}</option>`).join("")}</select></label>
      </header>
      <div class="website-layout-workspace">
        ${Object.entries(WEBSITE_LAYOUT_NAMES).map(([group, label]) => `<div data-website-layout-panel="${group}"${group === "home" ? "" : " hidden"}>
          <h3>${label}</h3><ol class="website-order" data-website-order="${group}">
          ${websiteLayout(group, website).map(({ id, visible }) => websiteOrderRow(id, categoryNames[id] || WEBSITE_SECTION_NAMES[id], visible)).join("")}</ol>
        </div>`).join("")}
        <div data-website-layout-panel="social" hidden>
          <h3>Enlaces de redes sociales</h3><div class="website-fields">${Object.entries(WEBSITE_SOCIAL).map(([key, fallback]) =>
            `<label>${key === "instagram" ? "Instagram" : "TikTok"}<input type="url" data-website-social="${key}" value="${esc(website.social[key] ?? fallback)}"></label>`).join("")}</div>
        </div>
      </div>
    </section>
    <section class="panel-card" data-website-panel="bundles" hidden>
      <header class="website-toolbar"><h2>Combos y kits</h2>
        <label>Acción<select data-website-bundle-view>
          <option value="edit">Editar combos</option><option value="order">Orden en el catálogo</option>
        </select></label>
      </header>
      <div data-website-bundle-panel="edit">
        <div class="website-picker"><label>Combo<select data-website-pick="bundle"></select></label>
          <button type="button" class="btn ghost" data-website-new-bundle>Crear combo</button></div>
        <div data-website-form="bundle"></div>
      </div>
      <div class="website-layout-workspace" data-website-bundle-panel="order" hidden>
        <h3>Orden de los combos</h3><ol class="website-order" data-website-order="bundles"></ol>
      </div>
    </section>
    <section class="panel-card" data-website-panel="products" hidden>
      <header class="website-toolbar"><h2>Fichas de producto</h2></header>
      <div class="website-picker"><label>Producto<select data-website-pick="product"></select></label></div>
      <div data-website-form="product"></div>
    </section>
    <div class="panel-card website-publish">
      <a class="btn ghost" href="#/inicio" target="_blank" rel="noopener">Ver tienda</a>
      <p class="panel-meta" data-website-feedback role="status"></p>
      <button class="btn primary" type="button" data-website-publish disabled>Publicar cambios</button>
    </div>
  </div>`);
}

function mountWebsiteEditor(root, settings, inventory) {
  let website = structuredClone(settings);
  let products = websiteProductIndex(inventory);
  let language = "es";
  let area = WEBSITE_TEXT_AREAS[0][0];
  let tab = "texts";
  let bundleView = "edit";
  let changes = 0;
  let publishedChanges = 0;
  let publishing = false;
  const textHost = root.querySelector("[data-website-texts]");
  const search = root.querySelector("[data-website-search]");
  const areas = root.querySelector("[data-website-area-select]");
  const subsection = root.querySelector("[data-website-subsection]");
  const publish = root.querySelector("[data-website-publish]");
  const feedback = root.querySelector("[data-website-feedback]");
  const bundleOrder = root.querySelector('[data-website-order="bundles"]');
  const spanish = websiteEditorDefaults("es");
  let defaults = spanish;
  const searchKey = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

  const updatePublish = () => {
    const pending = changes !== publishedChanges;
    publish.hidden = !(pending || tab === "texts" || tab === "layout" || (tab === "bundles" && bundleView === "order"));
    publish.disabled = publishing || !pending;
  };
  const markChanged = () => {
    changes += 1;
    if (!publishing) feedback.textContent = "Cambios sin publicar.";
    updatePublish();
  };
  const textEntries = (title, heading, patterns) => {
    const keys = Object.keys(defaults);
    return patterns.flatMap(pattern => keys.filter(key => pattern.endsWith(".") ? key.startsWith(pattern) : key === pattern))
      .map(key => ({ key, label: websiteTextLabel(key, spanish[key]), original: defaults[key], path: title + " · " + heading }));
  };
  const showTexts = () => {
    const [, title, groups] = WEBSITE_TEXT_AREAS.find(([id]) => id === area);
    const query = searchKey(search.value);
    const heading = root.querySelector("[data-website-copy-title]");
    root.querySelector("[data-website-subsections]").hidden = Boolean(query);
    heading.textContent = query ? "Resultados de búsqueda" : title;
    if (query) {
      const entries = WEBSITE_TEXT_AREAS.flatMap(([, name, sections]) =>
        sections.flatMap(([label, patterns]) => textEntries(name, label, patterns)));
      const matches = entries.filter(({ key, label, original, path }) =>
        searchKey([label, original, path, website.texts[language]?.[key]].join(" ")).includes(query));
      textHost.innerHTML = websiteTextRows(website, language, matches, true) || fieldEmpty("No se encontraron textos.");
    } else {
      const [label, patterns] = groups[Number(subsection.value)] || groups[0];
      textHost.innerHTML = websiteTextRows(website, language, textEntries(title, label, patterns));
    }
  };
  const selectArea = id => {
    area = id;
    const [, , groups] = WEBSITE_TEXT_AREAS.find(([key]) => key === id);
    root.querySelectorAll("[data-website-area]").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.websiteArea === id)));
    areas.value = id;
    search.value = "";
    subsection.innerHTML = groups.map(([label], index) => `<option value="${index}">${label}</option>`).join("");
    showTexts();
  };
  const editCopy = input => {
    const key = input.name;
    const original = defaults[key];
    const value = input.value.trim();
    const localized = website.texts[language] ||= {};
    const previous = localized[key] || "";
    if (value && value !== original) localized[key] = value;
    else delete localized[key];
    const row = input.closest("[data-website-copy-row]");
    const preview = row.querySelector("[data-website-copy-preview]");
    preview.textContent = localized[key] || original;
    preview.hidden = preview.textContent === websiteTextLabel(key, spanish[key]);
    row.querySelector("[data-website-copy-reset]").hidden = input.value === original;
    if (previous !== (localized[key] || "")) markChanged();
  };
  const pickProduct = (kind, selection = "", create = false) => {
    const bundle = kind === "bundle";
    const select = root.querySelector(`[data-website-pick="${kind}"]`);
    const rows = products.filter(row => ["kits", "combos"].includes(row.category) === bundle);
    select.innerHTML = `<option value="">${bundle ? "Elige un combo" : "Elige un producto"}</option>` + websiteProductOptions(rows, selection);
    const row = rows.find(item => item.id === selection);
    root.querySelector(`[data-website-form="${kind}"]`).innerHTML = row || create ? websiteProductForm(row, products, bundle) : "";
  };
  selectArea(area);
  bundleOrder.innerHTML = websiteBundleRows(products, website);
  pickProduct("bundle");
  pickProduct("product");
  search.addEventListener("input", showTexts);
  subsection.addEventListener("change", showTexts);
  areas.addEventListener("change", () => selectArea(areas.value));
  root.addEventListener("input", event => {
    if (event.target.matches("[data-website-copy]")) editCopy(event.target);
    if (event.target.matches("[data-website-social]")) markChanged();
  });
  root.addEventListener("change", event => {
    if (event.target.matches("[data-website-language]")) {
      language = event.target.value;
      defaults = websiteEditorDefaults(language);
      showTexts();
    }
    if (event.target.matches("[data-website-layout-select]")) {
      root.querySelectorAll("[data-website-layout-panel]").forEach(panel => {
        panel.hidden = panel.dataset.websiteLayoutPanel !== event.target.value;
      });
    }
    if (event.target.matches("[data-website-bundle-view]")) {
      bundleView = event.target.value;
      root.querySelectorAll("[data-website-bundle-panel]").forEach(panel => { panel.hidden = panel.dataset.websiteBundlePanel !== bundleView; });
      updatePublish();
    }
    if (event.target.matches("[data-website-visible]")) markChanged();
    if (event.target.matches("[data-website-pick]")) pickProduct(event.target.dataset.websitePick, event.target.value);
  });
  root.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { websiteTab, websiteMove, websiteArea } = button.dataset;
    if (websiteTab) {
      tab = websiteTab;
      root.querySelectorAll("[data-website-tab]").forEach(control => control.setAttribute("aria-pressed", String(control === button)));
      root.querySelectorAll("[data-website-panel]").forEach(panel => { panel.hidden = panel.dataset.websitePanel !== tab; });
      updatePublish();
    }
    if (websiteArea) selectArea(websiteArea);
    if (button.hasAttribute("data-website-copy-reset")) {
      const input = button.closest("[data-website-copy-row]").querySelector("textarea");
      input.value = defaults[input.name];
      editCopy(input);
      input.focus();
    }
    if (button.hasAttribute("data-website-new-bundle")) {
      pickProduct("bundle", "", true);
      root.querySelector('[data-website-form="bundle"] input[name="name"]').focus();
    }
    if (websiteMove) {
      const row = button.closest("li");
      const adjacent = Number(websiteMove) < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!adjacent) return;
      if (Number(websiteMove) < 0) adjacent.before(row);
      else adjacent.after(row);
      if (row.parentElement === bundleOrder) bundleOrder.dataset.changed = "1";
      markChanged();
      button.focus();
    }
    if (button.hasAttribute("data-website-add")) {
      const components = button.form.querySelector("[data-website-components]");
      if (components.children.length < 24) components.insertAdjacentHTML("beforeend", websiteComponentRow(products, button.form.dataset.id));
      components.lastElementChild?.querySelector("select")?.focus();
    }
    if (button.hasAttribute("data-website-remove")) button.closest("[data-website-component]").remove();
    if (!button.hasAttribute("data-website-publish") || button.disabled) return;
    for (const list of root.querySelectorAll("[data-website-order]")) {
      const rows = [...list.children];
      const section = list.dataset.websiteOrder;
      if (section === "bundles") {
        if (list.dataset.changed) website.bundleOrder = rows.map(row => row.dataset.websiteRow);
      } else website.layout[section] = rows.map(row => ({ id: row.dataset.websiteRow, visible: row.querySelector("input").checked }));
    }
    website.social = Object.fromEntries([...root.querySelectorAll("[data-website-social]")]
      .map(input => [input.dataset.websiteSocial, input.value.trim()]));
    const submittedChanges = changes;
    publishing = true;
    updatePublish();
    feedback.textContent = "Publicando…";
    try {
      const result = await api("/api/admin/website", { method: "PUT", body: website });
      website.revision = result.website.revision;
      window.websiteContent = result.website;
      publishedChanges = submittedChanges;
      feedback.textContent = changes === publishedChanges ? "Cambios publicados." : "Cambios sin publicar.";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      publishing = false;
      updatePublish();
    }
  });
  root.addEventListener("submit", async event => {
    const form = event.target.closest("[data-website-product]");
    if (!form) return;
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    const kind = form.dataset.websiteProduct;
    const item = products.find(row => row.id === form.dataset.id);
    const creating = !item || item.fallback;
    const fields = form.elements;
    const value = name => fields[name]?.value.trim();
    const patch = { name: value("name"), summary: value("summary"), description: value("description"),
      customContent: true, active: fields.active.checked };
    if (kind === "bundle") {
      Object.assign(patch, { category: value("category"), price: Number(value("price")), stock: Number(value("stock")),
        bundleContents: [...form.querySelectorAll("[data-website-component]")].map(row =>
          ["component", "quantity", "presentation"].map(name => row.querySelector(`[name="${name}"]`).value))
          .map(([id, quantity, presentation]) => [id, Number(quantity), presentation]) });
      if (!creating && patch.price === Number(item.price || 0)) delete patch.price;
      if (!creating && patch.stock === Number(item.stock || 0)) delete patch.stock;
    } else {
      for (const key of ["line", "finish", "size", "sku"]) patch[key] = value(key);
      if (creating) patch.category = item.category;
    }
    if (creating && item) patch.id = item.id;
    if (creating) patch.accent = item?.accent;
    const status = form.querySelector("[data-website-product-feedback]");
    submit.disabled = true;
    status.textContent = "Guardando…";
    try {
      const { product } = await api("/api/admin/products" + (creating ? "" : "/" + encodeURIComponent(item.id)),
        { method: creating ? "POST" : "PUT", body: patch });
      products = products.filter(row => row.id !== product.id).concat(catalogEntry(product));
      VM.products = VM.products.filter(row => row.id !== product.id).concat(product.active ? [product] : []);
      VM.hiddenProducts = (VM.hiddenProducts || []).filter(id => id !== product.id).concat(product.active ? [] : [product.id]);
      const current = [...bundleOrder.children].map(row => row.dataset.websiteRow);
      bundleOrder.innerHTML = websiteBundleRows(products, { bundleOrder: current });
      if (form.isConnected) {
        pickProduct(kind, product.id);
        root.querySelector(`[data-website-form="${kind}"] [data-website-product-feedback]`).textContent =
          product.active ? "Guardado y publicado." : "Guardado. La ficha está oculta.";
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}
