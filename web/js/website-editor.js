const WEBSITE_TEXT_GROUPS = [
  ["Inicio", ["inicio."]],
  ["Menú y pie de página", ["nav.", "footer."]],
  ["Catálogo y fichas de producto", ["catalog.", "cat.", "product.", "gallery.", "package.", "stock."]],
  ["Carrito, pedidos y WhatsApp", ["cart.", "checkout.", "order.", "wa.", "shop.", "contact."]],
  ["Testimonios", ["voices.", "rating.", "review."]],
  ["Marca y buscadores", ["brand.", "title.", "seo.", "home."]],
];
const WEBSITE_TEXT_LABELS = {
  "inicio.slogan": "Título principal",
  "inicio.kicker": "Texto sobre el título principal",
  "inicio.intro": "Texto introductorio",
  "inicio.scroll": "Botón para recorrer la presentación",
  "inicio.discover": "Título de Descubre tu estilo",
  "inicio.question": "Pregunta del recomendador",
  "catalog.heading": "Título del catálogo",
  "catalog.includes": "Título de los productos incluidos",
  "footer.blurb": "Presentación al pie de página",
  "nav.login": "Enlace de inicio de sesión",
  "title.home": "Título del sitio en la pestaña",
  "seo.description": "Descripción para buscadores",
  "voices.ordersValue": "Número de pedidos mostrado",
  "voices.ratingValue": "Valor de la calificación",
  "voices.originalValue": "Porcentaje junto a productos originales",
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

function websiteTextFields(website, lang) {
  const defaults = websiteEditorDefaults(lang);
  return WEBSITE_TEXT_GROUPS.map(([section, prefixes], index) => `<details class="website-text-group"${index === 0 ? " open" : ""}>
    <summary>${section}</summary><div class="website-fields">
    ${Object.entries(defaults).filter(([key]) => prefixes.some(prefix => key.startsWith(prefix))).map(([key, original]) => {
      const value = website.texts[lang]?.[key] || original;
      const label = WEBSITE_TEXT_LABELS[key] || original.replaceAll("<br>", " ").replace(/\s+/g, " ").slice(0, 78);
      const placeholders = [...new Set(original.match(/\{\w+\}/g) || [])];
      return `<label data-website-text>${esc(label)}
        <textarea name="${esc(key)}" maxlength="1000" rows="${original.length > 72 || key === "inicio.slogan" ? 3 : 1}">${esc(value)}</textarea>
        ${placeholders.length ? `<small>Campos automáticos · ${esc(placeholders.join(", "))}</small>` : ""}</label>`;
    }).join("")}</div></details>`).join("");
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
    <div class="website-fields">
      <label>Nombre<input name="name" value="${esc(item.name || "")}" minlength="2" maxlength="120" required></label>
      ${bundle ? `<label>Categoría<select name="category"><option value="combos">Combos</option>
        <option value="kits"${item.category === "kits" ? " selected" : ""}>Kits</option></select></label>` : ""}
      <label>Descripción breve<textarea name="summary" maxlength="240" rows="2">${esc(item.summary || "")}</textarea></label>
      <label>Descripción de la ficha<textarea name="description" maxlength="800" rows="3">${esc(item.description || "")}</textarea></label>
      ${bundle ? `<label>Precio en pesos<input name="price" type="number" min="0" max="999999999" value="${item.price || ""}" placeholder="Consultar por WhatsApp"></label>
        <label>Unidades disponibles<input name="stock" type="number" min="0" max="999999" value="${item.stock || 0}" required></label>
      ` : [["line", "Línea"], ["finish", "Acabado"], ["size", "Presentación"], ["sku", "Referencia"]].map(([key, label]) =>
        `<label>${label}<input name="${key}" maxlength="80" value="${esc(item[key] || "")}"></label>`).join("")}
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
    <section class="panel-card" data-website-panel="texts">
      <header class="panel-panel-heading"><h2>Textos de la tienda</h2><div class="field-actions">
        <label>Idioma <select data-website-language><option value="es">Español</option><option value="en">Inglés</option><option value="zh">Chino</option></select></label>
        <input type="search" data-website-search placeholder="Buscar un texto" aria-label="Buscar un texto">
      </div></header>
      <p class="panel-meta">Vacía un campo para recuperar el texto original.</p>
      <div data-website-texts></div>
    </section>
    <section class="panel-card" data-website-panel="layout" hidden>
      <h2>Orden y visibilidad</h2>
      <div class="website-fields">${Object.entries(WEBSITE_LAYOUT_NAMES).map(([group, label]) => `<div>
        <h3>${label}</h3><ol class="website-order" data-website-order="${group}">
        ${websiteLayout(group, website).map(({ id, visible }) => websiteOrderRow(id, categoryNames[id] || WEBSITE_SECTION_NAMES[id], visible)).join("")}</ol></div>`).join("")}</div>
      <h3>Enlaces de redes sociales</h3><div class="website-fields">${Object.entries(WEBSITE_SOCIAL).map(([key, fallback]) =>
        `<label>${key === "instagram" ? "Instagram" : "TikTok"}<input type="url" data-website-social="${key}" value="${esc(website.social[key] ?? fallback)}"></label>`).join("")}</div>
    </section>
    <section class="panel-card" data-website-panel="bundles" hidden>
      <h2>Combos y kits</h2><label>Selecciona un combo <select data-website-pick="bundle"></select></label>
      <div data-website-form="bundle"></div>
      <details class="website-text-group"><summary>Orden de los combos en el catálogo</summary>
        <ol class="website-order" data-website-order="bundles"></ol></details>
    </section>
    <section class="panel-card" data-website-panel="products" hidden>
      <h2>Fichas de producto</h2><label>Selecciona un producto <select data-website-pick="product"></select></label>
      <div data-website-form="product"></div>
    </section>
    <div class="panel-card website-publish field-actions">
      <button class="btn primary" type="button" data-website-publish>Publicar textos y organización</button>
      <a class="btn ghost" href="#/inicio" target="_blank" rel="noopener">Ver página publicada</a>
      <p class="panel-meta" data-website-feedback role="status"></p>
    </div>
  </div>`);
}

function mountWebsiteEditor(root, settings, inventory) {
  let website = structuredClone(settings);
  let products = websiteProductIndex(inventory);
  let language = "es";
  const textHost = root.querySelector("[data-website-texts]");
  const search = root.querySelector("[data-website-search]");
  const feedback = root.querySelector("[data-website-feedback]");
  const bundleOrder = root.querySelector('[data-website-order="bundles"]');
  const captureText = () => {
    const defaults = websiteEditorDefaults(language);
    website.texts[language] = Object.fromEntries([...textHost.querySelectorAll("textarea")]
      .filter(input => input.value.trim() && input.value.trim() !== defaults[input.name])
      .map(input => [input.name, input.value.trim()]));
  };
  const searchTexts = () => {
    const q = search.value.toLocaleLowerCase("es").trim();
    for (const group of textHost.querySelectorAll("details")) {
      for (const field of group.querySelectorAll("[data-website-text]")) {
        field.hidden = ![field.textContent, field.querySelector("textarea").value].join(" ").toLocaleLowerCase("es").includes(q);
      }
      group.hidden = !group.querySelector("[data-website-text]:not([hidden])");
      if (q && !group.hidden) group.open = true;
    }
  };
  const pickProduct = (kind, selection = "") => {
    const bundle = kind === "bundle";
    const select = root.querySelector(`[data-website-pick="${kind}"]`);
    const rows = products.filter(row => ["kits", "combos"].includes(row.category) === bundle);
    select.innerHTML = `<option value="">${bundle ? "Crear un combo" : "Elige un producto"}</option>` + websiteProductOptions(rows, selection);
    const row = rows.find(item => item.id === selection);
    root.querySelector(`[data-website-form="${kind}"]`).innerHTML = row || bundle ? websiteProductForm(row, products, bundle) : "";
  };
  textHost.innerHTML = websiteTextFields(website, language);
  bundleOrder.innerHTML = websiteBundleRows(products, website);
  pickProduct("bundle");
  pickProduct("product");
  search.addEventListener("input", searchTexts);
  root.addEventListener("change", event => {
    if (event.target.matches("[data-website-language]")) {
      captureText();
      language = event.target.value;
      textHost.innerHTML = websiteTextFields(website, language);
      searchTexts();
    }
    if (event.target.matches("[data-website-pick]")) pickProduct(event.target.dataset.websitePick, event.target.value);
  });
  root.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { websiteTab, websiteMove } = button.dataset;
    if (websiteTab) {
      root.querySelectorAll("[data-website-tab]").forEach(tab => tab.setAttribute("aria-pressed", String(tab === button)));
      root.querySelectorAll("[data-website-panel]").forEach(panel => { panel.hidden = panel.dataset.websitePanel !== websiteTab; });
    }
    if (websiteMove) {
      const row = button.closest("li");
      const adjacent = Number(websiteMove) < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!adjacent) return;
      if (Number(websiteMove) < 0) adjacent.before(row);
      else adjacent.after(row);
      if (row.parentElement === bundleOrder) bundleOrder.dataset.changed = "1";
      button.focus();
    }
    if (button.hasAttribute("data-website-add")) {
      const components = button.form.querySelector("[data-website-components]");
      if (components.children.length < 24) components.insertAdjacentHTML("beforeend", websiteComponentRow(products, button.form.dataset.id));
      components.lastElementChild?.querySelector("select")?.focus();
    }
    if (button.hasAttribute("data-website-remove")) button.closest("[data-website-component]").remove();
    if (!button.hasAttribute("data-website-publish") || button.disabled) return;
    captureText();
    for (const list of root.querySelectorAll("[data-website-order]")) {
      const rows = [...list.children];
      const section = list.dataset.websiteOrder;
      if (section === "bundles") {
        if (list.dataset.changed) website.bundleOrder = rows.map(row => row.dataset.websiteRow);
      } else website.layout[section] = rows.map(row => ({ id: row.dataset.websiteRow, visible: row.querySelector("input").checked }));
    }
    website.social = Object.fromEntries([...root.querySelectorAll("[data-website-social]")]
      .map(input => [input.dataset.websiteSocial, input.value.trim()]));
    button.disabled = true;
    feedback.textContent = "Publicando…";
    try {
      const result = await api("/api/admin/website", { method: "PUT", body: website });
      website.revision = result.website.revision;
      window.websiteContent = result.website;
      feedback.textContent = "Cambios publicados.";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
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
