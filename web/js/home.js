const CAMPAIGN_COPY = {
  kicker: ["Cuidado capilar masculino", "Men’s hair care", "男士头发护理"],
  slogan: ["Somos la solución,|no el problema.", "We are the solution,|not the problem.", "我们是解决方案，|而非问题。"],
  intro: ["Moldeado y cuidado capilar Vinicius Molding.", "Styling and hair care by Vinicius Molding.", "Vinicius Molding 造型与头发护理。"],
  stages: ["Pasos de apertura", "Opening stages", "开启步骤"],
  scroll: ["Desliza para abrir la caja", "Scroll to open the box", "向下滑动打开包装盒"],
  discover: ["Descubre tu estilo", "Discover your style", "发现你的风格"],
  question: ["¿Qué quieres conseguir con tu peinado?", "What look are you going for?", "你想要什么样的造型？"],
  natural: ["Acabado natural", "Natural finish", "自然效果"],
  texture: ["Textura y definición", "Texture and definition", "纹理与线条"],
  control: ["Fijación y control", "Hold and control", "定型与控制"],
  structure: ["Peinado estructurado", "Structured styling", "立体造型"],
  care: ["Cuidado capilar", "Hair care", "头发护理"],
  product: ["Ver ficha", "View product", "查看产品"],
  add: ["Añadir al carrito", "Add to cart", "加入购物车"],
  all: ["Ver catálogo completo", "View full catalog", "查看完整目录"],
  use: ["Modo de uso", "Directions", "使用方法"],
  waxBenefit: ["Define y moldea con brillo medio.", "Shapes and defines with medium shine.", "塑造线条，呈现中等光泽。"],
  shampooBenefit: ["Acondiciona el cabello y aporta brillo y suavidad.", "Conditions hair for shine and softness.", "调理头发，提升光泽与柔顺度。"],
  useShampoo: ["Aplica sobre el cabello húmedo y frota suavemente hasta hacer espuma. Deja actuar 5 minutos y enjuaga con abundante agua.", "Apply to damp hair and massage gently to lather. Leave for 5 minutes, then rinse thoroughly.", "涂于湿发，轻揉至起泡。静置 5 分钟，再用清水充分冲洗。"],
  useDry: ["Frota una pequeña cantidad entre las manos y aplícala sobre el cabello seco.", "Rub a small amount between your hands and apply to dry hair.", "取少量在掌心揉开，涂于干发。"],
  useSemiDry: ["Frota una pequeña cantidad entre las palmas. Distribúyela en cabello seco o semiseco y moldea con los dedos.", "Rub a small amount between your palms. Spread through dry or semi-dry hair and style with your fingers.", "取少量在掌心揉开，均匀涂于干发或半干发，用手指造型。"],
  usePaste: ["Frota una pequeña cantidad entre las palmas. Distribúyela uniformemente y define el peinado con los dedos.", "Rub a small amount between your palms. Apply evenly and define the style with your fingers.", "取少量在掌心揉开，均匀涂抹，用手指定型。"],
};

const CAMPAIGN_GOALS = {
  natural: ["pomada", "useDry"],
  texture: ["cera-fibra", "useSemiDry"],
  control: ["cera-brillo", "useSemiDry"],
  structure: ["pasta", "usePaste"],
  care: ["shampoo-proteccion", "useShampoo"],
};
const CAMPAIGN_ACCENTS = {
  "cera-brillo": "#e52c3b", "cera-fibra": "#585e65", pasta: "#00c8c2", pomada: "#a4d800",
  "cera-kids": "#ffd300", "shampoo-proteccion": "#e52c3b",
};
const CAMPAIGN_WAXES = ["cera-brillo", "cera-fibra", "cera-kids"];
const CAMPAIGN_STORY = [
  { at: 0, preview: "caja", galleryLabel: "triangleBox", label: ["Caja", "Box", "包装盒"],
    title: ["Quiénes somos", "About us", "关于我们"],
    text: ["Vinicius Molding es una marca de cuidado capilar y personal con atención desde Cali.", "Vinicius Molding is a hair and personal care brand serving customers from Cali.", "Vinicius Molding 是一个来自卡利的头发与个人护理品牌。"] },
  { at: 0.36, preview: "envase-cerrado", galleryLabel: "closed", label: ["Envase", "Jar", "罐装"],
    title: ["Qué encuentras", "What we make", "我们的产品"],
    text: ["Ceras, pastas y pomadas para dar forma y definir el peinado. También tenemos línea Kids, productos para el cuerpo y accesorios de barbería.", "Waxes, pastes and pomades to shape and define hair, plus Kids, body care and barber accessories.", "提供塑形发蜡、发泥与发膏，以及儿童系列、身体护理和理发配件。"] },
  { at: 0.67, preview: "conjunto", galleryLabel: "openWithBox", label: ["Abierto", "Open", "打开"],
    title: ["Limpieza y tratamiento", "Cleansing and treatment", "清洁与护理"],
    text: ["Champús para la limpieza y el cuidado capilar. Sérum para barba y bigote, y tónicos con indicaciones según cada fórmula.", "Shampoos for cleansing and hair care, serum for beards and moustaches, and tonics with directions for each formula.", "洗发水用于清洁和护理头发，精华用于胡须护理，护理液的用法因配方而异。"], href: "#/catalogo/tratamiento" },
  { at: 1, preview: "detalle-real", galleryLabel: "contents", label: ["Textura", "Texture", "质地"],
    title: ["La tienda Vinicius", "The Vinicius shop", "Vinicius 商店"],
    text: ["En la tienda puedes comparar acabados, consultar cada ficha y comprar desde el carrito.", "Browse finishes, check product details and shop from your cart.", "你可以在商店比较不同效果、查看详情并通过购物车购买。"] },
];
const CAMPAIGN_IMAGE_SIZES = "(max-width: 820px) calc(100vw - 28px), (max-width: 1440px) 54vw, 800px";

function campaignStoryPhoto(id, scene) {
  const photo = studioPhotographSlide(id, scene.preview, scene.galleryLabel);
  return { ...photo, srcset: `${photo.small} 480w, ${photo.src} 1100w` };
}
let campaignGoal = "natural";
let campaignWax;
let lastCampaignWax;
let campaignController;
let campaignIntroduced = false;

function selectCampaignWax() {
  const visible = CAMPAIGN_WAXES.filter(id => !VM.hiddenProducts?.includes(id));
  if (campaignWax && (visible.includes(campaignWax) || !visible.length)) return campaignWax;
  try { lastCampaignWax = localStorage.getItem("vm_last_wax") || lastCampaignWax; } catch (_) { /* storage can be disabled */ }
  const alternatives = visible.filter(id => id !== lastCampaignWax);
  const options = alternatives.length ? alternatives : visible.length ? visible : CAMPAIGN_WAXES;
  campaignWax = options[Math.floor(Math.random() * options.length)];
  lastCampaignWax = campaignWax;
  try { localStorage.setItem("vm_last_wax", campaignWax); } catch (_) { /* keep the choice in memory */ }
  return campaignWax;
}

if (new URLSearchParams(location.search).get("pedido") !== "1" &&
    (!location.hash || /^#\/?inicio(?:[/?]|$)/.test(location.hash))) {
  const poster = document.createElement("link");
  poster.rel = "preload";
  poster.as = "image";
  const cover = campaignStoryPhoto(selectCampaignWax(), CAMPAIGN_STORY[0]);
  poster.href = cover.small;
  poster.imageSrcset = cover.srcset;
  poster.imageSizes = CAMPAIGN_IMAGE_SIZES;
  poster.fetchPriority = "high";
  document.head.appendChild(poster);
}

function campaignText(key) {
  return websiteCopy("inicio." + key, campaignLocalized(CAMPAIGN_COPY[key]));
}

function campaignChapterText(index, field) {
  return websiteCopy(`inicio.escena.${index}.${field}`, campaignLocalized(CAMPAIGN_STORY[index][field]));
}

function campaignLocalized(values) {
  return values[({ es: 0, en: 1, zh: 2 })[getLang()] ?? 0];
}

function campaignName(item) {
  return productField(item, "name") || item.name;
}

function campaignFigure(item) {
  return `<figure class="campaign-figure campaign-figure-style">
    ${catalogPhoto(item, campaignName(item), true, { autoplay: false, cutoutsOnly: true })}
  </figure>`;
}

function campaignDetails(item, usage) {
  const name = campaignName(item);
  const finish = [productField(item, "finish"), item.size].filter(Boolean).join("  /  ");
  const displayPrice = Number(item.price) > 0 && !item.consultationOnly;
  const buy = displayPrice && productById(item.id);
  const benefit = { "cera-brillo": "waxBenefit", "shampoo-proteccion": "shampooBenefit" }[item.id];
  const summary = benefit && !item.customContent ? campaignText(benefit) : (productField(item, "summary") || item.summary);
  return `<div class="campaign-detail">
    ${finish ? `<p class="campaign-eyebrow">${esc(finish)}</p>` : ""}
    <h3>${esc(name)}</h3>
    ${summary ? `<p class="campaign-description">${esc(summary)}</p>` : ""}
    <p class="campaign-usage"><strong>${esc(campaignText("use"))}</strong><span>${esc(campaignText(usage))}</span></p>
    ${displayPrice ? `<p class="campaign-price">${esc(money(item.price))} <small>${esc(getCurrency())}</small></p>` : ""}
    <div class="campaign-actions">
      ${buy ? `<button type="button" class="campaign-primary" data-act="add" data-id="${esc(item.id)}" data-qty="1" ${item.stock > 0 ? "" : "disabled"}>${esc(item.stock > 0 ? campaignText("add") : t("stock.out"))}</button>` :
        `<a class="campaign-primary" href="${waHref(t("wa.price", { name }))}" target="_blank" rel="noopener">${websiteHtml("product.askPrice")}</a>`}
      <a class="campaign-link" href="#/producto/${esc(item.id)}">${esc(campaignText("product"))} <span aria-hidden="true">→</span></a>
    </div>
  </div>`;
}

function campaignRecommendation() {
  const [id, usage] = CAMPAIGN_GOALS[campaignGoal];
  const item = catalogProductById(id);
  if (!item) return `<a class="campaign-link" href="#/catalogo">${esc(campaignText("all"))}</a>`;
  return `<div class="campaign-style-result" style="--scene-accent:${CAMPAIGN_ACCENTS[item.id] || "#585e65"}">
    ${campaignFigure(item)}${campaignDetails(item, usage)}
  </div>`;
}

function viewCampaign() {
  const waxId = selectCampaignWax();
  const hero = catalogProductById(waxId);
  const heroName = hero ? campaignName(hero) : campaignText("intro");
  const slogan = campaignText("slogan").split(/[|\n]+/).filter(Boolean);
  const layout = websiteLayout("home");
  const heroSection = `
    <section class="campaign-hero campaign-story" data-campaign-hero ${websiteSectionVisible("home", "presentacion") ? "" : "hidden"}>
      <div class="campaign-story-pin">
      <div class="campaign-inner">
        <div class="campaign-story-grid">
          <div class="campaign-hero-copy">
            <p class="campaign-eyebrow">${esc(campaignText("kicker"))}</p>
            <h1>${slogan.map(line => `<span>${esc(line)}</span>`).join("")}</h1>
            <p class="campaign-intro">${esc(heroName)}</p>
            <p class="campaign-story-mobile-hint" aria-hidden="true">↓ ${esc(campaignText("scroll"))}</p>
            <a class="campaign-link" href="#/catalogo">${websiteHtml("nav.askCatalog")} <span aria-hidden="true">→</span></a>
          </div>
          <figure class="campaign-figure campaign-story-figure" data-product="${waxId}">
            <a class="campaign-visual" href="${hero ? "#/producto/" + waxId : "#/catalogo"}">
              ${CAMPAIGN_STORY.map((scene, index) => {
                const photo = campaignStoryPhoto(waxId, scene);
                const sources = index
                  ? `data-story-src="${photo.small}" data-story-srcset="${photo.srcset}" aria-hidden="true" fetchpriority="low"`
                  : `src="${photo.small}" srcset="${photo.srcset}" data-story-current fetchpriority="high"`;
                return `<img class="campaign-poster" data-story-photo ${sources} sizes="${CAMPAIGN_IMAGE_SIZES}"
                  alt="${esc(heroName + " · " + photo.label)}" width="1100" height="1100" decoding="async">`;
              }).join("")}
            </a>
          </figure>
          <div class="campaign-story-editorial">
            ${CAMPAIGN_STORY.map((scene, index) => `<article class="campaign-chapter" data-campaign-chapter="${index}" ${index ? "hidden" : ""}>
              <p class="campaign-eyebrow">${esc(campaignChapterText(index, "label"))}</p>
              <h2>${esc(campaignChapterText(index, "title"))}</h2>
              <p>${index === CAMPAIGN_STORY.length - 1 && hero ? `${esc(productField(hero, "summary") || hero.summary || "")} ` : ""}${esc(campaignChapterText(index, "text"))}</p>
              ${scene.href ? `<a class="campaign-link" href="${scene.href}">${websiteHtml("footer.treatment")} <span aria-hidden="true">→</span></a>` :
                index === CAMPAIGN_STORY.length - 1 && hero ? `<a class="campaign-link" href="#/producto/${waxId}">${esc(campaignText("product"))} <span aria-hidden="true">→</span></a>` : ""}
            </article>`).join("")}
          </div>
        </div>
        <div class="campaign-story-navigation">
          <button type="button" class="campaign-scroll" data-story-next><span aria-hidden="true">↓</span> <span data-story-next-label>${esc(campaignText("scroll"))}</span></button>
          <div class="campaign-story-steps" role="group" aria-label="${esc(campaignText("stages"))}">
            ${CAMPAIGN_STORY.map((_, index) => `<button type="button" data-story-step="${index}" aria-pressed="${index === 0}">${esc(campaignChapterText(index, "label"))}</button>`).join("")}
          </div>
        </div>
      </div>
      </div>
    </section>`;
  const styleSection = `
    <section class="campaign-style" id="campaign-style" tabindex="-1" aria-labelledby="campaign-style-title" ${websiteSectionVisible("home", "estilo") ? "" : "hidden"}>
      <div class="campaign-inner campaign-style-grid">
        <div class="campaign-quiz">
          <h2 id="campaign-style-title">${esc(campaignText("discover"))}</h2>
          <div class="campaign-quiz-prompt">
            <p>${esc(campaignText("question"))}</p>
            <button type="button" class="campaign-playback" data-campaign-playback></button>
          </div>
          <div class="campaign-goals" role="group" aria-label="${esc(campaignText("question"))}">
            ${Object.keys(CAMPAIGN_GOALS).map((goal) => `<button type="button" data-campaign-goal="${goal}" aria-pressed="${goal === campaignGoal}">${esc(campaignText(goal))}<span aria-hidden="true">→</span></button>`).join("")}
          </div>
        </div>
        <div data-campaign-recommendation>${campaignRecommendation()}</div>
      </div>
    </section>`;
  return `<div class="campaign" data-campaign>
    ${layout.map(({ id }) => id === "presentacion" ? heroSection : styleSection).join("")}
    <p class="sr-only" role="status" data-campaign-announcement></p>
  </div>`;
}

function mountCampaign() {
  const root = document.querySelector("[data-campaign]");
  if (!root) return;
  const controller = new AbortController();
  const { signal } = controller;
  const header = document.querySelector(".campaign-header");
  if (!campaignIntroduced) {
    header.setAttribute("data-campaign-reveal", "");
    campaignIntroduced = true;
  }
  const hero = root.querySelector("[data-campaign-hero]");
  const figure = hero.querySelector(".campaign-story-figure");
  const openingHost = figure.querySelector(".campaign-visual");
  const pin = hero.querySelector(".campaign-story-pin");
  const photos = [...figure.querySelectorAll("[data-story-photo]")];
  const chapters = [...hero.querySelectorAll("[data-campaign-chapter]")];
  const storySteps = [...hero.querySelectorAll("[data-story-step]")];
  const storyNext = hero.querySelector("[data-story-next-label]");
  const mobileHint = hero.querySelector(".campaign-story-mobile-hint");
  const style = root.querySelector("#campaign-style");
  const recommendation = style.querySelector("[data-campaign-recommendation]");
  const goals = [...style.querySelectorAll("[data-campaign-goal]")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let scheduled = 0;
  let storyChapter = 0;
  let opening;
  let openingRequested = false;
  let openingVisible = false;
  let lookX = 0;
  let lookY = 0;

  function loadStoryPhoto(index) {
    const photo = photos[index];
    if (!photo?.dataset.storySrc) return;
    photo.srcset = photo.dataset.storySrcset;
    photo.src = photo.dataset.storySrc;
    delete photo.dataset.storySrc;
    delete photo.dataset.storySrcset;
  }

  photos[0].decode().then(() => {
    if (!signal.aborted && !navigator.connection?.saveData) loadStoryPhoto(1);
  }).catch(() => {});

  function releaseOpening() {
    const previous = opening;
    opening = undefined;
    figure.removeAttribute("data-campaign-live");
    previous?.dispose();
  }

  async function loadOpening() {
    if (openingRequested || motion.matches || navigator.connection?.saveData || signal.aborted) return;
    openingRequested = true;
    try {
      await loadStoreVolume();
      if (signal.aborted || motion.matches) return;
      await loadVolumeEngine();
      const waxId = figure.dataset.product;
      const model = await buildVolume(photos[0].getAttribute("src"), waxId);
      if (signal.aborted || motion.matches || !model?.frameParts) return;
      opening = createCampaignVolume(openingHost, model, CAMPAIGN_ACCENTS[waxId], storyPosition().progress);
      const mounted = opening;
      opening.canvas.addEventListener("webglcontextlost", () => {
        if (opening === mounted) releaseOpening();
      }, { once: true, signal });
      figure.setAttribute("data-campaign-live", "");
      schedule();
    } catch (_) {
      releaseOpening();
    } finally {
      if (!opening && motion.matches) openingRequested = false;
    }
  }

  const openingObserver = new IntersectionObserver(([entry]) => {
    openingVisible = entry.isIntersecting;
    if (openingVisible) loadOpening();
    schedule();
  });
  openingObserver.observe(figure);

  function storyPosition() {
    const range = hero.getBoundingClientRect();
    const top = header.getBoundingClientRect().height;
    const travel = Math.max(1, range.height - pin.offsetHeight);
    return { start: window.scrollY + range.top - top, progress: Math.min(1, Math.max(0, (top - range.top) / travel)), travel };
  }

  function seekStory(index) {
    const { start, travel } = storyPosition();
    window.scrollTo({ top: start + travel * CAMPAIGN_STORY[index].at, behavior: motion.matches ? "instant" : "smooth" });
  }

  function setStoryChapter(index) {
    if (index === storyChapter) return;
    storyChapter = index;
    chapters.forEach((chapter, i) => { chapter.hidden = i !== index; });
    storySteps.forEach((step, i) => step.setAttribute("aria-pressed", String(i === index)));
    storyNext.textContent = index === 0 ? campaignText("scroll") :
      (index === CAMPAIGN_STORY.length - 1 ? (style.hidden ? t("nav.askCatalog") : campaignText("discover")) : campaignChapterText(index + 1, "label"));
    mobileHint.textContent = "↓ " + storyNext.textContent;
    loadStoryPhoto(index);
    photos[index].decode().then(() => {
      if (signal.aborted || storyChapter !== index) return;
      photos.forEach((photo, current) => {
        photo.toggleAttribute("data-story-current", current === index);
        photo.setAttribute("aria-hidden", String(current !== index));
      });
      if (!navigator.connection?.saveData) loadStoryPhoto(index + 1);
    }).catch(() => {});
  }

  function update() {
    scheduled = 0;
    const { progress } = storyPosition();
    setStoryChapter(progress >= 0.91 ? 3 : progress >= 0.58 ? 2 : progress >= 0.27 ? 1 : 0);
    hero.style.setProperty("--story-progress", String(progress));
    hero.style.setProperty("--light-x", `${50 + lookX * 4 - progress * 5}%`);
    if (openingVisible) opening?.compose(progress, lookX, lookY);
  }

  function schedule() {
    if (!scheduled && !signal.aborted) scheduled = requestAnimationFrame(update);
  }

  function refreshRecommendation(announce = true) {
    const markup = campaignRecommendation();
    if (recommendation.innerHTML !== markup) recommendation.innerHTML = markup;
    if (announce) root.querySelector("[data-campaign-announcement]").textContent = recommendation.querySelector(".campaign-detail h3")?.textContent || "";
  }

  function selectGoal(goal, announce) {
    if (goal === campaignGoal) return;
    campaignGoal = goal;
    for (const option of goals) {
      option.setAttribute("aria-pressed", String(option.dataset.campaignGoal === goal));
    }
    refreshRecommendation(announce);
  }

  function advanceRecommendation() {
    const options = Object.keys(CAMPAIGN_GOALS).filter((goal) => catalogProductById(CAMPAIGN_GOALS[goal][0]));
    const next = options[options.indexOf(campaignGoal) + 1] ?? options[0];
    if (next) selectGoal(next, false);
  }

  const playback = startStudioPlayback(recommendation, style.querySelector("[data-campaign-playback]"),
    advanceRecommendation, () => !!style.querySelector(":focus-visible:not([data-campaign-playback])"));

  function click(event) {
    const button = event.target.closest("button");
    if (!button) return;
    if (style.contains(button)) playback.reset();
    const { campaignJump, campaignGoal: goal } = button.dataset;
    if (button.hasAttribute("data-story-step")) {
      seekStory(Number(button.dataset.storyStep));
      return;
    }
    const storyAdvance = button.hasAttribute("data-story-next");
    if (storyAdvance && storyChapter < CAMPAIGN_STORY.length - 1) {
      seekStory(storyChapter + 1);
      return;
    }
    if (campaignJump || storyAdvance) {
      if (style.hidden) {
        location.hash = "#/catalogo";
        return;
      }
      if (VM.menu) {
        VM.menu = false;
        showCampaignMenu(false);
      }
      style.focus({ preventScroll: true });
      style.scrollIntoView({ behavior: motion.matches ? "instant" : "smooth", block: "start" });
      return;
    }
    if (goal) selectGoal(goal, true);
  }

  root.addEventListener("click", click, { signal });
  header.addEventListener("click", click, { signal });
  style.addEventListener("pointerdown", playback.reset, { passive: true, signal });
  hero.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || motion.matches) return;
    const frame = pin.getBoundingClientRect();
    lookX = 2 * (event.clientX - frame.left) / frame.width - 1;
    lookY = 2 * (event.clientY - frame.top) / frame.height - 1;
    schedule();
  }, { signal });
  hero.addEventListener("pointerleave", () => { lookX = lookY = 0; schedule(); }, { signal });
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  document.addEventListener("visibilitychange", schedule, { signal });
  motion.addEventListener("change", () => {
    if (motion.matches) {
      if (opening) openingRequested = false;
      releaseOpening();
    } else if (openingVisible) loadOpening();
    schedule();
  }, { signal });
  schedule();
  campaignController = {
    refresh() {
      refreshRecommendation(false);
    },
    dispose() {
      controller.abort();
      playback.dispose();
      openingObserver.disconnect();
      releaseOpening();
      if (scheduled) cancelAnimationFrame(scheduled);
    },
  };
}

function unmountCampaign(leaving = false) {
  campaignController?.dispose();
  campaignController = undefined;
  if (leaving) campaignWax = undefined;
}

function refreshCampaign() {
  campaignController?.refresh();
}

function showCampaignMenu(open) {
  const header = document.querySelector(".campaign-header");
  if (!header) return false;
  header.querySelector(".nav").classList.toggle("open", open);
  const toggle = header.querySelector(".menu-toggle");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.innerHTML = open ? iconClose() : iconMenu();
  return true;
}
