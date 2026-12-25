import type { ItemRef } from "@/lib/pricing";
import { effectivePrice, productBySlug, promoActive } from "@/data/products";

/*
 * Автоакции (заказчик, 12.12): условия акций и наборов распространяются на корзину.
 * Если позиции в корзине — поштучно, из конструктора или из карточки — складываются в действующую акцию
 * или набор и так выходит дешевле, они «схлопываются»: цена становится акционной, разница — скидкой.
 * Пример: две стойки Париж (по 2500) → Па-Париж за 4000; 4 шкатулки по 450 → набор ×4 за 1600.
 *
 * То же самое считает сервер при заказе (api/orders), поэтому сумма в корзине и в оплате сходится.
 * Цены акций берутся из карточек акций и наборов: поменяли цену набора в каталоге — поменялась и автоакция.
 * Акция с датой (promoActive) работает, только пока идёт.
 */

/** Что ещё нужно знать о позиции для условий акции: цвета (без логотипа) и вариант (глазурь, стиль) */
export type ItemAttrs = { colors?: string[]; variant?: string };

type Line = { ref?: ItemRef; price: number; qty: number; attrs?: ItemAttrs; autoPromo?: string };
type Unit = { line: number; price: number; ref: ItemRef; attrs?: ItemAttrs };
type Match = (u: Unit) => boolean;
type Rule = {
  id: string;
  /** как называем в корзине */
  title: string;
  /** цена акции / набора */
  price: number;
  /** какие позиции нужны: по одной штуке на каждое место */
  slots: Match[];
  /** доп. условие на всю группу (цвета, одна глазурь) */
  check?: (units: Unit[]) => boolean;
};

/* ---------- кто есть кто ---------- */

const prod = (u: Unit, ...slugs: string[]) => u.ref.kind === "product" && slugs.includes(u.ref.slug) && !u.ref.logo;
const opt = (u: Unit) => (u.ref.kind === "product" ? u.ref.option : undefined);

/** Стойка Париж: 3 × Маркиза-21 на ножках Париж, без короны — из конструктора или готовая */
const isParis: Match = (u) =>
  prod(u, "stand-paris-marquise") ||
  (u.ref.kind === "market" && u.ref.base === "paris" && !u.ref.crown && u.ref.podiums.length === 3 && u.ref.podiums.every((p) => p === "marquise-21"));

/** Столик BonBon на ножке Souffle (без допов) */
const isBonTable: Match = (u) =>
  (prod(u, "bonbon-stand") && !(u.ref.kind === "product" && u.ref.extra)) ||
  (u.ref.kind === "home" && u.ref.podium === "bonbon" && u.ref.legs.length === 1 && u.ref.legs[0] === "souffle" && !u.ref.extra && !u.ref.logo);

/** Fleur на ножке Muff: с вкладышем x (или без вкладыша, если x = null) */
const isFleurMuff =
  (x: string | null): Match =>
  (u) =>
    (u.ref.kind === "product" && u.ref.slug === "fleur-stand" && !u.ref.logo && (u.ref.extra ?? null) === x) ||
    (u.ref.kind === "home" && u.ref.podium === "fleur" && u.ref.legs.length === 1 && u.ref.legs[0] === "muff" && (u.ref.extra ?? null) === x && !u.ref.logo);

const isSlug =
  (...slugs: string[]): Match =>
  (u) =>
    prod(u, ...slugs);
const isSlugOpt =
  (slug: string, option: string): Match =>
  (u) =>
    prod(u, slug) && opt(u) === option;

/* ---------- условия на группу ---------- */

const colorsOf = (units: Unit[]) => {
  const all = units.map((u) => u.attrs?.colors);
  if (all.some((c) => !c || !c.length)) return null; // цвета неизвестны — не рискуем
  return new Set(all.flat() as string[]);
};
/** до N цветов на весь набор (логотип не считается) */
const maxColors = (n: number) => (units: Unit[]) => {
  const c = colorsOf(units);
  return !!c && c.size <= n;
};
/** все цвета — из акционных */
const onlyColors = (allowed: string[] | undefined) => (units: Unit[]) => {
  const c = colorsOf(units);
  return !!c && (!allowed?.length || [...c].every((x) => allowed.includes(x)));
};
/** одна глазурь / расцветка на весь набор */
const sameVariant = (units: Unit[]) => !!units[0]?.attrs?.variant && units.every((u) => u.attrs?.variant === units[0].attrs!.variant);

/* ---------- правила ---------- */

const times = (n: number, m: Match) => Array.from({ length: n }, () => m);

function rules(): Rule[] {
  const out: Rule[] = [];
  /** акционная карточка (только пока акция идёт) */
  const promo = (slug: string, slots: Match[], check?: Rule["check"], id = slug) => {
    const p = productBySlug(slug);
    if (!p || !promoActive(p)) return;
    const price = effectivePrice(p);
    if (price !== null) out.push({ id, title: p.name, price, slots, check });
  };
  /** обычный набор (цена — из карточки набора или его варианта) */
  const set = (slug: string, slots: Match[], option?: string, check?: Rule["check"]) => {
    const p = productBySlug(slug);
    if (!p) return;
    const o = option ? p.options?.find((x) => x.id === option) : undefined;
    if (option && !o) return;
    const price = o?.price ?? effectivePrice(p);
    if (price === null || price === undefined) return;
    out.push({ id: option ? `${slug}:${option}` : slug, title: o ? `${p.name} ${o.label}` : p.name, price, slots, check });
  };

  // Стойки Париж и столик BonBon — до 3 цветов на весь набор
  promo("promo-marseillaise", [isParis, isParis, isBonTable], maxColors(3));
  promo("promo-pa-paris", [isParis, isParis], maxColors(3));
  promo("promo-bon-paris", [isParis, isBonTable], maxColors(3));

  // Fleur на Muff со вкладышем — в акционных цветах; вкладыш может лежать и отдельной позицией
  for (const [slug, x] of [["fleur-nuts", "nuts"], ["fleur-moti", "honey"]] as const) {
    const allowed = productBySlug(slug)?.allowedColors;
    promo(slug, [isFleurMuff(x)], onlyColors(allowed));
    promo(slug, [isFleurMuff(null), isSlug(`extra-${x}`)], onlyColors(allowed), `${slug}:pair`);
  }

  // Шкатулки Cachette: любые 4 / 8 / 12
  const cachette = isSlug("cachette-baguette", "cachette-cafe", "cachette-columns", "cachette-circus");
  for (const n of [12, 8, 4]) set(`cachette-set-${n}`, times(n, cachette));

  // Minies: любые 3 / 6 / 12
  for (const n of [12, 6, 3]) set("minies-set", times(n, isSlug("minies")), `set${n}`);

  // Penny и Penny с логотипом: 3 одного размера или пирамидка 14 + 16 + 18
  for (const [single, setSlug] of [["penny", "penny-set"], ["penny-logo", "penny-logo-set"]] as const) {
    for (const s of ["14", "16", "18"]) set(setSlug, times(3, isSlugOpt(single, s)), `set${s}`);
    set(setSlug, [isSlugOpt(single, "14"), isSlugOpt(single, "16"), isSlugOpt(single, "18")], "combo");
  }

  // Брелоки с козочкой (25.12): любые два — 1 399 ₽
  promo("keychain-goat-pair", times(2, isSlug("keychain-dorogo", "keychain-koza")));

  // Waffle × 3 — одной глазури
  for (const t of ["round", "tall", "square"]) set(`waffle-${t}-set`, times(3, isSlug(`waffle-${t}`)), undefined, sameVariant);

  return out;
}

/* ---------- подбор ---------- */

/** Лучшая группа под правило из свободных штук: где экономия больше. null — не собирается */
function bestGroup(rule: Rule, units: Unit[], free: boolean[]): number[] | null {
  if (!rule.check) {
    // без доп. условий: на каждое место — самая дорогая подходящая свободная штука
    const taken = new Set<number>();
    for (const slot of rule.slots) {
      let pick = -1;
      units.forEach((u, k) => {
        if (free[k] && !taken.has(k) && slot(u) && (pick < 0 || u.price > units[pick].price)) pick = k;
      });
      if (pick < 0) return null;
      taken.add(pick);
    }
    return [...taken];
  }
  // с условием (цвета, глазурь): перебор, штуки из одной строки корзины считаем одинаковыми
  let best: number[] | null = null;
  let bestSum = -1;
  let steps = 0;
  const chosen: number[] = [];
  const walk = (s: number) => {
    if (++steps > 20000) return;
    if (s === rule.slots.length) {
      const group = chosen.map((k) => units[k]);
      const sum = group.reduce((a, u) => a + u.price, 0);
      if (sum > bestSum && rule.check!(group)) {
        best = [...chosen];
        bestSum = sum;
      }
      return;
    }
    const seenLines = new Set<number>();
    units.forEach((u, k) => {
      if (!free[k] || chosen.includes(k) || !rule.slots[s](u) || seenLines.has(u.line)) return;
      seenLines.add(u.line);
      chosen.push(k);
      walk(s + 1);
      chosen.pop();
    });
  };
  walk(0);
  return best;
}

export type AppliedPromo = { id: string; title: string; saving: number };

/**
 * Применить автоакции: возвращает позиции с уменьшенной ценой (строки с несколькими штуками делятся),
 * общую скидку и список сработавших акций. Порядок: сначала акция с самой большой экономией.
 */
export function applyAutoPromos<T extends Line>(items: T[]): { items: T[]; discount: number; applied: AppliedPromo[] } {
  const units: Unit[] = [];
  items.forEach((i, line) => {
    if (!i.ref || i.autoPromo) return;
    for (let q = 0; q < Math.min(i.qty, 100); q++) units.push({ line, price: i.price, ref: i.ref, attrs: i.attrs });
  });
  if (units.length < 1) return { items, discount: 0, applied: [] };

  const all = rules();
  const free = units.map(() => true);
  const newPrice = units.map((u) => u.price);
  const tag: (string | undefined)[] = units.map(() => undefined);
  const applied: AppliedPromo[] = [];

  for (let guard = 0; guard < 100; guard++) {
    let pick: { rule: Rule; group: number[]; saving: number } | null = null;
    for (const rule of all) {
      const group = bestGroup(rule, units, free);
      if (!group) continue;
      const saving = group.reduce((a, k) => a + units[k].price, 0) - rule.price;
      if (saving > 0 && (!pick || saving > pick.saving)) pick = { rule, group, saving };
    }
    if (!pick) break;
    // скидку делим поровну между штуками набора (остаток — на первую)
    const each = Math.floor(pick.saving / pick.group.length);
    pick.group.forEach((k, n) => {
      free[k] = false;
      newPrice[k] = units[k].price - each - (n === 0 ? pick!.saving - each * pick!.group.length : 0);
      tag[k] = pick!.rule.title;
    });
    applied.push({ id: pick.rule.id, title: pick.rule.title, saving: pick.saving });
  }
  if (!applied.length) return { items, discount: 0, applied };

  // собираем строки обратно: штуки одной строки с одинаковой ценой — вместе
  const out: T[] = [];
  items.forEach((i, line) => {
    const mine = units.map((u, k) => ({ u, k })).filter((x) => x.u.line === line);
    if (!mine.length) return void out.push(i);
    const groups = new Map<string, { price: number; tag?: string; qty: number }>();
    for (const { k } of mine) {
      const key = `${newPrice[k]}|${tag[k] ?? ""}`;
      const g = groups.get(key) ?? { price: newPrice[k], tag: tag[k], qty: 0 };
      g.qty++;
      groups.set(key, g);
    }
    for (const g of groups.values()) out.push({ ...i, qty: g.qty, price: g.price, ...(g.tag ? { autoPromo: g.tag } : {}) });
  });
  return { items: out, discount: applied.reduce((a, p) => a + p.saving, 0), applied };
}

/* ---------- цвета позиции корзины (для старых позиций без attrs) ---------- */

type ViewLike =
  | { kind: "market"; colors: { legs: string; slots: string[]; crown?: { post: string; cap1: string; cap2: string } | null; diadem?: { l: string; r: string } | null } }
  | { kind: "home"; colors: Record<string, string> }
  | { kind: "layers"; layers: { color: string }[] };

/** Цвета изделия по его картинке в корзине (логотип не считаем) */
export function colorsFromView(view: ViewLike | undefined): string[] | undefined {
  if (!view) return undefined;
  if (view.kind === "market") {
    const c = view.colors;
    return [...new Set([c.legs, ...c.slots, ...(c.crown ? [c.crown.post, c.crown.cap1, c.crown.cap2] : []), ...(c.diadem ? [c.diadem.l, c.diadem.r] : [])].filter(Boolean))];
  }
  if (view.kind === "home") return [...new Set(Object.entries(view.colors).filter(([k, v]) => !k.startsWith("logo") && v).map(([, v]) => v))];
  return [...new Set(view.layers.map((l) => l.color).filter(Boolean))];
}
