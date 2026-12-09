(() => {
  const KEY = "vm_lang";
  const CUR_KEY = "vm_currency";
  const dict = {
    es: {
      "lang.es": "ES",
      "lang.en": "EN",
      "lang.zh": "中文",
      "lang.switch": "Idioma",
      "voices.kicker": "Testimonios",
      "voices.orders": "Órdenes entregadas a clientes en todo el país.",
      "voices.rating": "Calificación promedio de nuestros clientes.",
      "voices.original": "Productos originales de cuidado capilar profesional.",
      "voices.stars": "5 estrellas",
      "voices.verified": "Compra verificada",
      "cur.switch": "Moneda",
      "cur.cop": "COP",
      "cur.usd": "USD",
      "cur.noteCop": "Precios en pesos colombianos. El envío se coordina desde Cali.",
      "cur.noteUsd": "USD con TRM del Banco de la República. El pago se confirma en COP.",
      "cur.trm": "TRM BanRep: {rate}",
      "nav.home": "Inicio",
      "nav.catalog": "Catálogo",
      "nav.voices": "Testimonios",
      "gallery.front": "Frente",
      "gallery.side": "Lateral",
      "gallery.closed": "Envase cerrado",
      "gallery.angle": "Perspectiva",
      "gallery.rear": "Reverso",
      "gallery.pack": "Empaque",
      "gallery.bundle": "Combo completo",
      "gallery.bundleAlternate": "Otra vista del combo",
      "gallery.inBox": "Presentación en caja",
      "gallery.boxWithBottle": "Caja y frasco",
      "gallery.boxRear": "Reverso de la caja",
      "gallery.triangleBox": "Caja triangular",
      "gallery.openWithBox": "Envase abierto con caja",
      "gallery.contents": "Contenido",
      "gallery.detail": "Detalle",
      "gallery.original": "Otra toma",
      "gallery.previous": "Foto anterior",
      "gallery.next": "Foto siguiente",
      "gallery.pause": "Pausar carrusel",
      "gallery.play": "Reanudar carrusel",
      "gallery.zoom": "Ampliar foto",
      "nav.panel": "Panel",
      "nav.login": "Iniciar sesión",
      "nav.install": "Descargar aplicación",
      "install.apple": "En Safari, toca Compartir y luego Agregar a pantalla de inicio. Activa Abrir como app web si aparece, y toca Agregar.",
      "install.android": "En Chrome, abre el menú ⋮ y toca Instalar aplicación o Agregar a pantalla principal.",
      "install.desktop": "Abre esta página en el navegador de tu celular y toca Descargar aplicación.",
      "nav.loginShort": "Entrar",
      "nav.cart": "Carrito",
      "nav.menu": "Menú",
      "nav.talk": "Hablar",
      "nav.askCatalog": "Ver catálogo",
      "nav.askCatalogShort": "Catálogo",
      "nav.advisor": "Hablar con el asesor",
      "footer.house": "Casa",
      "footer.advisor": "Asesor",
      "footer.social": "Redes sociales",
      "footer.blurb": "Cuidado capilar masculino. {city}.",
      "footer.lineMolding": "Línea Molding",
      "footer.cleaning": "Limpieza",
      "footer.treatment": "Tratamiento",
      "footer.kids": "Kids",
      "footer.body": "Cuerpo",
      "footer.kits": "Kits",
      "home.tag": "Nueva escena 3D",
      "home.title": "Lookbook interactivo<br>que puedes explorar",
      "home.text": "Desliza la rueda. La tapa se abre y las páginas giran sobre la mesa.",
      "home.hint": "Desliza para abrir",
      "home.cta": "Ver catálogo",
      "catalog.title": "Catálogo",
      "catalog.empty": "No encontramos productos con esa búsqueda.",
      "catalog.all": "Todos",
      "catalog.add": "Agregar",
      "catalog.view": "Ver",
      "catalog.prev": "Anterior",
      "catalog.next": "Siguiente",
      "catalog.search": "Buscar producto…",
      "catalog.sort": "Ordenar",
      "catalog.sort.name": "Nombre",
      "catalog.sort.priceAsc": "Precio ↑",
      "catalog.sort.priceDesc": "Precio ↓",
      "catalog.count": "{n} productos",
      "product.missing": "Esa pieza no está.",
      "product.back": "Volver al catálogo",
      "product.line": "Línea",
      "product.size": "Presentación",
      "product.finish": "Acabado",
      "product.sku": "Referencia",
      "product.add": "Agregar al carrito",
      "product.ask": "Consultar",
      "product.hold": "Fijación {n} de 5",
      "product.more": "Otras de la línea",
      "product.recommend": "Te recomendamos",
      "product.view": "Ver producto",
      "stock.out": "Agotado",
      "stock.low": "Quedan {n}",
      "stock.ok": "Disponible",
      "cart.empty": "El carrito está vacío.",
      "cart.back": "Volver al catálogo",
      "cart.title": "Tu selección",
      "cart.remove": "Quitar",
      "cart.total": "Total",
      "cart.note": "Precios en la moneda elegida. El pago se confirma en COP desde Cali.",
      "cart.send": "Pedir por WhatsApp",
      "checkout.title": "Confirma tu pedido",
      "checkout.fine": "Abre WhatsApp con tu pedido listo para enviar. Allí confirmas la dirección y el envío con el asesor.",
      "checkout.name": "Nombre",
      "checkout.city": "Ciudad",
      "checkout.submit": "Abrir WhatsApp",
      "order.confirming": "Confirmando el pago…",
      "order.missing": "No encontramos el pedido.",
      "login.title": "Ingresar",
      "login.user": "Usuario",
      "login.pass": "Clave",
      "login.submit": "Entrar",
      "login.hint": "Acceso interno del equipo comercial.",
      "login.show": "Mostrar",
      "login.hide": "Ocultar",
      "shop.tagline": "Somos la solución, no el problema.",
      "shop.doneTitle": "¡Listo!",
      "shop.doneText": "Ya te enviamos a WhatsApp el PDF elegante de tu cotización{ref}. Gracias por elegirnos.",
      "shop.title": "Catálogo Vinicius",
      "shop.lede": "Mira con calma, añade lo que quieras y al final te enviamos la cotización a tu WhatsApp.",
      "shop.add": "Añadir",
      "shop.back": "← Catálogo",
      "shop.open": "Ver detalle",
      "shop.inCart": "{n} en carrito",
      "shop.send": "Enviar cotización al WhatsApp",
      "shop.missing": "Falta el enlace del catálogo.",
      "shop.missingHint": "Pide “catálogo” por WhatsApp para recibir uno nuevo.",
      "shop.loading": "Cargando catálogo",
      "shop.error": "No pudimos abrir el catálogo.",
      "shop.errorHint": "Pide “catálogo” otra vez por WhatsApp.",
      "shop.sending": "Enviando…",
      "mag.cover": "Cubierta",
      "mag.about": "Quiénes somos",
      "mag.collection": "Colección · Contenido",
      "mag.contact": "Contacto",
      "mag.prev": "Página anterior",
      "mag.next": "Página siguiente",
      "mag.detail": "Detalle del producto",
      "mag.wa": "Pedir por WhatsApp",
      "mag.close": "Cerrar",
      "mag.prevProduct": "Producto anterior",
      "mag.nextProduct": "Producto siguiente",
      "mag.waFab": "Hablar con un asesor",
      "mag.whoTitle": "Quiénes somos",
      "mag.whoP1": "Somos una marca de cuidado capilar masculino creada para hombres que no improvisan, que cuidan cada detalle y saben que el éxito también se construye desde el cuero cabelludo.",
      "mag.whoP2": "No vendemos promesas, entregamos resultados.",
      "mag.solution": "Somos la solución, no el problema",
      "mag.solutionP": "Productos capilares que funcionan, sin rodeos ni falsas promesas.",
      "mag.collectionTitle": "Colección",
      "mag.collectionP": "{n} productos de cuidado personal y accesorios de barbería.",
      "mag.contents": "Contenido",
      "mag.fullLine": "La línea completa",
      "mag.fullLineP": "{n} piezas en la revista: molding, limpieza, tratamiento, cuerpo y accesorios.",
      "mag.orderYours": "Pide el tuyo",
      "mag.orderP": "Fabricado por Cosmypro Lab, Cali-Valle. Comercializado por Vinicius Molding.",
      "mag.price": "Precio",
      "mag.size": "Contenido",
      "mag.finishLabel": "Acabado",
      "mag.contains": "Contiene",
      "mag.base": "Base",
      "mag.use": "Uso",
      "mag.formula": "Fórmula",
      "mag.add": "Añadir al carrito",
      "mag.less": "Menos",
      "mag.more": "Más",
      "mag.waAsk": "Hola, quiero información de {name} (N.º {ref})",
      "mag.ref": "N.º {ref} · Vinicius Molding",
      "wa.default": "Hola, quiero hablar con un asesor de Vinicius Molding.",
      "wa.catalog": "Hola, quiero el catálogo de Vinicius Molding",
      "wa.product": "Hola, quiero información de {name}.",
      "cat.molding": "Línea Molding",
      "cat.molding.blurb": "Ceras, pasta, pomada y gel para armar el peinado y sostenerlo.",
      "cat.kids": "Kids",
      "cat.kids.blurb": "La cera de fibra, en una edición para los más jóvenes.",
      "cat.limpieza": "Limpieza",
      "cat.limpieza.blurb": "Shampoos sin sal y ducha íntima.",
      "cat.tratamiento": "Tratamiento",
      "cat.tratamiento.blurb": "Tónico para el cuero cabelludo y serum de barba.",
      "cat.cuerpo": "Cuerpo",
      "cat.cuerpo.blurb": "Splash y gel de afeitado para la rutina de cada día.",
      "cat.accesorios": "Accesorios",
      "cat.accesorios.blurb": "Herramientas y tapetes para la barbería.",
      "cat.kits": "Kits",
      "cat.kits.blurb": "Rutinas completas de crecimiento, restauración y cuidado capilar.",
      "piece.0": "Cero",
      "piece.1": "Una pieza",
      "piece.n": "{n} piezas",
      "title.home": "Vinicius Molding · Cuidado capilar masculino",
      "title.catalog": "Catálogo",
      "title.cart": "Carrito",
      "title.pay": "Confirma tu pedido",
      "title.order": "Pedido",
      "title.login": "Ingresar",
      "title.panel": "Panel",
      "title.product": "Producto",
      "status.nuevo": "Nuevo",
      "status.contactado": "Contactado",
      "status.cerrado": "Cerrado",
      "status.pendiente_pago": "Pendiente de pago",
      "status.aprobado": "Aprobado",
      "status.rechazado": "Rechazado",
      "status.anulado": "Anulado",
      "status.error": "Error",
      "catalog.heading": "Productos para cabello y barba de hombre",
      "catalog.rating": "de calificación",
      "catalog.orders": "pedidos entregados",
      "catalog.categories": "Categorías del catálogo",
      "catalog.need": "¿Qué necesitas?",
      "catalog.need.styling": "Que dure el peinado",
      "catalog.need.hair": "Cuidado frente a la caída",
      "catalog.need.beard": "Cuidar la barba",
      "catalog.need.gray": "Cubrir canas",
      "catalog.need.dandruff": "Controlar la caspa",
      "catalog.sort.recommended": "Recomendados",
      "catalog.addNamed": "Agregar {name} al carrito",
      "catalog.includes": "Qué incluye",
      "catalog.component.box": "{name} en caja",
      "catalog.component.jar": "{name} en envase",
      "catalog.component.skinRoller": "Skin Roller (rodillo de microagujas)",
      "catalog.benefit.minoxidilPaste": "Da forma al peinado y contiene minoxidil.",
      "catalog.benefit.wash": "Limpieza íntima sin fragancia ni colorantes.",
      "catalog.benefit.scalp": "Para el cuidado del cuero cabelludo.",
      "catalog.benefit.hairBeard": "Para el cuidado del cabello, la barba y las cejas.",
      "catalog.benefit.refresh": "Refresca la piel con eucalipto y mentol.",
      "catalog.benefit.shave": "Facilita el deslizamiento de la cuchilla.",
      "cat.combos": "Combos",
      "cat.combos.blurb": "Productos que puedes comprar juntos.",
      "product.barberMat": "Tapete de barbería",
      "product.colors": "{n} colores",
      "product.designs": "{n} diseños",
      "product.askPrice": "Pedir precio por WhatsApp",
      "wa.price": "Hola, ¿me pueden confirmar el precio de {name}?",
      "product.askWhatsapp": "Preguntar por WhatsApp",
      "product.holdLabel": "Fijación",
      "product.holdValue": "{n} de 5",
      "package.title": "Ver el empaque en 3D",
      "package.model": "Empaque de {name} en 3D",
      "package.controls": "Vistas del empaque",
      "package.loading": "Cargando el empaque en 3D…",
      "package.unavailable": "El visor 3D no está disponible en este momento.",
      "package.bottom": "Desde abajo",
      "package.rotate": "Girar 360°",
      "package.top": "Desde arriba",
      "package.closed": "Envase cerrado",
      "package.open": "Envase abierto",
      "package.full": "Empaque completo",
      "package.unbox": "Ver apertura",
      "cart.added": "{name} en el carrito",
      "cart.view": "Ver pedido",
      "cart.complements": "Completa tu rutina",
      "checkout.required": "Escribe tu nombre y ciudad.",
    },
    en: {
      "lang.es": "ES",
      "lang.en": "EN",
      "lang.zh": "中文",
      "lang.switch": "Language",
      "voices.kicker": "Testimonials",
      "voices.orders": "Orders delivered to clients nationwide.",
      "voices.rating": "Average rating from our clients.",
      "voices.original": "Original professional hair-care products.",
      "voices.stars": "5 stars",
      "voices.verified": "Verified purchase",
      "cur.switch": "Currency",
      "cur.cop": "COP",
      "cur.usd": "USD",
      "cur.noteCop": "Prices in Colombian pesos. Shipping is arranged from Cali.",
      "cur.noteUsd": "USD using Banco de la República TRM. Payment is confirmed in COP.",
      "cur.trm": "BanRep TRM: {rate}",
      "nav.home": "Home",
      "nav.catalog": "Catalog",
      "nav.voices": "Testimonials",
      "gallery.front": "Front",
      "gallery.side": "Side",
      "gallery.closed": "Closed container",
      "gallery.angle": "Alternate angle",
      "gallery.rear": "Back",
      "gallery.pack": "Packaging",
      "gallery.bundle": "Complete bundle",
      "gallery.bundleAlternate": "Another view of the bundle",
      "gallery.inBox": "Boxed product",
      "gallery.boxWithBottle": "Box and bottle",
      "gallery.boxRear": "Back of the box",
      "gallery.triangleBox": "Triangular box",
      "gallery.openWithBox": "Open jar with box",
      "gallery.contents": "Contents",
      "gallery.detail": "Detail",
      "gallery.original": "Alternate view",
      "gallery.previous": "Previous photo",
      "gallery.next": "Next photo",
      "gallery.pause": "Pause slideshow",
      "gallery.play": "Resume slideshow",
      "gallery.zoom": "Enlarge photo",
      "nav.panel": "Dashboard",
      "nav.login": "Sign in",
      "nav.install": "Download app",
      "install.apple": "In Safari, tap Share and Add to Home Screen. Turn on Open as Web App if it appears, then tap Add.",
      "install.android": "In Chrome, open the ⋮ menu and tap Install app or Add to Home screen.",
      "install.desktop": "Open this page in your phone's browser and tap Download app.",
      "nav.loginShort": "Sign in",
      "nav.cart": "Cart",
      "nav.menu": "Menu",
      "nav.talk": "Chat",
      "nav.askCatalog": "View catalog",
      "nav.askCatalogShort": "Catalog",
      "nav.advisor": "Talk to an advisor",
      "footer.house": "House",
      "footer.advisor": "Advisor",
      "footer.social": "Social media",
      "footer.blurb": "Men’s hair care. {city}.",
      "footer.lineMolding": "Molding line",
      "footer.cleaning": "Cleansing",
      "footer.treatment": "Treatment",
      "footer.kids": "Kids",
      "footer.body": "Body",
      "footer.kits": "Kits",
      "home.tag": "New 3D scene",
      "home.title": "An interactive lookbook<br>you can explore",
      "home.text": "Scroll the wheel. The cover opens and the pages turn on the desk.",
      "home.hint": "Scroll to open",
      "home.cta": "View catalog",
      "catalog.title": "Catalog",
      "catalog.empty": "No products match your search.",
      "catalog.all": "All",
      "catalog.add": "Add",
      "catalog.view": "View",
      "catalog.prev": "Previous",
      "catalog.next": "Next",
      "catalog.search": "Search product…",
      "catalog.sort": "Sort",
      "catalog.sort.name": "Name",
      "catalog.sort.priceAsc": "Price ↑",
      "catalog.sort.priceDesc": "Price ↓",
      "catalog.count": "{n} products",
      "product.missing": "That piece isn’t here.",
      "product.back": "Back to catalog",
      "product.line": "Line",
      "product.size": "Size",
      "product.finish": "Finish",
      "product.sku": "SKU",
      "product.add": "Add to cart",
      "product.ask": "Ask",
      "product.hold": "Hold {n} of 5",
      "product.more": "More from this line",
      "product.recommend": "You may also like",
      "product.view": "View product",
      "stock.out": "Sold out",
      "stock.low": "{n} left",
      "stock.ok": "In stock",
      "cart.empty": "Your cart is empty.",
      "cart.back": "Back to catalog",
      "cart.title": "Your picks",
      "cart.remove": "Remove",
      "cart.total": "Total",
      "cart.note": "Prices in your selected currency. Payment is confirmed in COP from Cali.",
      "cart.send": "Order on WhatsApp",
      "checkout.title": "Confirm your order",
      "checkout.fine": "Open WhatsApp with your order ready to send. Confirm your address and delivery with the advisor in chat.",
      "checkout.name": "Name",
      "checkout.city": "City",
      "checkout.submit": "Open WhatsApp",
      "order.confirming": "Confirming payment…",
      "order.missing": "We couldn’t find that order.",
      "login.title": "Sign in",
      "login.user": "Username",
      "login.pass": "Password",
      "login.submit": "Enter",
      "login.hint": "Internal access for the sales team.",
      "login.show": "Show",
      "login.hide": "Hide",
      "shop.tagline": "We are the solution, not the problem.",
      "shop.doneTitle": "All set!",
      "shop.doneText": "We already sent the elegant quote PDF to your WhatsApp{ref}. Thanks for choosing us.",
      "shop.title": "Vinicius catalog",
      "shop.lede": "Browse at your pace, add what you like, and we’ll send the quote to your WhatsApp.",
      "shop.add": "Add",
      "shop.back": "← Catalog",
      "shop.open": "View details",
      "shop.inCart": "{n} in cart",
      "shop.send": "Send quote to WhatsApp",
      "shop.missing": "Catalog link missing.",
      "shop.missingHint": "Ask for “catalog” on WhatsApp to get a new one.",
      "shop.loading": "Loading catalog",
      "shop.error": "We couldn’t open the catalog.",
      "shop.errorHint": "Ask for “catalog” again on WhatsApp.",
      "shop.sending": "Sending…",
      "mag.cover": "Cover",
      "mag.about": "About us",
      "mag.collection": "Collection · Contents",
      "mag.contact": "Contact",
      "mag.prev": "Previous page",
      "mag.next": "Next page",
      "mag.detail": "Product detail",
      "mag.wa": "Order on WhatsApp",
      "mag.close": "Close",
      "mag.prevProduct": "Previous product",
      "mag.nextProduct": "Next product",
      "mag.waFab": "Talk to an advisor",
      "mag.whoTitle": "About us",
      "mag.whoP1": "We are a men’s hair-care brand made for men who don’t improvise, who care about every detail and know that success is also built from the scalp up.",
      "mag.whoP2": "We don’t sell promises. We deliver results.",
      "mag.solution": "We are the solution, not the problem",
      "mag.solutionP": "Hair products that work, with no fluff or empty promises.",
      "mag.collectionTitle": "Collection",
      "mag.collectionP": "{n} personal care products and barbershop accessories.",
      "mag.contents": "Contents",
      "mag.fullLine": "The full line",
      "mag.fullLineP": "{n} pieces in the magazine: styling, cleansing, treatment, body care and accessories.",
      "mag.orderYours": "Get yours",
      "mag.orderP": "Made by Cosmypro Lab, Cali-Valle. Marketed by Vinicius Molding.",
      "mag.price": "Price",
      "mag.size": "Size",
      "mag.finishLabel": "Finish",
      "mag.contains": "Contains",
      "mag.base": "Base",
      "mag.use": "Use",
      "mag.formula": "Formula",
      "mag.add": "Add to cart",
      "mag.less": "Less",
      "mag.more": "More",
      "mag.waAsk": "Hi, I’d like info on {name} (No. {ref})",
      "mag.ref": "No. {ref} · Vinicius Molding",
      "wa.default": "Hi, I’d like to talk to a Vinicius Molding advisor.",
      "wa.catalog": "Hi, I’d like the Vinicius Molding catalog",
      "wa.product": "Hi, I’d like info on {name}.",
      "cat.molding": "Molding line",
      "cat.molding.blurb": "Waxes, paste, pomade and gel to shape and hold your style.",
      "cat.kids": "Kids",
      "cat.kids.blurb": "Fiber wax in an edition for younger hair.",
      "cat.limpieza": "Cleansing",
      "cat.limpieza.blurb": "Salt-free shampoos and intimate wash.",
      "cat.tratamiento": "Treatment",
      "cat.tratamiento.blurb": "Scalp tonic and beard serum.",
      "cat.cuerpo": "Body",
      "cat.cuerpo.blurb": "Splash and shaving gel for the daily routine.",
      "cat.accesorios": "Accessories",
      "cat.accesorios.blurb": "Tools and mats for the barbershop.",
      "cat.kits": "Kits",
      "cat.kits.blurb": "Complete routines for growth, restoration and hair care.",
      "piece.0": "Zero",
      "piece.1": "One piece",
      "piece.n": "{n} pieces",
      "title.home": "Vinicius Molding · Men’s hair care",
      "title.catalog": "Catalog",
      "title.cart": "Cart",
      "title.pay": "Confirm your order",
      "title.order": "Order",
      "title.login": "Sign in",
      "title.panel": "Dashboard",
      "title.product": "Product",
      "status.nuevo": "New",
      "status.contactado": "Contacted",
      "status.cerrado": "Closed",
      "status.pendiente_pago": "Payment pending",
      "status.aprobado": "Approved",
      "status.rechazado": "Declined",
      "status.anulado": "Canceled",
      "status.error": "Error",
      "catalog.heading": "Hair and beard care for men",
      "catalog.rating": "customer rating",
      "catalog.orders": "orders delivered",
      "catalog.categories": "Catalog categories",
      "catalog.need": "What are you looking for?",
      "catalog.need.styling": "Longer-lasting style",
      "catalog.need.hair": "Hair loss care",
      "catalog.need.beard": "Beard care",
      "catalog.need.gray": "Cover gray hair",
      "catalog.need.dandruff": "Dandruff control",
      "catalog.sort.recommended": "Recommended",
      "catalog.addNamed": "Add {name} to cart",
      "catalog.includes": "What's included",
      "catalog.component.box": "{name} in box",
      "catalog.component.jar": "{name} in jar",
      "catalog.component.skinRoller": "Skin Roller (microneedle roller)",
      "catalog.benefit.minoxidilPaste": "Shapes the hair and contains minoxidil.",
      "catalog.benefit.wash": "Intimate cleansing without fragrance or dyes.",
      "catalog.benefit.scalp": "For scalp care.",
      "catalog.benefit.hairBeard": "For hair, beard and eyebrow care.",
      "catalog.benefit.refresh": "Refreshes skin with eucalyptus and menthol.",
      "catalog.benefit.shave": "Helps the razor glide while shaving.",
      "cat.combos": "Combos",
      "cat.combos.blurb": "Products you can buy together.",
      "product.barberMat": "Barber mat",
      "product.colors": "{n} colors",
      "product.designs": "{n} designs",
      "product.askPrice": "Ask for the price on WhatsApp",
      "wa.price": "Hi, could you tell me the price of {name}?",
      "product.askWhatsapp": "Ask on WhatsApp",
      "product.holdLabel": "Hold",
      "product.holdValue": "{n} out of 5",
      "package.title": "View packaging in 3D",
      "package.model": "3D packaging for {name}",
      "package.controls": "Packaging views",
      "package.loading": "Loading 3D packaging…",
      "package.unavailable": "The 3D viewer is currently unavailable.",
      "package.bottom": "From below",
      "package.rotate": "Rotate 360°",
      "package.top": "From above",
      "package.closed": "Closed container",
      "package.open": "Open container",
      "package.full": "Full packaging",
      "package.unbox": "Watch it open",
      "cart.added": "{name} added to your cart",
      "cart.view": "View order",
      "cart.complements": "Complete your routine",
      "checkout.required": "Enter your name and city.",
    },
    zh: {
      "lang.es": "ES",
      "lang.en": "EN",
      "lang.zh": "中文",
      "lang.switch": "语言",
      "voices.kicker": "用户评价",
      "voices.orders": "已向全国客户完成超过一千笔订单。",
      "voices.rating": "客户平均评分。",
      "voices.original": "100% 专业男士护发正品。",
      "voices.stars": "五星",
      "voices.verified": "已验证购买",
      "cur.switch": "货币",
      "cur.cop": "COP",
      "cur.usd": "USD",
      "cur.noteCop": "价格以哥伦比亚比索显示。配送从卡利协调。",
      "cur.noteUsd": "美元按哥伦比亚共和国银行 TRM 换算。付款以 COP 确认。",
      "cur.trm": "BanRep TRM：{rate}",
      "nav.home": "首页",
      "nav.catalog": "目录",
      "nav.voices": "评价",
      "gallery.front": "正面",
      "gallery.side": "侧面",
      "gallery.closed": "闭合容器",
      "gallery.angle": "另一角度",
      "gallery.rear": "背面",
      "gallery.pack": "包装",
      "gallery.bundle": "完整套装",
      "gallery.bundleAlternate": "套装的另一个角度",
      "gallery.inBox": "盒装产品",
      "gallery.boxWithBottle": "包装盒和瓶身",
      "gallery.boxRear": "包装盒背面",
      "gallery.triangleBox": "三角形包装盒",
      "gallery.openWithBox": "打开的罐子与包装盒",
      "gallery.contents": "内容物",
      "gallery.detail": "细节",
      "gallery.original": "另一角度",
      "gallery.previous": "上一张图片",
      "gallery.next": "下一张图片",
      "gallery.pause": "暂停轮播",
      "gallery.play": "继续轮播",
      "gallery.zoom": "放大照片",
      "nav.panel": "后台",
      "nav.login": "登录",
      "nav.install": "下载应用",
      "install.apple": "在 Safari 中点按分享，然后点按添加到主屏幕。如有作为网页 App 打开选项，请打开后点按添加。",
      "install.android": "在 Chrome 中打开 ⋮ 菜单，然后点按安装应用或添加到主屏幕。",
      "install.desktop": "在手机浏览器中打开此页面，然后点按下载应用。",
      "nav.loginShort": "登录",
      "nav.cart": "购物车",
      "nav.menu": "菜单",
      "nav.talk": "咨询",
      "nav.askCatalog": "查看目录",
      "nav.askCatalogShort": "目录",
      "nav.advisor": "联系顾问",
      "footer.house": "品牌",
      "footer.advisor": "顾问",
      "footer.social": "社交媒体",
      "footer.blurb": "男士护发。{city}。",
      "footer.lineMolding": "造型系列",
      "footer.cleaning": "清洁",
      "footer.treatment": "护理",
      "footer.kids": "儿童",
      "footer.body": "身体",
      "footer.kits": "套装",
      "home.tag": "全新 3D 场景",
      "home.title": "可互动探索的<br>Lookbook",
      "home.text": "滑动滚轮。封面打开，书页在桌面上翻动。",
      "home.hint": "滑动打开",
      "home.cta": "查看目录",
      "catalog.title": "目录",
      "catalog.empty": "未找到符合搜索条件的产品。",
      "catalog.all": "全部",
      "catalog.add": "加入",
      "catalog.view": "查看",
      "catalog.prev": "上一页",
      "catalog.next": "下一页",
      "catalog.search": "搜索产品…",
      "catalog.sort": "排序",
      "catalog.sort.name": "名称",
      "catalog.sort.priceAsc": "价格 ↑",
      "catalog.sort.priceDesc": "价格 ↓",
      "catalog.count": "{n} 件产品",
      "product.missing": "找不到该产品。",
      "product.back": "返回目录",
      "product.line": "系列",
      "product.size": "规格",
      "product.finish": "效果",
      "product.sku": "货号",
      "product.add": "加入购物车",
      "product.ask": "咨询",
      "product.hold": "定型力 {n}/5",
      "product.more": "同系列其他产品",
      "product.recommend": "为你推荐",
      "product.view": "查看产品",
      "stock.out": "售罄",
      "stock.low": "仅剩 {n}",
      "stock.ok": "有货",
      "cart.empty": "购物车是空的。",
      "cart.back": "返回目录",
      "cart.title": "你的选择",
      "cart.remove": "移除",
      "cart.total": "合计",
      "cart.note": "按所选货币显示价格。付款以 COP 在卡利确认。",
      "cart.send": "通过 WhatsApp 下单",
      "checkout.title": "确认订单",
      "checkout.fine": "打开 WhatsApp 后即可发送订单，并在聊天中与顾问确认地址和配送。",
      "checkout.name": "姓名",
      "checkout.city": "城市",
      "checkout.submit": "打开 WhatsApp",
      "order.confirming": "正在确认付款…",
      "order.missing": "未找到该订单。",
      "login.title": "登录",
      "login.user": "用户名",
      "login.pass": "密码",
      "login.submit": "进入",
      "login.hint": "销售团队内部入口。",
      "login.show": "显示",
      "login.hide": "隐藏",
      "shop.tagline": "我们是解决方案，不是问题。",
      "shop.doneTitle": "完成！",
      "shop.doneText": "精美报价 PDF 已发送到你的 WhatsApp{ref}。感谢选择我们。",
      "shop.title": "Vinicius 目录",
      "shop.lede": "慢慢浏览，加入喜欢的产品，最后我们会把报价发到你的 WhatsApp。",
      "shop.add": "加入",
      "shop.back": "← 目录",
      "shop.open": "查看详情",
      "shop.inCart": "购物车 {n} 件",
      "shop.send": "发送报价到 WhatsApp",
      "shop.missing": "缺少目录链接。",
      "shop.missingHint": "请在 WhatsApp 发送“目录”以获取新链接。",
      "shop.loading": "正在加载目录",
      "shop.error": "无法打开目录。",
      "shop.errorHint": "请再次在 WhatsApp 发送“目录”。",
      "shop.sending": "发送中…",
      "mag.cover": "封面",
      "mag.about": "关于我们",
      "mag.collection": "系列 · 目录",
      "mag.contact": "联系",
      "mag.prev": "上一页",
      "mag.next": "下一页",
      "mag.detail": "产品详情",
      "mag.wa": "通过 WhatsApp 订购",
      "mag.close": "关闭",
      "mag.prevProduct": "上一个产品",
      "mag.nextProduct": "下一个产品",
      "mag.waFab": "联系顾问",
      "mag.whoTitle": "关于我们",
      "mag.whoP1": "我们是男士护发品牌，专为不将就、注重细节的男士而生，他们知道成功也从头皮开始。",
      "mag.whoP2": "我们不卖承诺，只交付结果。",
      "mag.solution": "我们是解决方案，不是问题",
      "mag.solutionP": "真正有效的护发产品，不绕弯，不做虚假承诺。",
      "mag.collectionTitle": "系列",
      "mag.collectionP": "{n} 款个人护理产品和理发配件。",
      "mag.contents": "目录",
      "mag.fullLine": "完整产品线",
      "mag.fullLineP": "杂志中共有 {n} 件产品，涵盖造型、清洁、护理、身体护理和理发配件。",
      "mag.orderYours": "立即选购",
      "mag.orderP": "由 Cosmypro Lab（卡利-山谷）制造，Vinicius Molding 销售。",
      "mag.price": "价格",
      "mag.size": "规格",
      "mag.finishLabel": "效果",
      "mag.contains": "成分",
      "mag.base": "基质",
      "mag.use": "用法",
      "mag.formula": "配方",
      "mag.add": "加入购物车",
      "mag.less": "减少",
      "mag.more": "增加",
      "mag.waAsk": "你好，我想了解 {name}（编号 {ref}）",
      "mag.ref": "编号 {ref} · Vinicius Molding",
      "wa.default": "你好，我想联系 Vinicius Molding 顾问。",
      "wa.catalog": "你好，我想要 Vinicius Molding 目录",
      "wa.product": "你好，我想了解 {name}。",
      "cat.molding": "造型系列",
      "cat.molding.blurb": "发蜡、发泥、发油与发胶，塑造并保持发型。",
      "cat.kids": "儿童",
      "cat.kids.blurb": "纤维发蜡的儿童版。",
      "cat.limpieza": "清洁",
      "cat.limpieza.blurb": "无盐洗发水与男士私密洗护。",
      "cat.tratamiento": "护理",
      "cat.tratamiento.blurb": "头皮精华与胡须精华。",
      "cat.cuerpo": "身体",
      "cat.cuerpo.blurb": "身体喷雾与剃须啫喱，适合日常护理。",
      "cat.accesorios": "配件",
      "cat.accesorios.blurb": "理发工具与垫子。",
      "cat.kits": "护理套装",
      "cat.kits.blurb": "完整的生发、修护与护发护理方案。",
      "piece.0": "零",
      "piece.1": "一件",
      "piece.n": "{n} 件",
      "title.home": "Vinicius Molding · 男士护发",
      "title.catalog": "目录",
      "title.cart": "购物车",
      "title.pay": "确认订单",
      "title.order": "订单",
      "title.login": "登录",
      "title.panel": "后台",
      "title.product": "产品",
      "status.nuevo": "新",
      "status.contactado": "已联系",
      "status.cerrado": "已关闭",
      "status.pendiente_pago": "待付款",
      "status.aprobado": "已批准",
      "status.rechazado": "已拒绝",
      "status.anulado": "已取消",
      "status.error": "错误",
      "catalog.heading": "男士头发与胡须护理产品",
      "catalog.rating": "客户评分",
      "catalog.orders": "订单已送达",
      "catalog.categories": "目录分类",
      "catalog.need": "你需要什么？",
      "catalog.need.styling": "持久定型",
      "catalog.need.hair": "掉发护理",
      "catalog.need.beard": "胡须护理",
      "catalog.need.gray": "遮盖白发",
      "catalog.need.dandruff": "去屑护理",
      "catalog.sort.recommended": "推荐",
      "catalog.addNamed": "将{name}加入购物车",
      "catalog.includes": "套装内容",
      "catalog.component.box": "盒装{name}",
      "catalog.component.jar": "罐装{name}",
      "catalog.component.skinRoller": "Skin Roller 微针滚轮",
      "catalog.benefit.minoxidilPaste": "用于头发塑形，含米诺地尔。",
      "catalog.benefit.wash": "私密清洁，不含香精及色素。",
      "catalog.benefit.scalp": "用于头皮护理。",
      "catalog.benefit.hairBeard": "适用于头发、胡须和眉毛护理。",
      "catalog.benefit.refresh": "桉树与薄荷醇带来清爽肤感。",
      "catalog.benefit.shave": "帮助剃刀在刮胡时顺滑移动。",
      "cat.combos": "组合",
      "cat.combos.blurb": "可一起购买的产品。",
      "product.barberMat": "理发台垫",
      "product.colors": "{n} 种颜色",
      "product.designs": "{n} 种款式",
      "product.askPrice": "通过 WhatsApp 询价",
      "wa.price": "您好，请问{name}的价格是多少？",
      "product.askWhatsapp": "通过 WhatsApp 咨询",
      "product.holdLabel": "定型力",
      "product.holdValue": "{n}/5",
      "package.title": "查看 3D 包装",
      "package.model": "{name}的 3D 包装",
      "package.controls": "包装视角",
      "package.loading": "正在加载 3D 包装…",
      "package.unavailable": "3D 查看器暂不可用。",
      "package.bottom": "底部",
      "package.rotate": "旋转 360°",
      "package.top": "顶部",
      "package.closed": "闭合容器",
      "package.open": "打开容器",
      "package.full": "完整包装",
      "package.unbox": "观看开盒",
      "cart.added": "已将{name}加入购物车",
      "cart.view": "查看订单",
      "cart.complements": "完善护理搭配",
      "checkout.required": "请输入姓名和所在城市。",
    },
  };

  const productEn = {
    "cera-brillo": {
      name: "Medium shine wax",
      finish: "Medium shine",
      summary: "All-day hold with a natural-looking shine.",
      description: "Medium-shine molding wax. Keratin, rosemary, aloe vera and beeswax for a style that stays.",
    },
    "cera-fibra": {
      name: "Fiber wax",
      finish: "Wet look",
      summary: "Wet-look finish, like you just left the barbershop.",
      description: "Fiber wax with a wet finish. Moves with you and restyles easily. Keratin, rosemary, aloe vera and beeswax.",
    },
    pasta: {
      name: "Molding paste",
      finish: "Shiny",
      summary: "Elegant shine and hold for a polished look.",
      description: "Shiny molding paste. Keratin, rosemary, aloe vera and beeswax.",
    },
    pomada: {
      name: "Matte pomade",
      finish: "Matte finish",
      summary: "Control for unruly hair, with a matte finish.",
      description: "Matte molding pomade. Keratin, rosemary, aloe vera and beeswax for a natural style.",
    },
    "gel-cubre-canas": {
      name: "Gray-cover gel",
      finish: "Wet glossy finish",
      summary: "Covers gray hair with a wet glossy finish.",
      description: "Gray-cover gel. Wet glossy finish. Keratin, rosemary, aloe vera and beeswax.",
    },
    "pasta-minoxidil": {
      name: "Minoxidil paste",
      finish: "Beeswax base",
      summary: "Paste with minoxidil, panthenol and rosemary.",
      description: "Minoxidil paste. Minoxidil, panthenol and rosemary on a beeswax base. Use on dry or semi-dry hair.",
    },
    "cera-kids": {
      name: "Kids fiber wax",
      finish: "Soft hold",
      summary: "Gentle formula for younger hair.",
      description: "Kids fiber wax. Hold made for children’s hair, with keratin, rosemary, aloe vera and beeswax.",
    },
    "shampoo-proteccion": {
      name: "Hair protection shampoo",
      finish: "Salt-free",
      summary: "Cleanses and protects. Salt-free.",
      description: "Hair protection shampoo with rosemary, keratin, onion, aloe vera, carrot and hyaluronic acid. Salt-free formula.",
    },
    "shampoo-carbon": {
      name: "Activated charcoal shampoo",
      finish: "Salt-free",
      summary: "Activated charcoal for flaky, itchy scalp. Salt-free.",
      description: "Activated charcoal shampoo. Helps with dandruff and itch. Rosemary, keratin, onion, aloe vera, carrot and hyaluronic acid. Salt-free.",
    },
    "ducha-intima": {
      name: "Intimate wash",
      finish: "For men",
      summary: "Men’s hygiene. No fragrance, dyes or parabens.",
      description: "Intimate wash for men. Fragrance-free, dye-free and paraben-free.",
    },
    tonico: {
      name: "Organic tonic",
      finish: "Scalp",
      summary: "Extract tonic for the scalp. 19 actives.",
      description: "Organic tonic with rosemary, biotin, rhubarb, keratin, hyaluronic acid and aloe vera. Apply to the scalp.",
    },
    "serum-barba": {
      name: "Beard & mustache serum",
      finish: "Conditions",
      summary: "Soft, shiny beard. Argan, jojoba and aloe vera.",
      description: "Beard and mustache serum. Argan oil, jojoba and aloe vera to style and add shine.",
    },
    splash: {
      name: "Body splash for men",
      finish: "For men",
      summary: "Body splash. Eucalyptus and menthol.",
      description: "Body splash for men. Apply where needed. Water, alcohol, eucalyptus and menthol.",
    },
    "shaving-gel": {
      name: "Shaving gel for men",
      finish: "With aloe vera",
      summary: "Shaving gel for men. With aloe vera.",
      description: "Shaving gel for men. Contains aloe vera. 250 ml.",
    },
  };

  const productZh = {
    "cera-brillo": {
      name: "中亮泽发蜡",
      finish: "中亮泽",
      summary: "全天定型，呈现自然亮泽。",
      description: "中亮泽造型发蜡。含角蛋白、迷迭香、芦荟与蜂蜡，持久塑形。",
    },
    "cera-fibra": {
      name: "纤维发蜡",
      finish: "湿润效果",
      summary: "湿润造型，如同刚从理发店出来。",
      description: "湿润效果纤维发蜡。随发型灵活调整，易梳理。含角蛋白、迷迭香、芦荟与蜂蜡。",
    },
    pasta: {
      name: "造型发泥",
      finish: "亮泽",
      summary: "优雅亮泽与定型，打造专业外观。",
      description: "亮泽造型发泥。含角蛋白、迷迭香、芦荟与蜂蜡。",
    },
    pomada: {
      name: "哑光发油",
      finish: "哑光效果",
      summary: "强力控制不服帖头发，哑光质感。",
      description: "哑光造型发油。含角蛋白、迷迭香、芦荟与蜂蜡，呈现自然发型。",
    },
    "gel-cubre-canas": {
      name: "遮盖白发啫喱",
      finish: "湿润亮泽",
      summary: "遮盖白发，呈现湿润亮泽效果。",
      description: "遮盖白发啫喱。湿润亮泽效果。含角蛋白、迷迭香、芦荟与蜂蜡。",
    },
    "pasta-minoxidil": {
      name: "米诺地尔发泥",
      finish: "蜂蜡基底",
      summary: "含米诺地尔、泛醇与迷迭香的发泥。",
      description: "米诺地尔发泥。以蜂蜡为基底，含米诺地尔、泛醇与迷迭香。用于干发或半干发。",
    },
    "cera-kids": {
      name: "儿童纤维发蜡",
      finish: "轻柔定型",
      summary: "专为儿童头发设计的温和配方。",
      description: "儿童纤维发蜡。温和定型，含角蛋白、迷迭香、芦荟与蜂蜡。",
    },
    "shampoo-proteccion": {
      name: "护发洗发水",
      finish: "无盐",
      summary: "清洁并呵护头发。无盐配方。",
      description: "护发洗发水，含迷迭香、角蛋白、洋葱、芦荟、胡萝卜与透明质酸。无盐配方。",
    },
    "shampoo-carbon": {
      name: "活性炭洗发水",
      finish: "无盐",
      summary: "活性炭配方，舒缓头皮屑与瘙痒。无盐。",
      description: "活性炭洗发水。有助于改善头皮屑与瘙痒。含迷迭香、角蛋白、洋葱、芦荟、胡萝卜与透明质酸。无盐。",
    },
    "ducha-intima": {
      name: "男士私密洗护",
      finish: "男士专用",
      summary: "男士私密清洁。无香精、无色素、无对羟基苯甲酸酯。",
      description: "男士私密洗护。无香精、无色素、无对羟基苯甲酸酯。",
    },
    tonico: {
      name: "有机头皮精华",
      finish: "头皮护理",
      summary: "头皮植物精华。含 19 种活性成分。",
      description: "有机头皮精华，含迷迭香、生物素、大黄、角蛋白、透明质酸与芦荟。用于头皮。",
    },
    "serum-barba": {
      name: "胡须与唇须精华",
      finish: "柔顺护理",
      summary: "柔顺亮泽胡须。含阿甘油、荷荷巴油与芦荟。",
      description: "胡须与唇须精华。阿甘油、荷荷巴油与芦荟，便于梳理并增添光泽。",
    },
    splash: {
      name: "男士身体喷雾",
      finish: "男士专用",
      summary: "身体喷雾。桉树与薄荷醇。",
      description: "男士身体喷雾。按需喷涂。含水、酒精、桉树与薄荷醇。",
    },
    "shaving-gel": {
      name: "男士剃须啫喱",
      finish: "含芦荟",
      summary: "男士剃须啫喱。含芦荟。",
      description: "男士剃须啫喱。含芦荟。250 毫升。",
    },
  };

  const LANGS = ["es", "en", "zh"];

  function detectLang() {
    try {
      const saved = localStorage.getItem(KEY);
      if (LANGS.includes(saved)) return saved;
    } catch (_) {}
    const nav = String((navigator.language || "es")).toLowerCase();
    if (nav.startsWith("zh")) return "zh";
    if (nav.startsWith("en")) return "en";
    return "es";
  }

  function detectCurrency(currentLang) {
    try {
      const saved = localStorage.getItem(CUR_KEY);
      if (saved === "USD" || saved === "COP") return saved;
    } catch (_) {}
    return currentLang === "en" ? "USD" : "COP";
  }

  let lang = detectLang();
  let currency = detectCurrency(lang);

  const editableWebsiteText = /^(nav|footer|home|inicio|catalog|cat|product|gallery|package|stock|cart|checkout|order|shop|voices|rating|title|brand|contact|review|seo|wa)\./;
  Object.assign(dict.es, {
    "seo.description": "Explora los productos de cuidado capilar masculino de Vinicius Molding y encuentra el acabado para tu estilo.",
    "nav.advisor": dict.es["nav.advisor"] || "WhatsApp",
    "nav.whatsapp": "WhatsApp",
    "footer.instagram": "Instagram",
    "footer.tiktok": "TikTok",
    "rating.title": "Califica tu experiencia",
    "rating.hint": "Cuéntanos cómo te fue con Vinicius. La calificación queda junto a los testimonios.",
    "rating.group": "Calificación",
    "rating.name": "Nombre",
    "rating.comment": "Comentario",
    "rating.optional": "Opcional",
    "rating.submit": "Publicar calificación",
    "rating.empty": "Calificación publicada.",
    "voices.ordersValue": "+1.000",
    "voices.ratingValue": "4.9",
    "voices.originalValue": "100%",
    "contact.sent": "Número recibido.",
    "contact.followup": "El asesor te contacta a ese celular.",
    "contact.kicker": "Asesor",
    "contact.title": "El número donde te llamamos.",
    "contact.phone": "Número de celular",
    "contact.placeholder": "300 000 0000",
    "contact.send": "Enviar",
    "contact.hint": "Solo el celular. Nada más.",
    "product.consult": "Consultar",
    "shop.review": "Revisa tu carrito",
    "shop.empty": "Tu carrito está vacío.",
    "shop.confirm": "Confirmar",
    "shop.cancel": "Cancelar",
    "shop.correct": "Corregir",
    "brand.kicker": "Identidad",
    "brand.title": "El poder empieza por la imagen.",
    "brand.description": "Vinicius es cuidado capilar masculino para quien no improvisa. Voz firme, elegante y directa. El arquetipo es el Gobernante: control, excelencia y orden.",
    "brand.slogan": "Somos la solución, no el problema.",
    "brand.manifesto": "No seguimos tendencias. Entregamos resultado.",
    "brand.logoKicker": "Logotipo",
    "brand.logoTitle": "Una V que se impone.",
    "brand.logoText": "Isotipo angular, VINICIUS en mayúscula y MOLDING con aire. Se usa en negro, en blanco o en el rojo de la marca. Sin sombras, sin estirar, sin degradado.",
    "brand.audienceKicker": "A quién",
    "brand.audienceTitle": "La opción correcta.",
    "brand.audienceText": "Hombres de 25 a 45 años. Profesionales, emprendedores, líderes. No quieren más opciones. Quieren la que funciona.",
  });

  function websiteCopy(key, fallback) {
    if (!editableWebsiteText.test(key)) return fallback;
    return window.websiteContent?.texts?.[lang]?.[key] || fallback;
  }

  function t(key, vars) {
    const pack = dict[lang] || dict.es;
    let text = websiteCopy(key, pack[key] || dict.es[key] || key);
    if (vars) {
      Object.keys(vars).forEach((name) => {
        text = text.replace(new RegExp("\\{" + name + "\\}", "g"), () => String(vars[name]));
      });
    }
    return text;
  }

  function setLang(next) {
    lang = LANGS.includes(next) ? next : "es";
    try { localStorage.setItem(KEY, lang); } catch (_) {}
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
    document.body.dataset.lang = lang;
    document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
      btn.classList.toggle("on", btn.getAttribute("data-lang-btn") === lang);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-lang-btn") === lang ? "true" : "false");
    });
    applyStaticLang();
    if ((lang === "en" || lang === "zh") && typeof window.VM !== "undefined") {
      warmProductTranslations(window.VM.products || []);
    }
    if (typeof window.refreshRevistaLang === "function") window.refreshRevistaLang();
    if (typeof window.onSiteLangChange === "function") window.onSiteLangChange(lang);
    return lang;
  }

  function getLang() {
    return lang;
  }

  function getCurrency() {
    return currency;
  }

  function setCurrency(next) {
    currency = next === "USD" ? "USD" : "COP";
    try { localStorage.setItem(CUR_KEY, currency); } catch (_) {}
    document.body.dataset.currency = currency;
    document.querySelectorAll("[data-currency-btn]").forEach((btn) => {
      btn.classList.toggle("on", btn.getAttribute("data-currency-btn") === currency);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-currency-btn") === currency ? "true" : "false");
    });
    if (typeof window.refreshRevistaLang === "function") window.refreshRevistaLang();
    if (typeof window.onSiteLangChange === "function") window.onSiteLangChange(lang);
    return currency;
  }

  function localizedCatalog() {
    return [
      { id: "molding", name: t("cat.molding"), blurb: t("cat.molding.blurb") },
      { id: "kits", name: t("cat.kits"), blurb: t("cat.kits.blurb") },
      { id: "combos", name: t("cat.combos"), blurb: t("cat.combos.blurb") },
      { id: "limpieza", name: t("cat.limpieza"), blurb: t("cat.limpieza.blurb") },
      { id: "tratamiento", name: t("cat.tratamiento"), blurb: t("cat.tratamiento.blurb") },
      { id: "kids", name: t("cat.kids"), blurb: t("cat.kids.blurb") },
      { id: "cuerpo", name: t("cat.cuerpo"), blurb: t("cat.cuerpo.blurb") },
      { id: "accesorios", name: t("cat.accesorios"), blurb: t("cat.accesorios.blurb") },
    ];
  }

  const trCaches = { en: {}, zh: {} };
  try { trCaches.en = JSON.parse(localStorage.getItem("vm_tr_en") || "{}") || {}; } catch (_) { trCaches.en = {}; }
  try { trCaches.zh = JSON.parse(localStorage.getItem("vm_tr_zh") || "{}") || {}; } catch (_) { trCaches.zh = {}; }
  const pendingTr = new Set();
  let refreshTimer = 0;

  function scheduleLangRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (typeof window.refreshRevistaLang === "function") window.refreshRevistaLang();
      if (typeof window.onSiteLangChange === "function") window.onSiteLangChange(lang);
    }, 350);
  }

  function cachedTr(target, text) {
    const src = String(text || "").trim();
    if (!src || !trCaches[target]) return "";
    return trCaches[target][src] || "";
  }

  function saveTr(target, text, out) {
    const src = String(text || "").trim();
    const translated = String(out || "").trim();
    if (!src || !translated || !trCaches[target]) return;
    trCaches[target][src] = translated;
    try { localStorage.setItem("vm_tr_" + target, JSON.stringify(trCaches[target])); } catch (_) {}
  }

  function queueTranslate(text, target) {
    const src = String(text || "").trim();
    const dest = target === "zh" ? "zh" : "en";
    const key = dest + ":" + src;
    if (!src || cachedTr(dest, src) || pendingTr.has(key) || src.length < 2) return;
    pendingTr.add(key);
    const pair = dest === "zh" ? "es|zh-CN" : "es|en";
    const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(src.slice(0, 450)) + "&langpair=" + pair;
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        const out = data && data.responseData && data.responseData.translatedText;
        if (out && String(out).trim() && String(out).trim() !== src) {
          saveTr(dest, src, out);
          if (lang === dest) scheduleLangRefresh();
        }
      })
      .catch(() => {})
      .finally(() => pendingTr.delete(key));
  }

  function ensureTextTranslated(text, target) {
    const src = String(text || "").trim();
    const dest = target || (lang === "zh" ? "zh" : "en");
    if (!src || dest === "es") return src;
    const hit = cachedTr(dest, src);
    if (hit) return hit;
    queueTranslate(src, dest);
    return src;
  }

  function ensureTextEn(text) {
    return ensureTextTranslated(text, "en");
  }

  function productField(product, field) {
    if (!product) return "";
    const raw = product[field] || "";
    if (lang === "es") return raw;
    if (product.customContent && ["name", "summary", "description", "finish", "line", "title"].includes(field)) {
      return ensureTextTranslated(raw, lang);
    }
    if (lang === "zh") {
      const row = productZh[product.id];
      if (row && row[field]) return row[field];
      if (product.zh && product.zh[field]) return product.zh[field];
      return ensureTextTranslated(raw, "zh");
    }
    const row = productEn[product.id];
    if (row && row[field]) return row[field];
    if (product.en && product.en[field]) return product.en[field];
    return ensureTextTranslated(raw, "en");
  }

  function warmProductTranslations(list) {
    if (lang !== "en" && lang !== "zh") return;
    const pack = lang === "zh" ? productZh : productEn;
    (list || []).forEach((item) => {
      ["name", "summary", "description", "finish", "line"].forEach((field) => {
        const raw = item && item[field];
        if (!raw) return;
        if (pack[item.id] && pack[item.id][field]) return;
        if (item[lang] && item[lang][field]) return;
        ensureTextTranslated(raw, lang);
      });
    });
  }

  function langSwitcherHtml(extraClass) {
    return `<div class="lang-switch ${extraClass || ""}" role="group" aria-label="${t("lang.switch")}">
      <button type="button" data-lang-btn="es" aria-pressed="${lang === "es" ? "true" : "false"}" class="${lang === "es" ? "on" : ""}">ES</button>
      <button type="button" data-lang-btn="en" aria-pressed="${lang === "en" ? "true" : "false"}" class="${lang === "en" ? "on" : ""}">EN</button>
      <button type="button" data-lang-btn="zh" aria-pressed="${lang === "zh" ? "true" : "false"}" class="${lang === "zh" ? "on" : ""}">中文</button>
    </div>`;
  }

  function currencySwitcherHtml(extraClass) {
    return `<div class="lang-switch currency-switch ${extraClass || ""}" role="group" aria-label="${t("cur.switch")}">
      <button type="button" data-currency-btn="COP" aria-pressed="${currency === "COP" ? "true" : "false"}" class="${currency === "COP" ? "on" : ""}">COP</button>
      <button type="button" data-currency-btn="USD" aria-pressed="${currency === "USD" ? "true" : "false"}" class="${currency === "USD" ? "on" : ""}">USD</button>
    </div>`;
  }

  function localeControlsHtml(extraClass) {
    return `<div class="locale-controls ${extraClass || ""}">${langSwitcherHtml()}${currencySwitcherHtml()}</div>`;
  }

  function applyStaticLang() {
    const loginLong = document.querySelector("#login-link .long");
    const loginShort = document.querySelector("#login-link .short");
    const login = document.getElementById("login-link");
    if (login) {
      const isPanel = (login.getAttribute("href") || "").includes("panel");
      if (loginLong && loginShort) {
        loginLong.textContent = isPanel ? t("nav.panel") : t("nav.login");
        loginShort.textContent = isPanel ? t("nav.panel") : t("nav.loginShort");
      } else if (!login.querySelector("span")) {
        login.textContent = isPanel ? t("nav.panel") : t("nav.login");
      }
    }
    const ask = document.getElementById("catalog-link");
    if (ask) {
      const long = ask.querySelector(".long");
      const short = ask.querySelector(".short");
      if (long) long.textContent = t("nav.askCatalog");
      if (short) short.textContent = t("nav.askCatalogShort");
      ask.setAttribute("href", "#/catalogo");
      ask.removeAttribute("target");
      ask.removeAttribute("rel");
    }
    const voices = document.getElementById("voices-link");
    if (voices) voices.textContent = t("nav.voices");
    const cart = document.getElementById("mag-cart");
    if (cart) cart.setAttribute("aria-label", t("nav.cart"));
    const prev = document.getElementById("prev");
    const next = document.getElementById("next");
    if (prev) prev.setAttribute("aria-label", t("mag.prev"));
    if (next) next.setAttribute("aria-label", t("mag.next"));
    const zoom = document.getElementById("zoom");
    if (zoom) zoom.setAttribute("aria-label", t("mag.detail"));
    const zwa = document.getElementById("zwa");
    if (zwa) zwa.textContent = t("mag.wa");
    const zx = document.getElementById("zx");
    if (zx) zx.textContent = t("mag.close");
    const zp = document.getElementById("zp");
    if (zp) zp.setAttribute("aria-label", t("mag.prevProduct"));
    const zn = document.getElementById("zn");
    if (zn) zn.setAttribute("aria-label", t("mag.nextProduct"));
    const fab = document.querySelector(".wa-fab");
    if (fab) {
      fab.setAttribute("aria-label", t("mag.waFab"));
      fab.setAttribute("href", "https://wa.me/573235835137?text=" + encodeURIComponent(t("wa.default")));
    }
    const title = document.querySelector("title");
    if (title && document.body.classList.contains("mode-home")) {
      document.title = t("title.home");
    }
    document.querySelectorAll("[data-currency-btn]").forEach((btn) => {
      btn.classList.toggle("on", btn.getAttribute("data-currency-btn") === currency);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-currency-btn") === currency ? "true" : "false");
    });
  }

  function ensureLangDock() {
    let dock = document.getElementById("lang-dock");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "lang-dock";
      document.body.appendChild(dock);
    }
    dock.innerHTML = localeControlsHtml("lang-dock-switch");
  }

  window.t = t;
  window.websiteCopy = websiteCopy;
  window.websiteHtml = (key, vars) => {
    const text = esc(t(key, vars));
    return key === "home.title" ? text.replaceAll("&lt;br&gt;", "<br>") : text;
  };
  window.websiteTextDefaults = (language) => Object.fromEntries(Object.entries(dict.es)
    .filter(([key]) => editableWebsiteText.test(key))
    .map(([key, text]) => [key, dict[language]?.[key] || text]));
  window.setLang = setLang;
  window.getLang = getLang;
  window.setCurrency = setCurrency;
  window.getCurrency = getCurrency;
  window.localizedCatalog = localizedCatalog;
  window.productField = productField;
  window.warmProductTranslations = warmProductTranslations;
  window.ensureTextEn = ensureTextEn;
  window.ensureTextTranslated = ensureTextTranslated;
  window.langSwitcherHtml = langSwitcherHtml;
  window.currencySwitcherHtml = currencySwitcherHtml;
  window.localeControlsHtml = localeControlsHtml;
  window.applyStaticLang = applyStaticLang;
  window.ensureLangDock = ensureLangDock;

  document.documentElement.lang = lang;
  document.addEventListener("DOMContentLoaded", () => {
    document.body.dataset.lang = lang;
    document.body.dataset.currency = currency;
    ensureLangDock();
    applyStaticLang();
  });
  document.addEventListener("click", (event) => {
    const langBtn = event.target.closest("[data-lang-btn]");
    if (langBtn) {
      event.preventDefault();
      const next = langBtn.getAttribute("data-lang-btn");
      if (next && next !== getLang()) setLang(next);
      return;
    }
    const curBtn = event.target.closest("[data-currency-btn]");
    if (curBtn) {
      event.preventDefault();
      const next = curBtn.getAttribute("data-currency-btn");
      if (next && next !== getCurrency()) setCurrency(next);
    }
  });
})();
