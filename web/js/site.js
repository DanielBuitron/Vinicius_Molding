const TESTIMONIOS = [
  { initials: "AM", name: "Andrés M.", product: "Kit Capilar", text: "Desde que uso Vinicius Molding siento mi cabello más fuerte y con mejor apariencia. Me encantó el resultado." },
  { initials: "JC", name: "Juan C.", product: "Shampoo", text: "El shampoo deja el cabello limpio, suave y con una sensación muy agradable. Ya se volvió parte de mi rutina." },
  { initials: "SR", name: "Sebastián R.", product: "Tónico Capilar", text: "Llevo varias semanas usando el tónico y estoy muy satisfecho con cómo se ve mi cabello. Excelente producto." },
  { initials: "DP", name: "David P.", product: "Kit Completo", text: "Compré el kit completo y me gustó mucho la combinación de productos. Mi cabello se siente más cuidado y saludable." },
];

const PIECE_WORDS = ["Cero", "Una pieza", "Dos piezas", "Tres piezas", "Cuatro piezas", "Cinco piezas", "Seis piezas", "Siete piezas", "Ocho piezas", "Nueve piezas", "Diez piezas", "Once piezas", "Doce piezas", "Trece piezas", "Catorce piezas"];

function pieceLabel(n) {
  if (typeof t === "function") {
    if (n === 0) return t("piece.0");
    if (n === 1) return t("piece.1");
    return t("piece.n", { n });
  }
  return PIECE_WORDS[n] || `${n} piezas`;
}

const CATALOG = [
  { id: "molding", name: "Línea Molding", blurb: "Ceras, pasta, pomada y gel para armar el peinado y sostenerlo." },
  { id: "kits", name: "Kits", blurb: "Rutinas completas de crecimiento, restauración y cuidado capilar." },
  { id: "combos", name: "Combos", blurb: "Productos que puedes comprar juntos." },
  { id: "limpieza", name: "Limpieza", blurb: "Shampoos sin sal y ducha íntima." },
  { id: "tratamiento", name: "Tratamiento", blurb: "Tónico para el cuero cabelludo y serum de barba." },
  { id: "kids", name: "Kids", blurb: "La cera de fibra, en una edición para los más jóvenes." },
  { id: "cuerpo", name: "Cuerpo", blurb: "Splash y gel de afeitado para la rutina de cada día." },
  { id: "accesorios", name: "Accesorios", blurb: "Herramientas y tapetes para la barbería." },
];

const SITE = {
  whatsapp: "573235835137",
  city: "Cali, Valle del Cauca",
  apiBase: "https://viniciusmolding.com",
  siteBase: "https://viniciusmolding.com",
  usdRate: 4000, // fallback si la TRM del BanRep no carga
  products: [
    { id: "cera-brillo", sku: "VM-CB-150", name: "Cera moldeadora", line: "Línea Molding", finish: "Brillo medio", category: "molding", size: "150 g", price: 36000, stock: 56, accent: "#E52C3B", image: "assets/products/cera-brillo.jpg", summary: "Define y moldea con brillo medio. Keratina, romero y aloe vera.", description: "Cera moldeadora de brillo medio. Keratina, romero, aloe vera y cera de abeja para un peinado que se mantiene.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 4, featured: true },
    { id: "cera-fibra", sku: "VM-CF-150", name: "Cera y fibra", line: "Línea Molding", finish: "Acabado húmedo", category: "molding", size: "150 g", price: 36000, stock: 48, accent: "#6D4AFF", image: "assets/products/cera-fibra.jpg", summary: "Acabado húmedo con textura, como salido de la barbería.", description: "Cera y fibra en una sola fórmula para un acabado húmedo con textura. Keratina, romero, aloe vera y cera de abeja.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 4, featured: true },
    { id: "pasta", sku: "VM-PA-150", name: "Pasta moldeadora", line: "Línea Molding", finish: "Brillante", category: "molding", size: "150 g", price: 36000, stock: 34, accent: "#00C8C2", image: "assets/products/pasta.jpg", summary: "Brillo elegante y fijación para un aspecto profesional.", description: "Pasta moldeadora brillante. Keratina, romero, aloe vera y cera de abeja.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 4, featured: true },
    { id: "pomada", sku: "VM-PM-150", name: "Pomada", line: "Línea Molding", finish: "Acabado mate", category: "molding", size: "150 g", price: 36000, stock: 40, accent: "#FFD300", image: "assets/products/pomada.jpg", summary: "Control para el cabello rebelde, con acabado mate.", description: "Pomada moldeadora mate. Keratina, romero, aloe vera y cera de abeja para un peinado natural.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 5, featured: false },
    { id: "gel-cubre-canas", sku: "VM-GC-150", name: "Cubre canas", line: "Línea Molding", finish: "Acabado húmedo brillante", category: "molding", size: "150 g", price: 36000, stock: 28, accent: "#C5CAD1", image: "assets/products/gel-cubre-canas.jpg", summary: "Cubre las canas con un acabado húmedo brillante.", description: "Gel cubre canas. Acabado húmedo brillante. Keratina, romero, aloe vera y cera de abeja.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 3, featured: true },
    { id: "cera-kids", sku: "VM-KD-150", name: "Cera niños", line: "Línea Molding", finish: "Fijación suave", category: "kids", size: "150 g", price: 36000, stock: 8, accent: "#E52C3B", image: "assets/products/cera-kids.jpg", summary: "Fórmula suave para el cabello de los más jóvenes.", description: "Cera de fibra Kids. Fijación pensada para cabello infantil, con keratina, romero, aloe vera y cera de abeja.", ingredients: ["Keratina", "Romero", "Aloe vera", "Cera de abeja"], hold: 3, featured: false },
    { id: "shampoo-proteccion", sku: "VM-SH-500", name: "Shampoo protección capilar", line: "Línea Cuidado personal", finish: "Sin sal", category: "limpieza", size: "500 g", price: 49000, stock: 62, accent: "#E52C3B", image: "assets/products/shampoo-proteccion.jpg", summary: "Fortalece el cabello y ayuda a reducir la caída por quiebre. Sin sal.", description: "Shampoo de protección capilar con romero, keratina, cebolla, aloe vera, zanahoria y ácido hialurónico. Fórmula sin sal.", ingredients: ["Romero", "Keratina", "Cebolla", "Aloe vera", "Zanahoria", "Ácido hialurónico"], hold: null, featured: true },
    { id: "shampoo-carbon", sku: "VM-SC-500", name: "Shampoo anticaspa carbón activo", line: "Línea Cuidado personal", finish: "Sin sal", category: "limpieza", size: "500 ml", price: 49000, stock: 44, accent: "#FFD300", image: "assets/products/shampoo-carbon.jpg", summary: "Ayuda a eliminar la caspa y controla el exceso de grasa. Sin sal.", description: "Shampoo de carbón activo. Adiós caspa y picazón. Romero, keratina, cebolla, aloe vera y ácido hialurónico. Sin sal.", ingredients: ["Carbón activo", "Romero", "Keratina", "Cebolla", "Aloe vera", "Ácido hialurónico"], hold: null, featured: true },
    { id: "ducha-intima", sku: "VM-DI-180", name: "Ducha íntima", line: "Línea Cuidado personal", finish: "For men", category: "limpieza", size: "180 g", price: 29000, stock: 38, accent: "#A4D800", image: "assets/products/ducha-intima.jpg", summary: "Higiene masculina. Sin fragancia, colorantes ni parabenos.", description: "Ducha íntima for men. Fórmula sin fragancia, sin colorantes y sin parabenos.", ingredients: ["Sin fragancia", "Sin colorantes", "Sin parabenos"], hold: null, featured: false },
    { id: "tonico", sku: "VM-TO-065", name: "Tónico orgánico", line: "Línea Cuidado personal", finish: "Cabello, barba y cejas", category: "tratamiento", size: "65 ml", price: 67000, stock: 31, accent: "#FFD300", image: "assets/products/tonico.jpg", summary: "Nutre, fortalece y estimula el crecimiento.", description: "Tónico orgánico para cabello, barba y cejas. Romero, biotina, queratina, ácido hialurónico y aloe vera.", ingredients: ["Romero", "Biotina", "Queratina", "Ácido hialurónico", "Aloe vera"], hold: null, featured: true },
    { id: "tonico-minoxidil", sku: "VM-TM-065", name: "Tónico Minoxidil 12.5%", line: "Línea Cuidado personal", finish: "Cabello, barba y cejas", category: "tratamiento", size: "65 ml", price: 47000, stock: 24, accent: "#00C8C2", image: "assets/products/tonico-minoxidil.jpg", summary: "Nutre, fortalece y estimula el crecimiento con minoxidil 12.5%.", description: "Tónico Minoxidil 12.5% para cabello, barba y cejas. Estimula el crecimiento y fortalece el folículo.", ingredients: ["Minoxidil 12.5%", "Romero", "Aloe vera"], hold: null, featured: true },
    { id: "serum-barba", sku: "VM-SB-065", name: "Serum barba y crecimiento", line: "Línea Cuidado personal", finish: "Acondiciona", category: "tratamiento", size: "65 ml", price: 30000, stock: 27, accent: "#A4D800", image: "assets/products/serum-barba.jpg", summary: "Nutre, suaviza y fortalece la barba.", description: "Serum para barba y bigote. Aceite de argán, jojoba y aloe vera para peinarla y darle brillo.", ingredients: ["Aceite de argán", "Jojoba", "Aloe vera"], hold: null, featured: true },
    { id: "splash", sku: "VM-BS-250", name: "Body splash for men", line: "Línea Cuidado personal", finish: "For men", category: "cuerpo", size: "250 ml", price: 29000, stock: 36, accent: "#4BA3DC", image: "assets/products/splash.jpg", summary: "Splash corporal. Eucalipto y mentol.", description: "Body splash for men. Se aplica en la zona del cuerpo que se requiera. Agua, alcohol, eucalipto y mentol.", ingredients: ["Eucalipto", "Mentol", "Alcohol"], hold: null, featured: true },
    { id: "shaving-gel", sku: "VM-SG-250", name: "Shaving gel for men", line: "Línea Cuidado personal", finish: "Con aloe vera", category: "cuerpo", size: "250 ml", price: 29000, stock: 33, accent: "#FF6A00", image: "assets/products/shaving-gel.jpg", summary: "Gel de afeitar for men. Con aloe vera.", description: "Shaving gel for men. Contiene aloe vera. 250 ml.", ingredients: ["Aloe vera", "Eucalipto", "Mentol"], hold: null, featured: true },
    { id: "kit-capilar", sku: "VM-KIT-CAP", name: "Kit Capilar", line: "Kits y combos", finish: "Anticaída", category: "kits", size: "Combo", price: 156000, stock: 18, accent: "#E52C3B", image: "assets/products/kit-capilar.jpg", summary: "Fortalece el cabello y ayuda a reducir la caída.", description: "Kit Capilar pensado para fortalecer el cabello y ayudar a reducir la caída con una rutina completa.", ingredients: ["Shampoo", "Tónico", "Rutina diaria"], hold: null, featured: true },
    { id: "kit-capilar-avanzado", sku: "VM-KIT-AVA", name: "Kit Capilar Avanzado", line: "Kits y combos", finish: "Con dermaroller", category: "kits", size: "Combo", price: 189000, stock: 14, accent: "#00C8C2", image: "assets/products/kit-capilar-avanzado.jpg", summary: "Cabello, barba y cejas con dermaroller de microagujas.", description: "Kit Capilar Avanzado para cabello, barba y cejas. Incluye dermaroller para complementar la rutina mediante microagujas.", ingredients: ["Tónico", "Dermaroller", "Cuidado avanzado"], hold: null, featured: true },
    { id: "kit-capilar-avanzado-plus", sku: "VM-KIT-AVP", name: "Kit Capilar Avanzado Plus", line: "Kits y combos", finish: "Barba y cejas", category: "kits", size: "Combo", price: 119000, stock: 16, accent: "#6D4AFF", image: "assets/products/kit-capilar-avanzado-plus.jpg", summary: "Rutina avanzada para cabello, barba y cejas.", description: "Kit Capilar Avanzado con enfoque en cabello, barba y cejas. Complementa la rutina con dermaroller.", ingredients: ["Tónico", "Dermaroller"], hold: null, featured: true },
    { id: "kit-capilar-completo", sku: "VM-KIT-COM", name: "Kit Capilar Completo", line: "Kits y combos", finish: "Con dermaroller", category: "kits", size: "Combo", price: 101000, stock: 20, accent: "#FFD300", image: "assets/products/kit-capilar-completo.jpg", summary: "Rutina completa con dermaroller de microagujas.", description: "Kit capilar completo. El dermaroller complementa la rutina capilar mediante microagujas.", ingredients: ["Rutina completa", "Dermaroller"], hold: null, featured: true },
    { id: "kit-12-5", sku: "VM-KIT-125", name: "Kit Capilar 12.5%", line: "Kits y combos", finish: "Tónico + rodillo", category: "kits", size: "Combo", price: 67000, stock: 22, accent: "#A4D800", image: "assets/products/kit-12-5.jpg", summary: "Tónico 12.5% + rodillo para cabello, barba y cejas.", description: "Kit Capilar, Barba y Cejas 12.5%. Incluye tónico y rodillo de microagujas.", ingredients: ["Tónico 12.5%", "Dermaroller"], hold: null, featured: true },
    { id: "kit-crecimiento-23", sku: "VM-KIT-23", name: "Kit Crecimiento Capilar 23%", line: "Kits y combos", finish: "Anticaída", category: "kits", size: "Combo", price: 205000, stock: 12, accent: "#E52C3B", image: "assets/products/kit-crecimiento-23.jpg", summary: "Fortalece y ayuda a combatir la caída capilar.", description: "Kit de crecimiento capilar 23% para fortalecer y ayudar a combatir la caída.", ingredients: ["Tratamiento 23%", "Rutina intensiva"], hold: null, featured: true },
    { id: "kit-organico", sku: "VM-KIT-ORG", name: "Kit Orgánico", line: "Kits y combos", finish: "Con dermaroller", category: "kits", size: "Combo", price: 119000, stock: 15, accent: "#00C8C2", image: "assets/products/kit-organico.jpg", summary: "Cabello, barba y cejas con dermaroller.", description: "Kit Orgánico para cabello, barba y cejas. Complementa la rutina con dermaroller de microagujas.", ingredients: ["Tónico orgánico", "Dermaroller"], hold: null, featured: true },
    { id: "kit-organico-avanzado", sku: "VM-KIT-ORA", name: "Kit Orgánico Avanzado", line: "Kits y combos", finish: "Con rodillo", category: "kits", size: "Combo", price: 189000, stock: 11, accent: "#FFD300", image: "assets/products/kit-organico-avanzado.jpg", summary: "Tratamiento de crecimiento para cabello, barba y cejas + rodillo.", description: "Kit Orgánico Avanzado: tratamiento de crecimiento para cabello, barba y cejas con rodillo de microagujas.", ingredients: ["Tónico orgánico", "Dermaroller", "Rutina avanzada"], hold: null, featured: true },
    { id: "kit-restaurador", sku: "VM-KIT-RES", name: "Kit Restaurador Capilar", line: "Kits y combos", finish: "Shampoo + tónico", category: "kits", size: "Combo", price: 205000, stock: 10, accent: "#585E65", image: "assets/products/kit-restaurador.jpg", summary: "Shampoo + tónico orgánico para combatir la caída.", description: "Kit Restaurador Capilar con shampoo y tónico orgánico. Fortalece y ayuda a combatir la caída capilar.", ingredients: ["Shampoo", "Tónico orgánico"], hold: null, featured: true }
  ]
};

function waHref(text) {
  const number = (VM.config && VM.config.whatsapp) || SITE.whatsapp;
  const fallback = typeof t === "function" ? t("wa.default") : "Hola, quiero hablar con un asesor de Vinicius Molding.";
  const msg = encodeURIComponent(text || fallback);
  return "https://wa.me/" + number + "?text=" + msg;
}

function iconWhatsapp() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.4a10.1 10.1 0 0 0 4.65 1.12h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.4 17.5 2 12.04 2zm5.76 14.15c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.42-.14-.95-.31-1.64-.6-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.16-1.54-1.16-2.94s.73-2.08 1-2.37c.24-.27.64-.39 1.02-.39.12 0 .23 0 .33.01.3.01.45.03.65.5.24.58.82 2 .89 2.15.07.14.12.32.02.51-.09.19-.14.31-.28.48-.14.17-.29.37-.42.5-.14.13-.28.28-.12.54.16.27.71 1.17 1.52 1.89 1.05.93 1.93 1.22 2.2 1.36.27.14.43.12.59-.07.16-.19.68-.79.86-1.06.18-.27.36-.22.6-.13.24.09 1.54.73 1.8.86.27.13.44.2.51.31.06.11.06.64-.18 1.32z"/></svg>';
}

function productShot(product, alt) {
  const href = product.id ? `#/producto/${esc(product.id)}` : "";
  const tag = href ? "a" : "div";
  const link = href ? ` href="${href}"` : "";
  return `<${tag} class="product-shot"${link} aria-label="${esc(alt)}">
    <img src="${esc(productCover(product))}" alt="${esc(alt)}" decoding="async" draggable="false">
  </${tag}>`;
}

const OPENABLE_PACKAGES = new Set(["cera-brillo", "cera-fibra", "pasta", "pomada", "gel-cubre-canas", "cera-kids"]);
const PRODUCT_PACKAGES = new Set([...OPENABLE_PACKAGES, "pasta-minoxidil", "shampoo-proteccion", "shampoo-carbon",
  "ducha-intima", "tonico", "tonico-minoxidil", "tonico-23", "serum-barba", "splash", "shaving-gel"]);
const CATALOG_NEEDS = {
  styling: ["cera-brillo", "cera-fibra", "pasta", "pomada", "pasta-minoxidil", "cera-kids"],
  hair: ["shampoo-proteccion", "tonico", "tonico-minoxidil", "tonico-23", "kit-capilar", "kit-capilar-avanzado",
    "kit-capilar-avanzado-plus", "kit-capilar-completo", "kit-12-5", "kit-crecimiento-23", "kit-organico",
    "kit-organico-avanzado", "kit-restaurador", "shampoo-y-minoxidil-12-5"],
  beard: ["serum-barba", "tonico", "tonico-minoxidil", "lapiz-para-barba", "kit-capilar-avanzado",
    "kit-capilar-avanzado-plus", "kit-capilar-completo", "kit-12-5", "kit-organico", "kit-organico-avanzado"],
  gray: ["gel-cubre-canas"],
  dandruff: ["shampoo-carbon", "ducha-intima-y-shampoo-carbon"],
};
const CATALOG_BENEFITS = {
  "pasta-minoxidil": "minoxidilPaste",
  "ducha-intima": "wash",
  "tonico-23": "scalp",
  splash: "refresh",
  "shaving-gel": "shave",
  "kit-capilar": "scalp",
  "kit-capilar-avanzado": "hairBeard",
  "kit-capilar-avanzado-plus": "hairBeard",
  "kit-capilar-completo": "hairBeard",
  "kit-12-5": "hairBeard",
  "kit-crecimiento-23": "scalp",
  "kit-organico": "hairBeard",
  "kit-organico-avanzado": "hairBeard",
  "kit-restaurador": "scalp",
};
const CATALOG_ADDITIONS = CATALOG_ACCESSORIES.concat(CATALOG_COMBOS, {
  id: "tonico-23",
  name: "Tónico Minoxidil 23%",
  finish: "23%",
  category: "tratamiento",
  size: "65 ml",
  accent: "#E52C3B",
  image: "assets/revista-productos/tonico-23.webp",
  summary: "Tónico capilar con minoxidil 23%.",
  description: "Tónico Minoxidil 23% en presentación de 65 ml.",
  consultationOnly: true,
  en: { name: "Minoxidil Tonic 23%", summary: "Hair tonic with 23% minoxidil.", description: "23% minoxidil tonic in a 65 ml bottle." },
  zh: { name: "23% 米诺地尔头皮护理液", summary: "含 23% 米诺地尔的头皮护理液。", description: "23% 米诺地尔护理液，65 毫升装。" },
});
const CATALOG_ADDITIONS_BY_ID = new Map(CATALOG_ADDITIONS.map((item) => [item.id, item]));
const WEBSITE_LAYOUT = {
  home: ["presentacion", "estilo"],
  menu: ["estilo", "inicio", "catalogo", "testimonios", "login"],
  catalog: ["molding", "kits", "combos", "limpieza", "tratamiento", "kids", "cuerpo", "accesorios"],
  footer: ["marca", "enlaces", "asesor", "redes", "idioma"],
};
const WEBSITE_SOCIAL = { instagram: "https://www.instagram.com/viniciusmolding/", tiktok: "https://www.tiktok.com/@viniciusmolding" };

function websiteLayout(group, settings = window.websiteContent) {
  const defaults = WEBSITE_LAYOUT[group];
  const rows = settings?.layout?.[group] || [];
  const saved = new Map(rows.map(row => [row.id, row]));
  return [...rows, ...defaults.filter(id => !saved.has(id)).map(id => ({ id, visible: true }))];
}

function websiteSectionVisible(group, id) {
  return websiteLayout(group).find(row => row.id === id)?.visible !== false;
}

const LEGACY_ACCESSORIES = new Map(Object.entries({
  cuadros: "cuadro-redondo-closed",
  demarroller: "dermaroller",
  "lapiz-barba": "lapiz-para-barba",
  patillera: "patillera-plateada",
  soplador: "soplador-200w",
  "tapete-iman": "tapete-con-iman-tijeras",
  "tapete-sin-iman": "tapete-sin-iman-barbershop",
}));
function catalogEntry(product) {
  const approved = CATALOG_ADDITIONS_BY_ID.get(product.id);
  if (approved?.category === "combos") {
    return { ...approved, ...product, category: product.category || "combos", consultationOnly: !(Number(product.price) > 0) };
  }
  const image = String(product.image || "").split("?")[0].replace(/^\//, "");
  if (approved?.category !== "accesorios") return product;
  if (product.customContent || (image && !image.startsWith("assets/products/" + product.id + "."))) {
    return { ...product, variantGroup: approved.variantGroup, variantColor: approved.variantColor, variantThumbnail: approved.variantThumbnail };
  }
  return { ...product, ...approved, consultationOnly: !(Number(product.price) > 0) };
}

function catalogProducts() {
  const products = new Map();
  const hidden = new Set(VM.hiddenProducts || []);
  for (const product of VM.products || []) {
    if (hidden.has(product.id) || LEGACY_ACCESSORIES.has(product.id) || products.has(product.id)) continue;
    products.set(product.id, catalogEntry(product));
  }
  for (const product of CATALOG_ADDITIONS) {
    if (!hidden.has(product.id) && !products.has(product.id)) products.set(product.id, product);
  }
  return [...products.values()].filter((item) => item.active !== false);
}

function catalogProductById(id) {
  const canonicalId = LEGACY_ACCESSORIES.get(id) || id;
  if (VM.hiddenProducts?.includes(canonicalId)) return undefined;
  const product = productById(canonicalId);
  return product ? catalogEntry(product) : CATALOG_ADDITIONS_BY_ID.get(canonicalId);
}

function catalogVariants(product) {
  return product.variantGroup ? catalogProducts().filter((item) => item.variantGroup === product.variantGroup) : [];
}

function catalogVariantCards(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item.variantGroup) return true;
    if (seen.has(item.variantGroup)) return false;
    seen.add(item.variantGroup);
    return true;
  });
}

function catalogSummary(product) {
  const benefit = CATALOG_BENEFITS[product.id];
  if (benefit && !product.customContent) return t("catalog.benefit." + benefit);
  return productField(product, "summary") || product.summary || "";
}

function bundleComponentName([id, , presentation]) {
  if (presentation === "skinRoller") return t("catalog.component.skinRoller");
  const component = catalogProductById(id) || SITE.products.find((item) => item.id === id);
  const name = component ? productField(component, "name") || component.name : id;
  return presentation ? t("catalog.component." + presentation, { name }) : name;
}

function catalogContents(product) {
  return (product.bundleContents || BUNDLE_CONTENTS[product.id] || [])
    .map((item) => `${item[1] || 1} × ${bundleComponentName(item)}`);
}

function catalogPhoto(product, alt, linked, { autoplay = true, cutoutsOnly = false } = {}) {
  const photos = cutoutsOnly ? studioPhotoChoices(product.id).filter((photo) => photo.cutout) : productPhotos(product);
  if (cutoutsOnly && !photos.length) return "";
  if (!cutoutsOnly && Object.hasOwn(BUNDLE_ROLLER_CROPS, product.id) && product.id !== "kit-organico-avanzado") {
    const rollerIndex = photos.findIndex((photo) => photo.crop);
    if (rollerIndex !== -1) {
      const label = photos[rollerIndex].label;
      photos[rollerIndex] = { ...studioPhotographSlide("dermaroller", "producto-y-caja", "pack"), label };
    }
  }
  if (!photos.length) {
    const fallback = productCover(product);
    photos.push({ src: fallback, small: fallback, label: t("gallery.front") });
  }
  const studio = photos.length > 1;
  const cover = photos[0];
  const style = `catalog-photo${cover.cutout ? " cutout" : ""}${cover.framed ? " framed-photo" : ""}`;
  const image = studioPhotoFrame(`<img data-photo-image src="${esc(linked ? cover.small : cover.src)}" alt="${esc(alt + " · " + cover.label)}"
    ${linked ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" draggable="false">`, cover.crop);
  const slide = linked
    ? `<a class="${style}" href="#/producto/${esc(product.id)}">${image}</a>`
    : `<button type="button" class="${style}" data-studio-zoom aria-label="${esc(t("gallery.zoom"))}">
      ${image}<span class="photo-zoom-sign" aria-hidden="true">+</span></button>`;
  const arrows = studio ? studioArrows() : "";
  return `<div class="photo-gallery ${linked ? "photo-carousel-card" : "photo-carousel-detail"}" data-photo-gallery data-photos="${esc(JSON.stringify(photos))}" data-photo-index="0" data-photo-name="${esc(alt)}">
    <div class="photo-carousel-stage" data-photo-stage>${slide}${arrows}
      <span class="photo-carousel-count" data-photo-count aria-live="polite" ${studio ? "" : "hidden"}>1 / ${photos.length}</span>
      ${studio && autoplay ? `<button type="button" class="photo-carousel-playback" data-studio-playback aria-label="${esc(t("gallery.pause"))}">Ⅱ</button>` : ""}
    </div>
    ${!linked && studio ? `<div class="photo-thumbnails">${photos.map((photo, index) =>
        `<button type="button" data-photo-select="${index}" aria-pressed="${index === 0}">
          <span class="photo-thumbnail-image">${studioPhotoFrame(`<img src="${esc(photo.small)}" alt="" loading="lazy" decoding="async" draggable="false">`, photo.crop)}</span>
          <span class="photo-thumbnail-label">${esc(photo.label)}</span>
        </button>`
      ).join("")}</div>` : ""}
    ${linked ? "" : `<dialog class="photo-gallery-dialog" aria-label="${esc(alt)}">
      <form method="dialog"><button type="submit">${esc(t("mag.close"))}</button></form>
      <div class="photo-carousel-stage" data-photo-stage>${studioPhotoFrame(`<img alt="${esc(alt)}">`)}${arrows}</div>
    </dialog>`}
  </div>`;
}

function studioArrows() {
  return `<button type="button" class="photo-carousel-arrow previous" data-photo-step="-1" aria-label="${esc(t("gallery.previous"))}">‹</button>
    <button type="button" class="photo-carousel-arrow next" data-photo-step="1" aria-label="${esc(t("gallery.next"))}">›</button>`;
}

function productPackage(product, name) {
  if (!PRODUCT_PACKAGES.has(product.id)) return "";
  const parts = OPENABLE_PACKAGES.has(product.id) ? `
    <button type="button" data-orbit-act="cerrado" aria-pressed="false">${websiteHtml("package.closed")}</button>
    <button type="button" data-orbit-act="abierto" aria-pressed="false">${websiteHtml("package.open")}</button>
    <button type="button" data-orbit-act="completo" aria-pressed="true">${websiteHtml("package.full")}</button>
    <button type="button" data-orbit-act="unbox">${websiteHtml("package.unbox")}</button>` : "";
  return `<details class="product-package" data-product-package>
    <summary>${websiteHtml("package.title")}</summary>
    <div data-package-content></div>
    <template>
      <p class="package-status" role="status">${websiteHtml("package.loading")}</p>
      <div class="orbit" data-orbit data-id="${esc(product.id)}" tabindex="0" role="group"
        aria-label="${esc(t("package.model", { name }))}">
        <span class="orbit-shadow"></span>
        <span class="orbit-scene"></span>
        <span class="orbit-card"><img src="${esc(productCover(product))}" alt="${esc(name)}" decoding="async" draggable="false"></span>
        <span class="orbit-tools" role="group" aria-label="${websiteHtml("package.controls")}">
          <button type="button" data-orbit-act="down">${websiteHtml("package.bottom")}</button>
          <button type="button" data-orbit-act="spin">${websiteHtml("package.rotate")}</button>
          <button type="button" data-orbit-act="up">${websiteHtml("package.top")}</button>${parts}
        </span>
      </div>
    </template>
  </details>`;
}

function complementaryFor(product) {
  const byCategory = {
    molding: ["shampoo-proteccion", "shampoo-carbon"],
    kids: ["shampoo-proteccion"],
    limpieza: ["cera-brillo", "serum-barba"],
    tratamiento: ["shampoo-proteccion", "cera-fibra"],
    cuerpo: ["splash", "shaving-gel", "ducha-intima"],
    kits: ["cera-brillo", "serum-barba"],
    combos: ["serum-barba", "cera-fibra"],
    accesorios: ["shaving-gel", "cera-brillo"],
  };
  return (byCategory[product.category] || []).map(catalogProductById).filter((item) =>
    item && item.id !== product.id && item.stock > 0 && Number(item.price) > 0 && !VM.cart.some((row) => row.id === item.id)
  ).slice(0, 2);
}

function recommendedFor(product) {
  const rest = catalogVariantCards(catalogProducts().filter((item) =>
    item.id !== product.id && (!product.variantGroup || item.variantGroup !== product.variantGroup)
  ));
  const same = rest.filter((item) => item.category === product.category);
  const other = rest.filter((item) => item.category !== product.category);
  return same.concat(other).slice(0, 8);
}
