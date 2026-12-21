/**
 * Упаковка заказа в коробки и примерная доставка Ozon / WB.
 * Работает и в браузере, и на сервере. Цифры берутся из src/data/shipping.ts (позже — из админки).
 */
import { boxes as defaultBoxes, kindPhysics, marketPodiumPhysics, partPhysics, productPhysics, productWeights, zones, type Box, type DeliveryZone, type Physics, type Range } from "@/data/shipping";
import type { ItemRef } from "@/lib/pricing";
import { productBySlug, products } from "@/data/products";
import { crown, homeExtras, legs, marketBases, marketPodiums, podiums } from "@/data/parts";

/** Какая доля объёма детали «nests» реально занимает место (она лежит внутри другой) */
const NEST_FACTOR = 0.25;
/** Коробку заполняем не плотнее этого — нужна пузырчатая плёнка */
const FILL = 0.7;

export type PackItem = { ref?: ItemRef; kind?: string; qty: number };
/** Деталь с «именем» (key) — по нему ищется вместимость коробок */
export type Piece = Physics & { key: string };
/** Вместимость (админка → Доставка): сколько штук детали влезает в коробку. key → id коробки → штук; 0 — не влезает */
export type Capacity = Record<string, Record<string, number>>;
/** fill — насколько коробка заполнена (1 = 100 %) */
export type PackedBox = { box: Box; weight: number; volume: number; fill: number; items: string[] };
export type Packing = { boxes: PackedBox[]; weight: number };

const vol = (p: { length: number; width: number; height: number }) => p.length * p.width * p.height;
const dims = (p: { length: number; width: number; height: number }) => [p.length, p.width, p.height].sort((a, b) => b - a);
const fits = (p: Physics, b: Box) => {
  const a = dims(p);
  const c = dims(b);
  return a[0] <= c[0] && a[1] <= c[1] && a[2] <= c[2];
};

const part = (id: string, fallback: Physics): Piece => ({ ...(partPhysics[id] ?? fallback), key: id });
const marketPieces = (base: string, list: string[], withCrown: boolean): Piece[] => [
  part(base, kindPhysics.base),
  ...list.map((id) => part(id, marketPodiumPhysics)),
  ...(withCrown ? [part("crown", kindPhysics.decor)] : []),
];

/** Товар каталога, который на самом деле одна деталь конструктора (BonBon Podium, ножка Souffle, база Париж…) */
export function partOfProduct(slug: string): string | null {
  const m = /^(?:podium|leg|extra|base)-(.+)$/.exec(slug);
  return m && partPhysics[m[1]] ? m[1] : null;
}

/** Готовый товар — по деталям (сборки столиков и стоек); null — товар едет одним изделием */
function productParts(slug: string): Piece[] | null {
  const p = productBySlug(slug);
  if (!p) return null;
  const solo = partOfProduct(slug);
  if (solo) return [part(solo, kindPhysics.part)];
  if (p.marketPreset) return marketPieces(p.marketPreset.base, p.marketPreset.podiums, p.marketPreset.crown);
  const art = p.art;
  if (p.series === "modular" && p.kind !== "part" && art?.type === "table" && partPhysics[art.podium]) {
    return [art.podium, ...art.legs, ...(art.extra ? [art.extra] : [])].map((id) => part(id, kindPhysics.part));
  }
  return null;
}

/** Из чего физически состоит позиция корзины */
export function piecesOf(item: PackItem): Piece[] {
  const ref = item.ref;
  let one: Piece[] = [];
  if (ref?.kind === "home") {
    one = [ref.podium, ...ref.legs, ...(ref.extra ? [ref.extra] : [])].map((id) => part(id, kindPhysics.part));
  } else if (ref?.kind === "market") {
    one = marketPieces(ref.base, ref.podiums, !!ref.crown);
  } else if (ref?.kind === "product") {
    const parts = productParts(ref.slug);
    if (parts) one = parts;
    else {
      const base = productPhysics[ref.slug] ?? kindPhysics[item.kind ?? ""] ?? kindPhysics.set;
      const grams = (ref.option && productWeights[`${ref.slug}:${ref.option}`]) || productWeights[ref.slug];
      one = [{ ...(grams ? { ...base, weight: grams } : base), key: ref.option ? `${ref.slug}:${ref.option}` : ref.slug }];
    }
  } else {
    one = [{ ...(kindPhysics[item.kind ?? ""] ?? kindPhysics.set), key: item.kind ?? "set" }];
  }
  return Array.from({ length: Math.max(1, item.qty) }, () => one).flat();
}

/**
 * Доля коробки, которую занимает деталь.
 * Есть вместимость из админки («в эту коробку влезает N штук») — 1/N; 0 — не влезает.
 * Нет — прикидка по объёму: деталь должна влезть по размерам, коробку заполняем до 70 %, ножки и вкладыши — ¼ объёма.
 */
export function shareOf(p: Piece, b: Box, cap: Capacity = {}): number {
  const n = cap[p.key]?.[b.id] ?? cap[p.key.split(":")[0]]?.[b.id];
  if (n !== undefined) return n > 0 ? 1 / n : Infinity;
  if (!fits(p, b)) return Infinity;
  return (vol(p) * (p.nests ? NEST_FACTOR : 1)) / (vol(b) * FILL);
}

const FULL = 1 + 1e-6;

/** Подбор коробок для набора деталей (используется и в «Проверке упаковки» в админке) */
export function packPieces(pieces: Piece[], list: Box[] = defaultBoxes, cap: Capacity = {}): Packing {
  // коробки «только вручную» (manual) сайт сам не подбирает
  const sorted = list.filter((b) => !b.manual).sort((a, b) => vol(a) - vol(b));
  const fillOf = (ps: Piece[], b: Box) => ps.reduce((s, p) => s + shareOf(p, b, cap), 0);
  const weightOf = (ps: Piece[]) => ps.reduce((s, p) => s + p.weight, 0);
  const smallest = (ps: Piece[]) => sorted.find((b) => fillOf(ps, b) <= FULL && weightOf(ps) <= b.maxWeight);
  const packed = (b: Box, ps: Piece[]): PackedBox => ({ box: b, weight: weightOf(ps), volume: ps.reduce((s, p) => s + vol(p), 0), fill: fillOf(ps, b), items: ps.map((p) => p.key) });

  const result: PackedBox[] = [];
  let rest = [...pieces];
  while (rest.length) {
    // всё влезает в одну — самая маленькая подходящая
    const single = smallest(rest);
    if (single) {
      result.push(packed(single, rest));
      break;
    }
    // не влезает — берём коробку, куда влезет больше всего (по доле места), набиваем её и продолжаем с остатком
    let best: { box: Box; inBox: Piece[]; left: Piece[]; vol: number } | null = null;
    for (const b of sorted) {
      const order = [...rest].sort((x, y) => shareOf(y, b, cap) - shareOf(x, b, cap));
      const inBox: Piece[] = [];
      const left: Piece[] = [];
      let f = 0;
      let w = 0;
      for (const p of order) {
        const sh = shareOf(p, b, cap);
        if (f + sh <= FULL && w + p.weight <= b.maxWeight) {
          inBox.push(p);
          f += sh;
          w += p.weight;
        } else left.push(p);
      }
      // лучшая — та, куда уходит больше всего (по объёму деталей): так коробок выходит меньше
      const packedVol = inBox.reduce((sum, p) => sum + vol(p), 0);
      if (inBox.length && (!best || packedVol > best.vol + 1e-9)) best = { box: b, inBox, left, vol: packedVol };
    }
    if (!best) {
      // деталь не влезает ни в одну коробку — отдельная упаковка, такое надо считать вручную
      const p = rest.shift()!;
      result.push({ box: { id: "custom", name: "Нестандартная упаковка", length: p.length + 4, width: p.width + 4, height: p.height + 4, maxWeight: 30000 }, weight: p.weight, volume: vol(p), fill: 1, items: [p.key] });
      continue;
    }
    result.push(packed(smallest(best.inBox) ?? best.box, best.inBox));
    rest = best.left;
  }
  // вес коробки и наполнителя ≈ 10% + 150 г
  for (const r of result) r.weight = Math.round(r.weight * 1.1 + 150);
  return { boxes: result, weight: result.reduce((s, b) => s + b.weight, 0) };
}

/**
 * Подбор коробок для корзины: самая маленькая, куда влезает весь заказ; не влезает — несколько.
 * Админ потом может поменять коробку в заказе.
 */
export function pack(items: PackItem[], list: Box[] = defaultBoxes, cap: Capacity = {}): Packing {
  return packPieces(items.flatMap(piecesOf), list, cap);
}

/* ---------- строки таблицы вместимости (админка) ---------- */

export type CapacityRow = { key: string; title: string; group: string; piece: Piece };

/** Всё, что может лежать в коробке: детали конструктора и товары, которые едут одним изделием */
export function capacityRows(): CapacityRow[] {
  const rows: CapacityRow[] = [];
  const add = (key: string, title: string, group: string, ph: Physics) => rows.push({ key, title, group, piece: { ...ph, key } });
  for (const p of podiums) add(p.id, `Подиум ${p.name}`, "Sloyka Podium: детали", partPhysics[p.id] ?? kindPhysics.part);
  for (const l of legs) add(l.id, `Ножка ${l.name}`, "Sloyka Podium: детали", partPhysics[l.id] ?? kindPhysics.part);
  for (const e of homeExtras) if (partPhysics[e.id]) add(e.id, e.name, "Sloyka Podium: детали", partPhysics[e.id]);
  if (partPhysics.attico) add("attico", "Attico", "Sloyka Podium: детали", partPhysics.attico);
  for (const b of marketBases) add(b.id, `Ножки ${b.name}`, "Sloyka Market: детали", partPhysics[b.id] ?? kindPhysics.base);
  for (const p of marketPodiums) add(p.id, p.name, "Sloyka Market: детали", partPhysics[p.id] ?? marketPodiumPhysics);
  add("crown", crown.name, "Sloyka Market: детали", partPhysics.crown);
  const seen = new Set(rows.map((r) => r.key));
  for (const p of products) {
    if (productParts(p.slug)) continue; // считается по деталям
    const base = productPhysics[p.slug] ?? kindPhysics[p.kind] ?? kindPhysics.set;
    const group = `Товары: ${p.line === "podium" ? "Sloyka Podium" : p.line === "market" ? "Sloyka Market" : p.line === "home" ? "Sloyka Home" : p.line === "topper" ? "Sloyka Topper" : "Sloyka Wish"}`;
    if (!seen.has(p.slug)) {
      add(p.slug, p.name + (p.options?.length ? " (все варианты)" : ""), group, { ...base, weight: productWeights[p.slug] ?? base.weight });
      seen.add(p.slug);
    }
    // отдельные строки — для вариантов с разным весом (размеры Muffin, Marble и т. п.)
    for (const o of p.options ?? []) {
      const k = `${p.slug}:${o.id}`;
      if (productWeights[k] === undefined || seen.has(k)) continue;
      add(k, `${p.name} · ${o.label}`, group, { ...base, weight: productWeights[k] });
      seen.add(k);
    }
  }
  return rows;
}

export function zoneFor(city: string, list: DeliveryZone[] = zones): DeliveryZone {
  const c = city.trim().toLowerCase().replace(/^г\.?\s*/, "");
  return list.find((z) => z.match.some((m) => c.startsWith(m) || c.includes(` ${m}`) || c.includes(m))) ?? list[list.length - 1];
}

/** Вилка Ozon / WB: сумма по коробкам */
export function marketplaceRange(service: "ozon" | "wb", city: string, packing: Packing, list?: DeliveryZone[]): { min: number; max: number; days: Range; zone: string } {
  const zone = zoneFor(city, list);
  const table = zone[service];
  let min = 0;
  let max = 0;
  for (const b of packing.boxes) {
    const r = table[b.box.id] ?? table.L;
    min += r[0];
    max += r[1];
  }
  return { min, max, days: zone.days, zone: zone.title };
}
