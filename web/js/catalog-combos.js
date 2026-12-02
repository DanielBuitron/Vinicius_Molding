const BUNDLE_ROLLER_CROPS = {
  "kit-capilar-avanzado": [1172, 450, 360, 1130],
  "kit-capilar-avanzado-plus": [1132, 685, 398, 1135],
  "kit-capilar-completo": [1152, 685, 378, 1130],
  "kit-12-5": [978, 224, 515, 1610],
  "kit-organico": [1121, 588, 411, 1244],
  "kit-organico-avanzado": [1200, 453, 323, 1090, "clockwise"],
};

const BUNDLE_CONTENTS = {
  "kit-capilar": [["shampoo-proteccion"], ["tonico-minoxidil", 3]],
  "kit-capilar-avanzado": [["tonico-23", 3], ["dermaroller"]],
  "kit-capilar-avanzado-plus": [["shampoo-proteccion"], ["tonico-23"], ["dermaroller"]],
  "kit-capilar-completo": [["shampoo-proteccion"], ["tonico-minoxidil"], ["dermaroller"]],
  "kit-12-5": [["tonico-minoxidil"], ["dermaroller"]],
  "kit-crecimiento-23": [["shampoo-proteccion"], ["tonico-23"]],
  "kit-organico": [["shampoo-proteccion"], ["tonico"], ["dermaroller"]],
  "kit-organico-avanzado": [["tonico", 3], ["dermaroller", 1, "skinRoller"]],
  "kit-restaurador": [["shampoo-proteccion"], ["tonico"]],
  "coleccion-moldeadores": [
    ["cera-fibra", 1, "box"], ["cera-brillo", 1, "box"], ["pasta", 1, "box"],
    ["pomada", 1, "box"], ["gel-cubre-canas", 1, "box"], ["cera-kids", 1, "box"],
  ],
  "ducha-intima-y-cera-fibra": [["ducha-intima"], ["cera-fibra", 1, "jar"]],
  "ducha-intima-y-cera-kids": [["ducha-intima"], ["cera-kids", 1, "box"]],
  "ducha-intima-y-cera-moldeadora": [["ducha-intima"], ["cera-brillo", 1, "jar"]],
  "ducha-intima-y-pasta-en-caja": [["ducha-intima"], ["pasta", 1, "box"]],
  "ducha-intima-y-patillera-amarilla": [["ducha-intima"], ["patillera-amarilla"]],
  "ducha-intima-y-patillera-plateada": [["ducha-intima"], ["patillera-plateada"]],
  "ducha-intima-y-pomada": [["ducha-intima"], ["pomada", 1, "jar"]],
  "ducha-intima-y-pomada-en-caja": [["ducha-intima"], ["pomada", 1, "box"]],
  "ducha-intima-y-shampoo-carbon": [["ducha-intima"], ["shampoo-carbon"]],
  "ducha-intima-y-shampoo-proteccion": [["ducha-intima"], ["shampoo-proteccion"]],
  "shampoo-y-minoxidil-12-5": [["shampoo-proteccion"], ["tonico-minoxidil"]],
};

const CATALOG_COMBOS = [
  ["coleccion-moldeadores", "#E52C3B", [
    "Colección de moldeadores", "Styling collection", "造型产品套装",
  ], [
    "Seis presentaciones en cajas triangulares.", "Six styling products in triangular boxes.", "六款三角盒装造型产品。",
  ]],
  ["ducha-intima-y-cera-fibra", "#7B5CB8", [
    "Ducha íntima + cera y fibra", "Intimate wash + fiber wax", "私密清洁 + 纤维发蜡",
  ]],
  ["ducha-intima-y-cera-kids", "#E52C3B", [
    "Ducha íntima + cera Kids", "Intimate wash + Kids wax", "私密清洁 + 儿童发蜡",
  ]],
  ["ducha-intima-y-cera-moldeadora", "#E52C3B", [
    "Ducha íntima + cera moldeadora", "Intimate wash + styling wax", "私密清洁 + 造型发蜡",
  ]],
  ["ducha-intima-y-pasta-en-caja", "#00C8C2", [
    "Ducha íntima + pasta moldeadora en caja", "Intimate wash + boxed styling paste", "私密清洁 + 盒装造型发泥",
  ]],
  ["ducha-intima-y-patillera-amarilla", "#FFD300", [
    "Ducha íntima + patillera amarilla", "Intimate wash + yellow trimmer", "私密清洁 + 黄色修边器",
  ]],
  ["ducha-intima-y-patillera-plateada", "#585E65", [
    "Ducha íntima + patillera plateada", "Intimate wash + silver trimmer", "私密清洁 + 银色修边器",
  ]],
  ["ducha-intima-y-pomada", "#A4D800", [
    "Ducha íntima + pomada en envase", "Intimate wash + pomade in tin", "私密清洁 + 罐装发油",
  ]],
  ["ducha-intima-y-pomada-en-caja", "#A4D800", [
    "Ducha íntima + pomada en caja", "Intimate wash + boxed pomade", "私密清洁 + 盒装发油",
  ]],
  ["ducha-intima-y-shampoo-carbon", "#A4D800", [
    "Ducha íntima + shampoo carbón activo", "Intimate wash + activated charcoal shampoo", "私密清洁 + 活性炭洗发水",
  ]],
  ["ducha-intima-y-shampoo-proteccion", "#E52C3B", [
    "Ducha íntima + shampoo protección capilar", "Intimate wash + hair protection shampoo", "私密清洁 + 护发洗发水",
  ]],
  ["shampoo-y-minoxidil-12-5", "#E52C3B", [
    "Shampoo protección capilar + tónico minoxidil 12.5%",
    "Hair protection shampoo + 12.5% minoxidil tonic",
    "护发洗发水 + 12.5% 米诺地尔护理液",
  ]],
].map(([id, accent, names, descriptions = []]) => {
  const [es, en, zh] = names.map((name, index) => {
    const description = descriptions[index] || name;
    return { name, summary: description, description };
  });
  return {
    ...es,
    en,
    zh,
    id,
    accent,
    category: "combos",
    consultationOnly: true,
    image: studioCover(id),
  };
});
