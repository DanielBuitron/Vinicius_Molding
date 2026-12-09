function shellPublic(content) {
  const count = cartCount();
  const page = VM.parts[0] || "inicio";
  const home = page === "inicio";
  const navLabels = { inicio: "nav.home", catalogo: "nav.catalog", testimonios: "nav.voices", login: "nav.login" };
  const socials = { ...WEBSITE_SOCIAL, ...window.websiteContent?.social };
  const footer = {
    marca: `<div><img src="assets/logo-white.png" alt=""><p>${websiteHtml("footer.blurb", { city: VM.config.city || SITE.city })}</p></div>`,
    enlaces: `<div><strong>${websiteHtml("footer.house")}</strong>
      <a href="#/catalogo">${websiteHtml("nav.catalog")}</a><a href="#/inicio">${websiteHtml("nav.home")}</a>
      ${websiteLayout("catalog").filter(row => row.visible).map(({ id }) => {
        const label = { molding: "footer.lineMolding", kits: "footer.kits", limpieza: "footer.cleaning", tratamiento: "footer.treatment",
          kids: "footer.kids", cuerpo: "footer.body" }[id];
        return label ? `<a href="#/catalogo/${id}">${websiteHtml(label)}</a>` : "";
      }).join("")}
      <a href="#/testimonios">${websiteHtml("nav.voices")}</a></div>`,
    asesor: `<div><strong>${websiteHtml("footer.advisor")}</strong><a href="${waHref()}" target="_blank" rel="noopener">${websiteHtml("nav.whatsapp")}</a></div>`,
    idioma: localeControlsHtml("footer-locale"),
  };
  return `
    <header class="site-header ${home ? "campaign-header" : ""}">
      <a class="brand" href="#/inicio"><img src="assets/logo-white.png" alt="Vinicius Molding"></a>
      <nav class="nav ${VM.menu ? "open" : ""}" id="site-navigation">
        ${websiteLayout("menu").filter(row => row.visible).map(({ id }) => {
          if (id === "estilo") return home && websiteSectionVisible("home", "estilo")
            ? `<button type="button" data-campaign-jump="style">${esc(typeof campaignText === "function"
                ? campaignText("discover") : websiteCopy("inicio.discover", "Descubre tu estilo"))}</button>` : "";
          if (id === "inicio" && home) return "";
          return `<a href="#/${id}" class="${page === id || (id === "catalogo" && page === "linea") ? "active" : ""}">${websiteHtml(navLabels[id])}</a>`;
        }).join("")}
      </nav>
      <div class="header-actions">
        <a class="icon-btn header-whatsapp" href="${waHref()}" target="_blank" rel="noopener" aria-label="${websiteHtml("nav.advisor")}">${iconWhatsapp()}<span>${websiteHtml("nav.whatsapp")}</span></a>
        <a class="icon-btn" href="#/carrito" aria-label="${websiteHtml("nav.cart")}">${iconBag()}<span class="cart-count ${count ? "show" : ""}" data-cart-count>${count}</span></a>
        <button type="button" class="menu-toggle" data-act="menu" aria-label="${websiteHtml("nav.menu")}" aria-controls="site-navigation" aria-expanded="${Boolean(VM.menu)}">${VM.menu ? iconClose() : iconMenu()}</button>
      </div>
    </header>
    ${home ? `<a class="mobile-catalog-link" href="#/catalogo">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true" focusable="false">
        <path d="M12 6.5C9.7 4.7 6.7 4.1 3 5.2v13.3c3.7-1.1 6.7-.5 9 1.3 2.3-1.8 5.3-2.4 9-1.3V5.2c-3.7-1.1-6.7-.5-9 1.3Zm0 0v13.3"/>
      </svg>
      ${websiteHtml("nav.catalog")}
    </a>` : ""}
    <main>${content}</main>
    <footer class="site-footer">
      ${websiteLayout("footer").filter(row => row.visible).map(({ id }) => id === "redes" ? `
      <div>
        <strong>${websiteHtml("footer.social")}</strong>
        ${socials.instagram ? `<a class="footer-social-link" href="${esc(socials.instagram)}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/>
            <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/>
            <circle cx="17.5" cy="6.7" r="1.1" fill="currentColor"/>
          </svg>
          <span>${websiteHtml("footer.instagram")}</span>
        </a>` : ""}
        ${socials.tiktok ? `<a class="footer-social-link" href="${esc(socials.tiktok)}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <path fill="currentColor" d="M16.6 1c.45 2.9 2.12 4.63 5.02 4.84v3.36c-1.68.16-3.15-.39-4.85-1.41v6.29c0 7.99-8.71 10.48-12.21 4.76-2.25-3.67-.88-10.1 6.25-10.36v3.54c-.54.09-1.12.22-1.65.4-1.59.54-2.49 1.56-2.24 3.36.48 3.44 6.8 4.46 6.27-2.25V1h3.41Z"/>
          </svg>
          <span>${websiteHtml("footer.tiktok")}</span>
        </a>` : ""}
      </div>
      ` : footer[id] || "").join("")}
    </footer>`;
}

function packShot(item) {
  const name = productField(item, "name") || item.name;
  return `<a class="pack" href="#/producto/${esc(item.id)}" style="--accent:${esc(item.accent || "#E52C3B")}">
    <img src="${esc(productCover(item))}" alt="${esc(name)}" decoding="async" draggable="false">
    <em>${esc(name)}</em>
  </a>`;
}

function viewFan() {
  const items = VM.products || [];
  const mid = (items.length - 1) / 2;
  return `
    <section class="house">
      <div class="house-copy">
        <p class="kicker">La casa</p>
        <h2>${esc(pieceLabel(items.length))}.<br>Una línea.</h2>
        <p>Ceras, shampoos, tratamiento y cuerpo. El cuidado capilar masculino, en un solo lugar.</p>
      </div>
      <div class="lineup" data-lineup aria-label="Línea Vinicius">
        <div class="lineup-fallback">
          ${items.map((item, i) => `<a href="#/producto/${esc(item.id)}" style="--i:${(i - mid).toFixed(2)}" aria-label="${esc(item.name)}"><img src="${esc(productCover(item))}" alt="${esc(item.name)}" decoding="async" draggable="false"><span>${esc(item.name)}</span></a>`).join("")}
        </div>
      </div>
    </section>`;
}

function viewEdition(group) {
  const lead = group.items[0];
  const count = pieceLabel(group.items.length);
  return `
    <section class="edition" style="--accent:${esc(lead.accent || "#E52C3B")}">
      <div class="edition-copy">
        <p class="kicker">${esc(group.name)}</p>
        <h2>${count}.<br>${esc(group.name)}.</h2>
        <p class="lede">${esc(group.blurb)}</p>
        <a class="btn ghost" href="#/catalogo/${esc(group.id)}">Ver la línea</a>
      </div>
      <div class="edition-row">
        ${group.items.map(packShot).join("")}
      </div>
    </section>`;
}

function lookFace(opts) {
  const item = opts.item;
  const href = item ? `#/producto/${esc(item.id)}` : (opts.href || "#/catalogo");
  return `
    <a class="sheet-face ${opts.tone || ""}" href="${href}" style="--accent:${esc((item && item.accent) || opts.accent || "#E52C3B")}" tabindex="-1">
      <div class="sheet-copy">
        <p class="sheet-kicker">${esc(opts.kicker || "")}</p>
        <h3>${opts.title}</h3>
        ${opts.text ? `<p>${esc(opts.text)}</p>` : ""}
      </div>
      ${item ? `<img class="sheet-shot" src="${esc(productCover(item))}" alt="${esc(item.name)}" draggable="false">` : (opts.img ? `<img class="sheet-shot" src="${esc(opts.img)}" alt="" draggable="false">` : "")}
      ${opts.note ? `<span class="sheet-note">${esc(opts.note)}</span>` : ""}
    </a>`;
}

function lookSpreads() {
  const by = (id) => productById(id);
  const n = (VM.products || []).length;
  return [
    {
      left: lookFace({ kicker: "La casa", title: "Somos la<br>solución.", text: "No el problema. Cuidado capilar masculino hecho en Cali.", tone: "light", href: "#/catalogo", accent: "#E52C3B", img: "assets/isotipo-red.png", note: `${n} piezas` }),
      right: lookFace({ item: by("cera-brillo"), kicker: "Línea Molding", title: "Cada capa<br>cuenta.", text: "Ceras, pasta y pomada para armar el peinado.", accent: "#E52C3B" }),
    },
    {
      left: lookFace({ item: by("cera-fibra"), kicker: "Fibra", title: "Textura<br>viva.", text: "Agarre y volumen sin peso.", accent: "#7B2CBF" }),
      right: lookFace({ item: by("pasta"), kicker: "Pasta", title: "Mate<br>definido.", text: "Acabado seco para peinados diarios.", tone: "light", accent: "#00C8C2" }),
    },
    {
      left: lookFace({ item: by("pomada"), kicker: "Pomada", title: "Acabado<br>mate.", text: "Control para el cabello rebelde, con el mate de la foto.", accent: "#A4D800" }),
      right: lookFace({ item: by("gel-cubre-canas"), kicker: "Acabado", title: "Canas bajo<br>control.", text: "Acabado húmedo brillante.", tone: "light", accent: "#E52C3B" }),
    },
    {
      left: lookFace({ item: by("tonico"), kicker: "Tratamiento", title: "Tónico<br>orgánico.", text: "19 activos para el cuero cabelludo.", accent: "#00C8C2" }),
      right: lookFace({ item: by("serum-barba"), kicker: "Barba", title: "Serum vivo<br>en la mesa.", text: "Argán, jojoba y aloe vera.", tone: "light", accent: "#A4D800" }),
    },
    {
      left: lookFace({ item: by("shampoo-proteccion"), kicker: "Limpieza", title: "Sin sal.<br>Con oficio.", text: "Protección capilar diaria.", accent: "#E52C3B" }),
      right: lookFace({ item: by("ducha-intima"), kicker: "Cuerpo", title: "Ducha íntima<br>for men.", text: "Sin fragancia ni parabenos.", tone: "light", accent: "#FFD300" }),
    },
    {
      left: lookFace({ item: by("splash"), kicker: "Splash", title: "Body splash<br>for men.", text: "Eucalipto y mentol. 250 ml.", accent: "#A4D800" }),
      right: lookFace({ kicker: "Catálogo", title: "Toda la línea<br>en un clic.", text: "Abre el catálogo y elige la pieza.", href: "#/catalogo", accent: "#E52C3B", tone: "cta", img: "assets/isotipo-red.png", note: "Ver catálogo" }),
    },
  ];
}

function viewDesk() {
  return `
    <section class="desk3d-rail">
      <div class="desk3d-pin" data-desk3d>
        <div class="desk3d-canvas" data-desk3d-canvas></div>
        <div class="desk3d-vignette" aria-hidden="true"></div>
        <div class="desk3d-grain" aria-hidden="true"></div>
        <div class="desk3d-intro" data-desk-intro>
          <p class="desk3d-tag">${websiteHtml("home.tag")}</p>
          <h1>${websiteHtml("home.title")}</h1>
          <p>${websiteHtml("home.text")}</p>
        </div>
        <p class="desk3d-hint" data-desk-hint>${websiteHtml("home.hint")}</p>
        <a class="desk3d-cta" href="#/catalogo">${websiteHtml("home.cta")}</a>
      </div>
      <div class="desk3d-space" style="height:1400vh" aria-hidden="true"></div>
    </section>`;
}

function viewHome() {
  return viewCampaign();
}

function viewTestimonials() {
  const lang = getLang();
  const textOf = (value) => (lang === "es" ? value : ensureTextTranslated(value, lang));
  return `
    <section class="voices">
      <div class="voices-stats">
        <p class="kicker">${websiteHtml("voices.kicker")}</p>
        <div><strong>${websiteHtml("voices.ordersValue")}</strong><span>${websiteHtml("voices.orders")}</span></div>
        <div><strong>${websiteHtml("voices.ratingValue")}★</strong><span>${websiteHtml("voices.rating")}</span></div>
        <div><strong>${websiteHtml("voices.originalValue")}</strong><span>${websiteHtml("voices.original")}</span></div>
      </div>
      <div class="voices-grid">
        ${TESTIMONIOS.map((item, index) => `
          <article class="voice-card">
            <p class="stars" aria-label="${websiteHtml("voices.stars")}">★★★★★</p>
            <p>“${esc(websiteCopy(`review.${index}.text`, textOf(item.text)))}”</p>
            <div class="voice-who">
              <b>${esc(item.initials)}</b>
              <div>
                <strong>${esc(websiteCopy(`review.${index}.name`, item.name))}</strong>
                <span>${esc(websiteCopy(`review.${index}.product`, textOf(item.product)))} · ${websiteHtml("voices.verified")}</span>
              </div>
            </div>
          </article>`).join("")}
      </div>
      ${(VM.comments || []).length ? `<div class="voices-grid">${VM.comments.map((item) => `
        <article class="voice-card">
          <p class="stars">${"★".repeat(Number(item.stars) || 5)}</p>
          <p>${item.text ? `“${esc(item.text)}”` : websiteHtml("rating.empty")}</p>
          <div class="voice-who"><b>${esc(String(item.name || "").slice(0, 2).toUpperCase())}</b><div><strong>${esc(item.name)}</strong></div></div>
        </article>`).join("")}</div>` : ""}
      ${ratingForm()}
    </section>`;
}

function ratingForm() {
  const stars = [1, 2, 3, 4, 5].map((n) => `<button type="button" data-act="star" data-value="${n}" class="${n <= 5 ? "on" : ""}" aria-label="${n}">★</button>`).join("");
  return `
    <form class="form panel-card rate-card" data-form="comment">
      <h3>${websiteHtml("rating.title")}</h3>
      <p class="fine">${websiteHtml("rating.hint")}</p>
      <div class="star-pick" role="group" aria-label="${websiteHtml("rating.group")}">${stars}</div>
      <input type="hidden" name="stars" value="5">
      <label>${websiteHtml("rating.name")}<input name="name" required maxlength="40" autocomplete="name"></label>
      <label>${websiteHtml("rating.comment")}<textarea name="text" maxlength="280" rows="3" placeholder="${websiteHtml("rating.optional")}"></textarea></label>
      <button class="btn" type="submit">${websiteHtml("rating.submit")}</button>
    </form>`;
}

function viewComments() {
  const notes = VM.comments || [];
  return `
    <section class="comments">
      <div class="runway-head">
        <h2>Comentarios</h2>
      </div>
      <div class="comments-layout">
        <form class="form panel-card" data-form="comment">
          <p class="fine">Deja tu comentario sobre Vinicius Molding.</p>
          <label>Nombre<input name="name" required maxlength="40" autocomplete="name"></label>
          <label>Comentario<textarea name="text" required maxlength="280" rows="4"></textarea></label>
          <button class="btn" type="submit">Publicar</button>
        </form>
        <div class="comment-list">
          ${notes.length ? notes.map((item) => `
            <article class="comment-card">
              <strong>${esc(item.name)}</strong>
              ${item.stars ? `<span class="stars">${"★".repeat(Number(item.stars) || 0)}</span>` : ""}
              <span>${esc((item.at || "").replace("T", " ").slice(0, 16))}</span>
              <p>${esc(item.text)}</p>
            </article>`).join("") : `<p class="empty">Todavía no hay comentarios. El primero puede ser el tuyo.</p>`}
        </div>
      </div>
    </section>`;
}

function phoneBlock(done) {
  if (done) {
    return `<section class="dial-block"><div class="success-box"><strong>${websiteHtml("contact.sent")}</strong><p>${websiteHtml("contact.followup")}</p></div></section>`;
  }
  return `
    <section class="dial-block">
      <div>
        <div class="eyebrow">${websiteHtml("contact.kicker")}</div>
        <h2 class="block-title">${websiteHtml("contact.title")}</h2>
      </div>
      <form data-form="lead">
        <div class="dial">
          <input name="phone" inputmode="tel" autocomplete="tel" required placeholder="${websiteHtml("contact.placeholder")}" aria-label="${websiteHtml("contact.phone")}">
          <button class="btn" type="submit">${websiteHtml("contact.send")}</button>
        </div>
        <p class="fine">${websiteHtml("contact.hint")}</p>
      </form>
    </section>`;
}

function priceLabel(value) {
  return Number(value) > 0 ? money(value) : websiteHtml("product.consult");
}

function homeSlide(item, active) {
  const name = productField(item, "name") || item.name;
  const finish = productField(item, "finish") || item.finish;
  const summary = productField(item, "summary") || item.summary;
  return `
    <article class="showcase-slide ${active ? "on" : ""}">
      <div>${productShot(item, name)}</div>
      <div class="showcase-copy">
        <p class="kicker">${esc(finish)} · ${esc(item.size)}</p>
        <h3><a href="#/producto/${esc(item.id)}">${esc(name)}</a></h3>
        <p>${esc(summary)}</p>
        <strong class="price">${priceLabel(item.price)}</strong>
        <div class="hero-actions">
          <a class="btn" href="#/producto/${esc(item.id)}">${websiteHtml("product.view")}</a>
          <button class="btn ghost" type="button" data-act="add" data-id="${esc(item.id)}" ${item.stock && Number(item.price) > 0 ? "" : "disabled"}>${websiteHtml("catalog.add")}</button>
        </div>
      </div>
    </article>`;
}

function homeGroup(group) {
  const many = group.items.length > 1;
  return `
    <section class="showcase" ${many ? "data-showcase" : ""}>
      <div class="runway-head">
        <h2>${esc(group.name)}</h2>
        <div class="carousel-nav">
          ${many ? `<button type="button" class="icon-btn" data-act="show" data-dir="-1" aria-label="${websiteHtml("catalog.prev")}">‹</button><button type="button" class="icon-btn" data-act="show" data-dir="1" aria-label="${websiteHtml("catalog.next")}">›</button>` : ""}
          <a href="#/catalogo/${esc(group.id)}">${websiteHtml("catalog.view")}</a>
        </div>
      </div>
      <div class="showcase-stage">
        ${group.items.map((item, index) => homeSlide(item, index === 0)).join("")}
      </div>
      ${many ? `<div class="showcase-dots">${group.items.map((item, index) => `<button type="button" class="${index === 0 ? "on" : ""}" data-act="show-dot" data-index="${index}" aria-label="${esc(productField(item, "name") || item.name)}"></button>`).join("")}</div>` : ""}
    </section>`;
}

function catalogGroups(products = catalogProducts(), focus = "") {
  const groups = new Map(localizedCatalog().map(group => [group.id, group]));
  return websiteLayout("catalog").filter(row => row.visible).map(({ id }) => groups.get(id)).map((group) => ({
    ...group,
    items: products.filter((item) => item.id === "cera-kids"
      ? group.id === "molding" || (group.id === "kids" && focus === "kids")
      : item.category === group.id),
  })).filter((group) => group.items.length);
}

function catalogBuyRow(item, name) {
  if (item.consultationOnly || !(Number(item.price) > 0)) {
    return `<a class="btn small ghost" href="${waHref(t("wa.price", { name }))}" target="_blank" rel="noopener">${websiteHtml("product.askPrice")}</a>`;
  }
  return `<span class="price">${priceLabel(item.price)}</span>
    <button type="button" class="btn small" data-act="add" data-id="${esc(item.id)}" data-qty="1"
      aria-label="${esc(t(item.stock > 0 ? "catalog.addNamed" : "stock.out", { name }))}" ${item.stock > 0 ? "" : "disabled"}>
      ${websiteHtml(item.stock > 0 ? "catalog.add" : "stock.out")}</button>`;
}

function variantChoices(variants, current, compact = false) {
  if (variants.length < 2) return "";
  const colors = variants.every((item) => item.variantColor);
  const label = t(colors ? "product.colors" : "product.designs", { n: variants.length });
  const links = variants.map((item) => {
    const name = productField(item, "name") || item.name;
    const finish = productField(item, "finish") || item.finish || name;
    const choice = !compact && item.variantGroup === "tapete" ? name : finish;
    const selected = !compact && item.id === current;
    const sample = colors ? `<span class="variant-color" style="--variant-color:${esc(item.variantColor)}" aria-hidden="true"></span>` : "";
    const builtInThumbnail = item.photos?.length ? "" : item.variantThumbnail;
    const preview = compact ? "" : builtInThumbnail || productCover(item);
    return `<a class="variant-choice" href="#/producto/${esc(item.id)}" ${selected ? 'aria-current="page"' : ""}
      ${compact ? `title="${esc(name)}"` : ""}>
      ${preview ? `<img src="${esc(preview)}" alt="" loading="lazy" decoding="async" width="160" height="160">` : ""}
      <span>${sample}${esc(choice)}</span></a>`;
  }).join("");
  return `<nav class="variant-picker ${compact ? "variant-picker-compact" : "variant-picker-detail"}" aria-label="${esc(label)}">
    <p>${esc(label)}</p><div class="variant-choices">${links}</div></nav>`;
}

function bundleContentsList(contents) {
  if (!contents.length) return "";
  return `<div class="bundle-contents">
    <p>${esc(t("catalog.includes"))}</p>
    <ul>${contents.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
  </div>`;
}

function catalogCard(item, variants) {
  const name = productField(item, "name") || item.name;
  const title = item.variantGroup === "tapete" ? t("product.barberMat") : productField(item, "title") || name;
  const summary = catalogSummary(item);
  const contents = catalogContents(item);
  const details = `#/producto/${esc(item.id)}`;
  return `
    <article class="sku folio-sku" style="--accent:${esc(item.accent)}">
      <div class="sku-shot">${catalogPhoto(item, name, true)}</div>
      <div class="sku-body">
        <h3><a href="${details}">${esc(title)}</a></h3>
        ${summary ? `<p class="sku-sum">${esc(summary)}</p>` : ""}
        ${bundleContentsList(contents)}
        ${variants.length > 1 ? variantChoices(variants, item.id, true) : `<div class="sku-row">${catalogBuyRow(item, name)}</div>`}
      </div>
    </article>`;
}

function sortCatalogItems(items, mode) {
  const list = items.slice();
  if (mode === "price-asc" || mode === "price-desc") {
    const direction = mode === "price-asc" ? 1 : -1;
    const priced = (item) => !item.consultationOnly && Number(item.price) > 0;
    list.sort((a, b) => (Number(priced(b)) - Number(priced(a))) ||
      direction * (Number(a.price || 0) - Number(b.price || 0)));
  } else if (mode === "name") {
    list.sort((a, b) => String(productField(a, "name") || a.name || "").localeCompare(String(productField(b, "name") || b.name || ""), getLang()));
  } else {
    const bundleOrder = new Map((window.websiteContent?.bundleOrder || []).map((id, index) => [id, index]));
    list.sort((a, b) => (bundleOrder.get(a.id) ?? bundleOrder.size) - (bundleOrder.get(b.id) ?? bundleOrder.size) ||
      Number(b.stock > 0) - Number(a.stock > 0) || Number(!!b.featured) - Number(!!a.featured));
  }
  return list;
}

function viewCatalog() {
  const focus = VM.parts[1] || "";
  const searchText = (value) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = searchText(VM.catalogQuery.trim());
  const need = VM.catalogNeed && CATALOG_NEEDS[VM.catalogNeed];
  const sort = VM.catalogSort;
  const products = catalogProducts();
  const variantGroups = new Map();
  for (const product of products) {
    if (!product.variantGroup) continue;
    const variants = variantGroups.get(product.variantGroup) || [];
    variants.push(product);
    variantGroups.set(product.variantGroup, variants);
  }
  const matchingNeed = products.filter((item) => !need || need.includes(item.id));
  const categories = catalogGroups(matchingNeed, focus);
  const counts = categories.map((group) => catalogVariantCards(group.items).length);
  const all = categories.map((group) => ({
    ...group,
    items: catalogVariantCards(sortCatalogItems(group.items.filter((item) => {
      if (!q) return true;
      const blob = [item.id, item.name, item.summary, item.description, item.finish, item.line, item.sku,
        item.variantGroup === "tapete" ? t("product.barberMat") : "",
        productField(item, "name"), productField(item, "finish"), catalogSummary(item), ...catalogContents(item)]
        .concat(item.ingredients || [])
        .join(" ");
      return searchText(blob).includes(q);
    }), sort)),
  })).filter((group) => group.items.length);
  const groups = focus ? all.filter((group) => group.id === focus) : all;
  const total = counts.reduce((sum, count) => sum + count, 0);
  const visible = groups.reduce((count, group) => count + group.items.length, 0);
  const kitReview = TESTIMONIOS[0];
  return `
    <section class="section catalog desk-page" aria-label="${esc(t("catalog.title"))}">
      <header class="catalog-intro">
        <h1>${websiteHtml("catalog.heading")}</h1>
        <a class="catalog-trust" href="#/testimonios">
          <span><strong>${websiteHtml("voices.ratingValue")} <span aria-hidden="true">★</span></strong> ${websiteHtml("catalog.rating")}</span>
          <span><strong>${websiteHtml("voices.ordersValue")}</strong> ${websiteHtml("catalog.orders")}</span>
        </a>
        <div class="catalog-needs" role="group" aria-label="${websiteHtml("catalog.need")}">
          <h2>${websiteHtml("catalog.need")}</h2>
          <div class="catalog-need-options">
            ${Object.keys(CATALOG_NEEDS).filter((key) => products.some((item) => CATALOG_NEEDS[key].includes(item.id))).map((key) =>
              `<button type="button" class="chip" data-act="catalog-need" data-need="${key}" aria-pressed="${VM.catalogNeed === key}">${websiteHtml("catalog.need." + key)}</button>`
            ).join("")}
          </div>
        </div>
        <div class="catalog-tools">
          <label class="catalog-search">
            <span class="sr-only">${websiteHtml("catalog.search")}</span>
            <input type="search" data-catalog-q placeholder="${esc(t("catalog.search"))}" value="${esc(VM.catalogQuery || "")}">
          </label>
          <label class="catalog-sort">
            <span>${websiteHtml("catalog.sort")}</span>
            <select data-catalog-sort>
              <option value="recommended" ${sort === "recommended" ? "selected" : ""}>${websiteHtml("catalog.sort.recommended")}</option>
              <option value="name" ${sort === "name" ? "selected" : ""}>${websiteHtml("catalog.sort.name")}</option>
              <option value="price-asc" ${sort === "price-asc" ? "selected" : ""}>${websiteHtml("catalog.sort.priceAsc")}</option>
              <option value="price-desc" ${sort === "price-desc" ? "selected" : ""}>${websiteHtml("catalog.sort.priceDesc")}</option>
            </select>
          </label>
        </div>
        <nav class="filters" aria-label="${websiteHtml("catalog.categories")}">
          <a class="chip ${focus ? "" : "on"}" ${focus ? "" : 'aria-current="page"'} href="#/catalogo">${websiteHtml("catalog.all")} <span>${total}</span></a>
          ${categories.map((group, index) => `<a class="chip ${focus === group.id ? "on" : ""}" ${focus === group.id ? 'aria-current="page"' : ""} href="#/catalogo/${esc(group.id)}">${esc(group.name)} <span>${counts[index]}</span></a>`).join("")}
        </nav>
        <p class="catalog-count">${websiteHtml("catalog.count", { n: visible })}</p>
      </header>
      ${groups.length ? groups.map((group) => `
        <section class="catalog-block" data-cat="${esc(group.id)}" id="cat-${esc(group.id)}">
          <div class="catalog-head">
            <div>
              <h2>${esc(group.name)}</h2>
              <p>${esc(group.blurb || "")}</p>
            </div>
            <span class="catalog-head-count">${group.items.length}</span>
          </div>
          <div class="sku-grid" id="products-${esc(group.id)}">
            ${group.items.map((item) => catalogCard(item, variantGroups.get(item.variantGroup) || [])).join("")}
          </div>
          ${group.id === "kits" ? `<figure class="catalog-review">
            <span class="stars" aria-label="${websiteHtml("voices.stars")}">★★★★★</span>
            <blockquote>“${esc(websiteCopy("review.0.text", ensureTextTranslated(kitReview.text, getLang())))}”</blockquote>
            <figcaption>${esc(websiteCopy("review.0.name", kitReview.name))} · ${esc(websiteCopy("review.0.product", ensureTextTranslated(kitReview.product, getLang())))}</figcaption>
          </figure>` : ""}
        </section>`).join("") : `<p class="catalog-empty">${websiteHtml("catalog.empty")}</p>`}
    </section>`;
}

function viewLinea() {
  return viewCatalog();
}

function productCard(item) {
  const name = productField(item, "name") || item.name;
  const summary = productField(item, "summary") || item.summary;
  return `<article class="pick" style="--accent:${esc(item.accent)}">
    ${catalogPhoto(item, name, true)}
    <h3><a href="#/producto/${esc(item.id)}">${esc(name)}</a></h3>
    ${summary ? `<p>${esc(summary)}</p>` : ""}
    <div class="pick-row">${catalogBuyRow(item, name)}</div>
  </article>`;
}

function carousel(title, items) {
  if (!items.length) return "";
  return `
    <section class="recommend" data-carousel-wrap>
      <div class="carousel-head">
        <h2>${esc(title)}</h2>
        <div class="carousel-nav">
          <button type="button" class="icon-btn" data-act="slide" data-dir="-1" aria-label="${websiteHtml("catalog.prev")}">‹</button>
          <button type="button" class="icon-btn" data-act="slide" data-dir="1" aria-label="${websiteHtml("catalog.next")}">›</button>
        </div>
      </div>
      <div class="rail" data-rail>${items.map(productCard).join("")}</div>
    </section>`;
}

function viewProduct() {
  const product = catalogProductById(VM.parts[1]);
  if (!product) return `<section class="page"><h2 class="block-title">${websiteHtml("product.missing")}</h2><a class="btn" href="#/catalogo">${websiteHtml("product.back")}</a></section>`;
  const qty = VM.qty[product.id] || 1;
  const name = productField(product, "name") || product.name;
  const finish = productField(product, "finish") || product.finish;
  const summary = catalogSummary(product);
  const contents = catalogContents(product);
  const description = productField(product, "description") || product.description;
  const priced = !product.consultationOnly && Number(product.price) > 0;
  const facts = [
    [t("product.line"), product.line],
    [t("product.size"), product.size],
    [t("product.finish"), finish],
    [t("product.sku"), product.sku],
    [t("product.holdLabel"), product.hold ? t("product.holdValue", { n: product.hold }) : ""],
  ].filter(([, value]) => value);
  const variants = catalogVariants(product);
  const priceDetails = priced ? `
    <div class="price product-price">${priceLabel(product.price)}</div>
    ${stockLabel(product)}` : "";
  const purchase = !priced ? "" : `
    <div class="qty">
      <button type="button" data-act="qty" data-id="${esc(product.id)}" data-dir="-1">−</button>
      <span>${qty}</span>
      <button type="button" data-act="qty" data-id="${esc(product.id)}" data-dir="1">+</button>
    </div>
    <button class="btn" data-act="add" data-id="${esc(product.id)}" data-qty="${qty}" ${product.stock && Number(product.price) > 0 ? "" : "disabled"}>${websiteHtml("product.add")}</button>`;
  return `
    <article class="product-stage" style="--accent:${esc(product.accent)}">
      <div class="product-shot-lg">${catalogPhoto(product, name, false)}</div>
      <div class="product-copy">
        <a class="kicker" href="#/catalogo/${esc(product.category)}">${esc(categoryName(product.category))}</a>
        <h1>${esc(name)}</h1>
        ${summary ? `<p class="lede">${esc(summary)}</p>` : ""}
        ${variantChoices(variants, product.id)}
        ${priceDetails}
        <div class="buy-row">
          ${purchase}
          <a class="btn ghost" href="${waHref(t(priced ? "wa.product" : "wa.price", { name }))}" target="_blank" rel="noopener">${websiteHtml(priced ? "product.askWhatsapp" : "product.askPrice")}</a>
        </div>
        ${description && description !== summary ? `<p class="product-description">${esc(description)}</p>` : ""}
        ${bundleContentsList(contents)}
        ${facts.length ? `<dl class="facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
        ${contents.length ? "" : `<div class="meta">${(product.ingredients || []).map((item) => `<span class="tag">${esc(item)}</span>`).join("")}</div>`}
      </div>
      ${productPackage(product, name)}
    </article>
    ${carousel(t("product.recommend"), recommendedFor(product))}`;
}

function viewMarca() {
  const colors = [
    ["#000000", "Negro", "Autoridad"],
    ["#E52C3B", "Rojo", "Determinación"],
    ["#00C8C2", "Teal", "Contraste"],
    ["#FFD300", "Dorado", "Energía"],
    ["#585E65", "Gris", "Equilibrio"],
    ["#A4D800", "Lima", "Acento"],
  ];
  return `
    <section class="section">
      <div class="kicker">${websiteHtml("brand.kicker")}</div>
      <h2 class="block-title" style="max-width:820px;margin-top:10px">${websiteHtml("brand.title")}</h2>
      <p class="lede">${websiteHtml("brand.description")}</p>
      <div class="swatches">
        ${colors.map(([hex, name, role]) => `<article style="--swatch:${hex}"><b></b><strong>${name}</strong><span>${hex}</span><em>${role}</em></article>`).join("")}
      </div>
    </section>
    <section class="manifesto">
      <h2>${websiteHtml("brand.slogan")}</h2>
      <p>${websiteHtml("brand.manifesto")}</p>
    </section>
    <section class="section">
      <div class="bands">
        <article class="band">
          <div><img src="assets/logo-white.png" alt="Logotipo Vinicius Molding" style="width:min(460px,100%);margin:0 auto"></div>
          <div>
            <div class="kicker">${websiteHtml("brand.logoKicker")}</div>
            <h3>${websiteHtml("brand.logoTitle")}</h3>
            <p>${websiteHtml("brand.logoText")}</p>
          </div>
        </article>
        <article class="band">
          <div>
            <div class="kicker">${websiteHtml("brand.audienceKicker")}</div>
            <h3>${websiteHtml("brand.audienceTitle")}</h3>
            <p>${websiteHtml("brand.audienceText")}</p>
          </div>
          <img src="assets/isotipo-red.png" alt="Isotipo" style="width:min(280px,70%);margin:0 auto">
        </article>
      </div>
    </section>`;
}

function viewAsesor(done) {
  return phoneBlock(done);
}

function shopQty(id) {
  const row = (VM.shopCart || []).find((item) => item.id === id);
  return row ? Number(row.qty || 0) : 0;
}

function shopTotal() {
  return (VM.shopCart || []).reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0);
}

function shopProductById(id) {
  const list = (VM.shopData && VM.shopData.products) || VM.products || [];
  return list.find((item) => item.id === id) || productById(id);
}

function viewShopDetail(product) {
  const qty = shopQty(product.id) || 1;
  const name = productField(product, "name") || product.name;
  const finish = productField(product, "finish") || product.finish || "";
  const description = productField(product, "description") || product.description || product.summary || "";
  const facts = [
    [t("product.line"), product.line || ""],
    [t("product.size"), product.size || ""],
    [t("product.finish"), finish],
    [t("product.sku"), product.sku || ""],
  ].filter((row) => row[1]);
  return `
    <section class="shop-app shop-detail-app">
      <header class="shop-top">
        <button type="button" class="shop-back" data-act="shop-back">${websiteHtml("shop.back")}</button>
        ${localeControlsHtml("lang-inline")}
      </header>
      <article class="shop-detail" style="--accent:${esc(product.accent || "#E52C3B")}">
        <div class="shop-detail-shot">
          <img src="${esc(productCover(product))}" alt="${esc(name)}">
        </div>
        <div class="shop-detail-copy">
          <p class="kicker">${esc(categoryName(product.category) || product.line || "")}</p>
          <h1>${esc(name)}</h1>
          <p class="lede">${esc(description)}</p>
          <div class="price">${priceLabel(product.price)}</div>
          <p class="fine">${Number(product.price) > 0 ? moneyAlt(product.price) : ""}</p>
          <dl class="facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
          <div class="meta">${(product.ingredients || []).map((item) => `<span class="tag">${esc(item)}</span>`).join("")}</div>
          <div class="buy-row">
            <div class="shop-qty">
              <button type="button" data-act="shop-qty" data-id="${esc(product.id)}" data-dir="-1">−</button>
              <b>${qty}</b>
              <button type="button" data-act="shop-qty" data-id="${esc(product.id)}" data-dir="1">+</button>
            </div>
            <button type="button" class="shop-add" data-act="shop-add" data-id="${esc(product.id)}" ${Number(product.price) > 0 ? "" : "disabled"}>${websiteHtml("shop.add")}</button>
          </div>
        </div>
      </article>
      <footer class="shop-bar">
        <div>
          <strong>${money(shopTotal())}</strong>
          <span>${websiteHtml("shop.inCart", { n: (VM.shopCart || []).reduce((n, item) => n + Number(item.qty || 0), 0) })}</span>
        </div>
        <button type="button" class="shop-send" data-act="shop-confirm" ${(VM.shopCart || []).length ? "" : "disabled"}>${websiteHtml("shop.send")}</button>
      </footer>
    </section>`;
}

function viewShop() {
  const data = VM.shopData || {};
  const products = data.products || VM.products || [];
  const confirmed = data.status === "confirmed" || VM.shopDone;
  const cart = VM.shopCart || [];
  if (VM.qs?.get("revisar") === "1" && !confirmed) {
    const phone = /^\d{10,15}$/.test(data.chatPhone || "") ? data.chatPhone : "";
    const action = (message) => "https://wa.me/" + phone + "?text=" + encodeURIComponent(message);
    return `<section class="page">
      <p class="kicker">Vinicius Molding · ${websiteHtml("nav.whatsapp")}</p><h1 class="block-title">${websiteHtml("shop.review")}</h1>
      <div class="stack">${cart.map(row => `<div class="line-item">
        <strong>${esc(row.name)}</strong><span>${row.qty} × ${money(row.price)}</span></div>`).join("") ||
        `<p>${websiteHtml("shop.empty")}</p>`}
      <strong>${websiteHtml("cart.total")} · ${money(cart.reduce((sum, row) => sum + row.price * row.qty, 0))}</strong></div>
      <div class="buy-row">
        <button class="btn" type="button" data-act="shop-confirm" ${cart.length ? "" : "disabled"}>${websiteHtml("shop.confirm")}</button>
        ${phone ? `<a class="btn ghost" href="${esc(action("Cancelar pedido"))}">${websiteHtml("shop.cancel")}</a>
        <a class="btn ghost" href="${esc(action("Corregir"))}">${websiteHtml("shop.correct")}</a>` : ""}
      </div>
    </section>`;
  }
  if (confirmed) {
    return `
      <section class="shop-app">
        <header class="shop-top">
          <img src="assets/logo-white.png" alt="Vinicius Molding">
          <p>${websiteHtml("shop.tagline")}</p>
          ${localeControlsHtml("lang-inline")}
        </header>
        <div class="shop-done">
          <h1>${websiteHtml("shop.doneTitle")}</h1>
          <p>${websiteHtml("shop.doneText", { ref: data.quoteRef ? " · " + esc(data.quoteRef) : "" })}</p>
        </div>
      </section>`;
  }
  const focus = VM.shopFocus ? shopProductById(VM.shopFocus) : null;
  if (focus) return viewShopDetail(focus);
  const groups = {};
  products.forEach((item) => {
    const key = item.category || "otros";
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });
  const labels = {
    molding: t("cat.molding"),
    kits: t("cat.kits"),
    kids: t("cat.kids"),
    limpieza: t("cat.limpieza"),
    tratamiento: t("cat.tratamiento"),
    cuerpo: t("cat.cuerpo"),
  };
  return `
    <section class="shop-app">
      <header class="shop-top">
        <img src="assets/logo-white.png" alt="Vinicius Molding">
        <div>
          <strong>${websiteHtml("shop.title")}</strong>
          <p>${websiteHtml("shop.lede")}</p>
        </div>
        ${localeControlsHtml("lang-inline")}
      </header>
      <div class="shop-list">
        ${Object.keys(groups).map((key) => `
          <div class="shop-group">
            <h2>${esc(labels[key] || key)}</h2>
            ${groups[key].map((item) => {
              const qty = shopQty(item.id);
              const name = productField(item, "name") || item.name;
              const summary = productField(item, "summary") || item.summary || "";
              return `
                <article class="shop-card" style="--accent:${esc(item.accent || "#E52C3B")}" data-act="shop-open" data-id="${esc(item.id)}" role="button" tabindex="0">
                  <img src="${esc(productCover(item))}" alt="${esc(name)}" loading="lazy">
                  <div class="shop-card-body">
                    <strong>${esc(name)}</strong>
                    <em>${esc(item.size || "")} · ${esc(item.sku || "")}</em>
                    <p>${esc(summary)}</p>
                    <div class="shop-card-row">
                      <span>${priceLabel(item.price)}</span>
                      ${qty ? `
                        <div class="shop-qty" data-stop="1">
                          <button type="button" data-act="shop-qty" data-id="${esc(item.id)}" data-dir="-1">−</button>
                          <b>${qty}</b>
                          <button type="button" data-act="shop-qty" data-id="${esc(item.id)}" data-dir="1">+</button>
                        </div>` : `
                        <button type="button" class="shop-add" data-act="shop-add" data-id="${esc(item.id)}" data-stop="1" ${Number(item.price) > 0 ? "" : "disabled"}>${websiteHtml("shop.add")}</button>`}
                    </div>
                  </div>
                </article>`;
            }).join("")}
          </div>`).join("")}
      </div>
      <footer class="shop-bar">
        <div>
          <strong>${money(shopTotal())}</strong>
          <span>${websiteHtml("shop.inCart", { n: cart.reduce((n, item) => n + Number(item.qty || 0), 0) })}</span>
        </div>
        <button type="button" class="shop-send" data-act="shop-confirm" ${cart.length ? "" : "disabled"}>${websiteHtml("shop.send")}</button>
      </footer>
    </section>`;
}

function viewCart() {
  const items = cartDetailed();
  if (!items.length) return `<section class="page"><h1 class="block-title">${websiteHtml("cart.empty")}</h1><a class="btn" href="#/catalogo">${websiteHtml("cart.back")}</a></section>`;
  return `
    <section class="cart-layout">
      <div>
        <h1 class="block-title" style="margin-bottom:16px">${websiteHtml("cart.title")}</h1>
        ${items.map((item) => `
          <article class="line-item">
            <img src="${esc(productCover(item))}" alt="" loading="lazy">
            <div>
              <strong>${esc(productField(item, "name") || item.name)}</strong>
              <div class="fine">${money(item.price)}</div>
              <div class="qty" style="margin-top:8px">
                <button data-act="cart-qty" data-id="${esc(item.id)}" data-dir="-1">−</button>
                <span>${item.qty}</span>
                <button data-act="cart-qty" data-id="${esc(item.id)}" data-dir="1">+</button>
              </div>
            </div>
            <div>
              <div class="price">${money(item.price * item.qty)}</div>
              <button class="linkish" data-act="remove" data-id="${esc(item.id)}">${websiteHtml("cart.remove")}</button>
            </div>
          </article>`).join("")}
      </div>
      <aside class="summary">
        <h3>${websiteHtml("cart.total")}</h3>
        <div class="sum-row"><strong>${money(cartTotal())}</strong></div>
        <p class="fine">${getCurrency() === "USD" ? t("cur.noteUsd") : t("cur.noteCop")}</p>
        <p class="fine">${websiteHtml("cur.trm", { rate: new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(usdRate()) + " COP" })}</p>
        <a class="btn full" href="#/pago">${websiteHtml("cart.send")}</a>
      </aside>
    </section>
    ${carousel(t("cart.complements"), complementaryFor(items[items.length - 1]))}`;
}

function viewCheckout() {
  const items = cartDetailed();
  if (!items.length) return viewCart();
  return `
    <section class="checkout-layout">
      <form class="form panel-card" data-form="checkout">
        <h1>${websiteHtml("checkout.title")}</h1>
        <p class="fine">${websiteHtml("checkout.fine")}</p>
        <label>${websiteHtml("checkout.name")}<input name="name" autocomplete="name" maxlength="80" required></label>
        <label>${websiteHtml("checkout.city")}<input name="city" autocomplete="address-level2" maxlength="80" required></label>
        <button class="btn" type="submit">${websiteHtml("checkout.submit")}</button>
      </form>
      <aside class="summary">
        <h3>${money(cartTotal())}</h3>
        ${items.map((item) => `<div class="sum-row"><span>${item.qty} × ${esc(productField(item, "name") || item.name)}</span><span>${money(item.price * item.qty)}</span></div>`).join("")}
      </aside>
    </section>`;
}

function viewOrder(order, pending) {
  if (pending) return `<section class="page"><p>${websiteHtml("order.confirming")}</p></section>`;
  if (!order) return `<section class="page"><h2 class="block-title">${websiteHtml("order.missing")}</h2></section>`;
  const simulate = !VM.config.wompiReady && order.status === "pendiente_pago";
  return `
    <section class="page" style="max-width:760px">
      <div class="kicker">${esc(order.reference)}</div>
      <h2 class="block-title">${esc(statusLabel(order.status))}</h2>
      <div class="panel-card">${(order.items || []).map((item) => `<div class="sum-row"><span>${item.qty} × ${esc(item.name)}</span><span>${money(item.price * item.qty)}</span></div>`).join("")}</div>
      ${simulate ? `<div class="hero-actions"><button class="btn" data-act="simulate" data-status="APPROVED" data-ref="${esc(order.reference)}" data-token="${esc(order.token)}">Simular pago aprobado</button><button class="btn ghost" data-act="simulate" data-status="DECLINED" data-ref="${esc(order.reference)}" data-token="${esc(order.token)}">Simular rechazo</button></div>` : ""}
    </section>`;
}

function viewLogin() {
  return `
    <main class="panel-login">
      <header class="panel-login-header">
        <a class="panel-brand" href="#/inicio"><img src="assets/logo-white.png" alt="Vinicius Molding"></a>
        <a class="panel-crumb" href="#/inicio">← ${websiteHtml("nav.home")}</a>
      </header>
      <div class="panel-login-body">
        <div class="panel-login-visual" aria-hidden="true"><div class="panel-login-orbit">
          <span class="panel-login-ring"></span><span class="panel-login-ring"></span>
          <img src="assets/inicio/cera-cerrada.webp" width="675" height="608" alt="">
        </div></div>
        <div class="panel-login-access"><form class="login-card form" data-form="login">
          <div class="panel-login-intro">
            <p class="panel-eyebrow">${websiteHtml("nav.panel")}</p>
            <h1>${websiteHtml("login.title")}</h1>
            <p>${websiteHtml("login.hint")}</p>
          </div>
          <label>${websiteHtml("login.user")}<input name="username" autocomplete="username" autocapitalize="none" required></label>
          <div class="panel-login-field"><label for="panel-auth-key">${websiteHtml("login.pass")}</label>
            <div class="panel-login-secret"><input id="panel-auth-key" name="password" type="password" autocomplete="current-password" required>
            <button type="button" data-act="login-password" aria-controls="panel-auth-key" aria-pressed="false">${websiteHtml("login.show")}</button></div>
          </div>
          <p class="panel-form-error" data-login-error role="alert" hidden></p>
          <button class="btn" type="submit">${websiteHtml("login.submit")}</button>
        </form>
        ${fieldInstallControl()}
        ${langSwitcherHtml("lang-inline")}</div>
      </div>
    </main>`;
}
