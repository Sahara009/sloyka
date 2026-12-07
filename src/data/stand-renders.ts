/*
 * Рендеры стоек Sloyka Market (заказчик, пересняты 06.12 с новой камеры): каждая деталь отдельно, одна камера (изометрия, без перспективы).
 * Сайт собирает стойку сам: ставит подиумы на ступени ножек по сантиметрам и перекрашивает каждую деталь.
 * Файлы: public/products/stand/<деталь>.webp (каждая деталь приведена к белому и осветлена — материал в рендере серый,
 *   обрезаны по силуэту, уменьшены в 0.6 раза).
 * parts — где деталь лежала в исходном кадре 2500×1500: [x, y, ширина, высота] в px кадра.
 * U, V, Z — куда смещается картинка на 1 см: вдоль подиума (вправо), вглубь (назад), вверх.
 *   Посчитаны по самим рендерам: расстояние между боковинами 25/20 см, шаг полос навеса, высота боковин.
 * Q — точка кадра для ножек: середина по ширине, передний край, уровень стола.
 * Подиум стоит на ступени: задний край — по заднему краю ступени (ступень 7 см), низ — на высоте этажа;
 * Маркиза свисает на 3 см ниже этажа (drop). Приставной — на столе перед стойкой.
 * Ножки под подиумы 21 см — отдельные рендеры (-21): боковины ближе к центру.
 * Корона: навес, крючки и таблички в исходном кадре стояли на уровне низа стоек — подняты на высоту стоек (25,33 см).
 */
type XY = [number, number];
export const SR = { U: [16.4, 5.7] as XY, V: [18.72, -4.99] as XY, Z: [0.0, -23.71] as XY };
export const STEP_CM = 7;

export const srParts: Record<string, [number, number, number, number]> = {
  "crown-frame-1": [1147, 379, 278, 240],
  "crown-frame-2": [1125, 377, 321, 227],
  "crown-hooks": [1155, 248, 286, 213],
  "crown-plate-1": [1146, 375, 286, 247],
  "crown-plate-2": [1126, 376, 326, 228],
  "crown-plate-3": [1149, 361, 284, 250],
  "crown-post": [1020, 199, 537, 778],
  "crown-post-l": [1020, 199, 537, 778],
  "crown-post-r": [1474, 348, 57, 613],
  "crown-s1": [1023, 115, 153, 189],
  "crown-s2": [1100, 141, 152, 190],
  "crown-s3": [1176, 168, 153, 190],
  "crown-s4": [1252, 195, 153, 189],
  "crown-s5": [1329, 221, 153, 190],
  "crown-s6": [1405, 248, 153, 190],
  "diadem-chains-l": [1137, 391, 208, 466],
  "diadem-chains-r": [1338, 461, 208, 466],
  "diadem-pusety-l": [1154, 479, 175, 368],
  "diadem-pusety-r": [1355, 549, 175, 368],
  "legs-babylon-l": [881, 502, 406, 622],
  "legs-babylon-l-21": [922, 516, 406, 622],
  "legs-babylon-r": [1290, 644, 406, 623],
  "legs-babylon-r-21": [1249, 630, 406, 623],
  "legs-florence-l": [947, 602, 274, 421],
  "legs-florence-l-21": [988, 617, 274, 421],
  "legs-florence-r": [1356, 745, 274, 421],
  "legs-florence-r-21": [1315, 731, 274, 421],
  "legs-paris-l": [881, 561, 406, 504],
  "legs-paris-l-21": [922, 575, 406, 504],
  "legs-paris-r": [1290, 704, 406, 503],
  "legs-paris-r-21": [1249, 689, 406, 504],
  "logo-paris-l": [1080, 761, 157, 199],
  "logo-paris-l-21": [1121, 776, 157, 199],
  "logo-paris-r": [1489, 904, 157, 199],
  "logo-paris-r-21": [1448, 890, 157, 199],
  "podium-agora": [1018, 698, 541, 375],
  "podium-amphitheatre": [1015, 685, 547, 401],
  "podium-amphitheatre-12": [1015, 685, 547, 401],
  "podium-amphitheatre-6": [1015, 685, 547, 401],
  "podium-cascade-1": [1004, 754, 569, 257],
  "podium-cascade-2": [1004, 748, 569, 275],
  "podium-cascade-3": [1004, 740, 569, 296],
  "podium-diadem": [1018, 776, 541, 214],
  "podium-loge-1": [1018, 776, 541, 214],
  "podium-loge-2": [1018, 776, 541, 214],
  "podium-loge-3": [1018, 776, 541, 214],
  "podium-marquise-21": [1045, 764, 484, 231],
  "podium-marquise-25": [1010, 752, 553, 254],
  "podium-marseille-21": [1045, 797, 489, 171],
  "podium-marseille-25": [1011, 785, 557, 195],
  "podium-patio-1": [1015, 786, 547, 222],
  "podium-patio-2": [1015, 774, 547, 222],
  "podium-patio-3": [1015, 774, 547, 222],
  "podium-tribune-2": [1016, 680, 544, 405],
  "podium-tribune-3": [1016, 680, 544, 405],
};
export const srSrc = (name: string) => `/products/stand/${name}.webp`;

export const srBases: Record<string, { Q: XY; floors: number[]; logo?: boolean }> = {
  babylon: { Q: [1089.9, 1193.5], floors: [7.5, 14.5, 21.5] },
  paris: { Q: [1089.9, 1134.5], floors: [5.5, 11, 16.5], logo: true },
  florence: { Q: [1155.9, 1093.5], floors: [7.5, 14.5] },
};

/** Габариты по матрице (глубина D, высота H, см) и свес вниз под этаж */
export const srPodiums: Record<string, { D: number; H: number; drop: number }> = {
  "cascade-1": { D: 8.5, H: 3, drop: 0 },
  "cascade-2": { D: 8.5, H: 3.8, drop: 0 },
  "cascade-3": { D: 8.5, H: 4.7, drop: 0 },
  "tribune-2": { D: 7, H: 9.5, drop: 0 },
  "tribune-3": { D: 7, H: 9.5, drop: 0 },
  "amphitheatre": { D: 7, H: 9.5, drop: 0 },
  "amphitheatre-6": { D: 7, H: 9.5, drop: 0 },
  "amphitheatre-12": { D: 7, H: 9.5, drop: 0 },
  "agora": { D: 7, H: 8.3, drop: 0 }, // по рендеру (07.12): с 9,5 Агора «парила»
  "diadem": { D: 7, H: 1.5, drop: 0 },
  "marseille-21": { D: 8, H: 0.5, drop: 0 },
  "marseille-25": { D: 8, H: 0.5, drop: 0 },
  "marquise-21": { D: 7.5, H: 3.5, drop: 3 },
  "marquise-25": { D: 7.5, H: 3.5, drop: 3 },
  "loge-1": { D: 7, H: 1.5, drop: 0 },
  "loge-2": { D: 7, H: 1.5, drop: 0 },
  "loge-3": { D: 7, H: 1.5, drop: 0 },
  "patio-1": { D: 7, H: 2, drop: 0 },
  "patio-2": { D: 7, H: 2, drop: 0 },
  "patio-3": { D: 7, H: 2, drop: 0 },
};
/** Корона: стойки с переходником встают на верхний этаж у задней стенки, шапка — сверху */
export const srCrown = { D: 6.49, H: 25.33 };

/** Корона (заказчик, 06.12): навес на двух стойках + либо табличка под логотип (3 вида, у 1 и 2 есть рамка), либо 4 крючка */
export type CrownKind = "plate-1" | "plate-2" | "plate-3" | "hooks";
export const crownKinds: { id: CrownKind; name: string; frame: boolean }[] = [
  { id: "plate-1", name: "Табличка 1 с рамкой", frame: true },
  { id: "plate-2", name: "Табличка 2 с рамкой", frame: true },
  { id: "plate-3", name: "Табличка 3", frame: false },
  { id: "hooks", name: "4 крючка", frame: false },
];

export type DiademInsert = "pusety" | "chains";
export const diademInserts: { id: DiademInsert; name: string }[] = [
  { id: "pusety", name: "для пусетов" },
  { id: "chains", name: "для цепочек" },
];

export type StandLayer = { key: string; src: string; color: string; x: number; y: number; w: number; h: number };
export type StandSceneInput = {
  base: string;
  /** сверху вниз: [верхний ярус, …, ярус 1, приставной]; null — пусто */
  slots: (string | null)[];
  colors: { legs: string; slots: string[]; logo?: string | null; crown?: { post: string; cap1: string; cap2: string; kind?: CrownKind; deco?: string; frame?: string } | null; diadem?: { l: string; r: string } | null };
  inserts?: { l: DiademInsert; r: DiademInsert };
};

const add = (a: XY, b: XY): XY => [a[0] + b[0], a[1] + b[1]];
const proj = (x: number, y: number, z: number): XY => [x * SR.U[0] + y * SR.V[0] + z * SR.Z[0], x * SR.U[1] + y * SR.V[1] + z * SR.Z[1]];
const center = (name: string): XY => {
  const [x, y, w, h] = srParts[name];
  return [x + w / 2, y + h / 2];
};

/** Сборка стойки: слои снизу вверх (что чем перекрывается) и общий кадр. Координаты — px исходного кадра */
export function standScene({ base, slots, colors, inserts }: StandSceneInput) {
  const b = srBases[base];
  const levels = b.floors.length;
  const out: StandLayer[] = [];
  const put = (key: string, name: string, color: string, d: XY) => {
    const [x, y, w, h] = srParts[name];
    out.push({ key, src: srSrc(name), color, x: x + d[0], y: y + d[1], w, h });
  };
  // узкие подиумы (21 см) — ножки с боковинами ближе к центру (свой рендер)
  const sfx = slots.some((id) => id?.endsWith("-21")) ? "-21" : "";
  const z: XY = [0, 0];
  const top = b.floors[levels - 1];
  const crownD = add(add(b.Q, proj(0, STEP_CM * levels - srCrown.D / 2, top + srCrown.H / 2)), [-center("crown-post")[0], -center("crown-post")[1]]);

  put("legs-l", `legs-${base}-l${sfx}`, colors.legs, z);
  // подложка Парижа только с наружной стороны — на задней ножке её не видно (заказчик, 07.12)
  // правая (передняя) боковина — под ярусами, чтобы штырьки не торчали поверх подиумов (заказчик, 11.11)
  put("legs-r", `legs-${base}-r${sfx}`, colors.legs, z);
  if (b.logo && colors.logo) put("logo-r", `logo-${base}-r${sfx}`, colors.logo, z);
  // корона: переходник надевается на обе боковины сверху, на него — верхний подиум; стойки сзади (заказчик, 11.11)
  if (colors.crown) put("crown", "crown-post-l", colors.crown.post, crownD);
  // ярусы: дальние (верхние) раньше, ближние позже
  for (let k = 0; k < levels; k++) {
    const id = slots[k];
    if (!id) continue;
    const p = srPodiums[id];
    const f = levels - 1 - k;
    const target = add(b.Q, proj(0, STEP_CM * (f + 1) - p.D / 2, b.floors[f] - p.drop + p.H / 2));
    const c = center(`podium-${id}`);
    const d: XY = [target[0] - c[0], target[1] - c[1]];
    const col = colors.slots[k] ?? colors.legs;
    put(`s${k}`, `podium-${id}`, col, d);
    if (id === "diadem") {
      // вставки красятся отдельно от подиума (заказчик, 11.11)
      put(`s${k}-l`, `diadem-${inserts?.l ?? "pusety"}-l`, colors.diadem?.l ?? col, d);
      put(`s${k}-r`, `diadem-${inserts?.r ?? "chains"}-r`, colors.diadem?.r ?? col, d);
    }
  }
  if (colors.crown) {
    put("crown-r", "crown-post-r", colors.crown.post, crownD);
    // каждая следующая полоса перекрывает предыдущую (видим их правые торцы)
    // крючки и табличка висят под навесом: рисуем их до навеса, чтобы верх уходил под него (заказчик, 07.12)
    const kind = colors.crown.kind ?? "plate-1";
    const deco = colors.crown.deco ?? colors.crown.cap2;
    if (kind === "hooks") put("hooks", "crown-hooks", deco, crownD);
    else {
      put("plate", `crown-${kind}`, deco, crownD);
      if (crownKinds.find((k) => k.id === kind)?.frame) put("frame", `crown-frame-${kind.slice(-1)}`, colors.crown.frame ?? colors.crown.cap1, crownD);
    }
    for (let i = 1; i <= 6; i++) put(`cap${i}`, `crown-s${i}`, i % 2 ? colors.crown.cap1 : colors.crown.cap2, crownD);
  }
  const extra = slots[levels];
  if (extra) {
    const p = srPodiums[extra];
    const target = add(b.Q, proj(0, -0.5 - p.D / 2, p.H / 2));
    const c = center(`podium-${extra}`);
    put(`s${levels}`, `podium-${extra}`, colors.slots[levels] ?? colors.legs, [target[0] - c[0], target[1] - c[1]]);
  }
  const box = {
    x: Math.min(...out.map((l) => l.x)),
    y: Math.min(...out.map((l) => l.y)),
    r: Math.max(...out.map((l) => l.x + l.w)),
    b: Math.max(...out.map((l) => l.y + l.h)),
  };
  return { layers: out, box: { x: box.x, y: box.y, w: box.r - box.x, h: box.b - box.y } };
}

/** Подиум Диадема отдельно (страница товара): подиум и две вставки, каждая в своём цвете (заказчик, 11.11) */
export function diademScene(colors: { podium: string; l: string; r: string }, inserts: { l: DiademInsert; r: DiademInsert }) {
  const layers: StandLayer[] = [
    ["s", "podium-diadem", colors.podium],
    ["l", `diadem-${inserts.l}-l`, colors.l],
    ["r", `diadem-${inserts.r}-r`, colors.r],
  ].map(([key, name, color]) => {
    const [x, y, w, h] = srParts[name];
    return { key, src: srSrc(name), color, x, y, w, h };
  });
  const bx = Math.min(...layers.map((l) => l.x));
  const by = Math.min(...layers.map((l) => l.y));
  const box = { x: bx, y: by, w: Math.max(...layers.map((l) => l.x + l.w)) - bx, h: Math.max(...layers.map((l) => l.y + l.h)) - by };
  return { layers, box };
}

/** Одиночный подиум Market (страница товара): деталь из рендеров стоек, перекрашенная в выбранный цвет (заказчик, 29.11) */
export function podiumSoloScene(slug: string, color: string) {
  const part = srParts[slug];
  if (!part) return null;
  const [x, y, w, h] = part;
  return { layers: [{ key: "p", src: srSrc(slug), color, x, y, w, h }] as StandLayer[], box: { x, y, w, h } };
}
