import { productBySlug } from "@/data/products";
import { homeBuildPrice, marketBuildPrice, productUnitPrice, type ItemRef } from "@/lib/pricing";
import { standScene } from "@/data/stand-renders";
import type { CartItem, CartView } from "@/components/cart/CartProvider";

/**
 * Ссылки корзины (заказчик, 11.12):
 *  • «Изменить» — у позиции хранится ссылка на товар/конструктор с её настройками (?s=…),
 *    оттуда сохраняем изменения на место старой позиции (?edit=ключ);
 *  • «Поделиться корзиной» — вся корзина в ссылке /cart?c=…; цены у получателя пересчитываются заново.
 */

/** Объект → строка для ссылки (base64url от JSON, кириллица не ломается) */
export function packState(o: unknown): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unpackState(s: string | null | undefined): unknown {
  if (!s) return null;
  try {
    return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))));
  } catch {
    return null;
  }
}

/** ?s=… текущей страницы как объект */
export function urlState(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  const v = unpackState(new URLSearchParams(window.location.search).get("s"));
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** Ключ позиции, которую сейчас редактируют (пришли из корзины по «Изменить») */
export function editKeyFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("edit");
}

/** Изменения сохранили — убираем ?edit из адреса, следующие «В корзину» уже добавляют новую позицию */
export function dropEditParam() {
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("edit");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  } catch {
    /* старый браузер — не страшно */
  }
}

/** Ссылка «Изменить» для позиции корзины */
export function editHref(item: Pick<CartItem, "edit" | "key">): string | null {
  if (!localPath(item.edit)) return null;
  return `${item.edit}${item.edit.includes("?") ? "&" : "?"}edit=${encodeURIComponent(item.key)}`;
}

/* ---------------- корзина в ссылке ---------------- */

type Packed = { k: string; n: string; q: number; d?: string[]; r?: ItemRef; i?: string; v?: CartView; a?: CartItem["art"]; s?: string; e?: string; t?: CartItem["attrs"] };

export function encodeCart(items: CartItem[]): string {
  const list: Packed[] = items.map((i) => ({
    k: i.key,
    n: i.name,
    q: i.qty,
    ...(i.details?.length ? { d: i.details } : {}),
    ...(i.ref ? { r: i.ref } : {}),
    ...(i.image ? { i: i.image } : {}),
    ...(i.view ? { v: i.view } : i.art ? { a: i.art } : {}),
    ...(i.slug ? { s: i.slug } : {}),
    ...(i.edit ? { e: i.edit } : {}),
    ...(i.attrs ? { t: i.attrs } : {}),
  }));
  return packState(list);
}

/** Цена позиции заново, по тем же правилам, что у сервера. null — такую позицию заказать нельзя */
export function priceOfRef(ref: ItemRef): number | null {
  try {
    if (ref.kind === "home") return homeBuildPrice(ref);
    if (ref.kind === "market") return marketBuildPrice(ref);
    const p = productBySlug(ref.slug);
    return p ? productUnitPrice(p, ref) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown, max = 300): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const localPath = (v: unknown): v is string => str(v, 300) && v.startsWith("/") && !v.startsWith("//");

function okRef(r: unknown): ItemRef | null {
  if (!r || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  const strs = (a: unknown) => Array.isArray(a) && a.length <= 12 && a.every((x) => str(x, 60));
  if (o.kind === "product" && str(o.slug, 120))
    return { kind: "product", slug: o.slug, ...(str(o.option, 60) ? { option: o.option } : {}), ...(o.logo === true ? { logo: true } : {}), ...(str(o.extra, 20) ? { extra: o.extra } : {}) };
  if (o.kind === "home" && str(o.podium, 60) && strs(o.legs))
    return { kind: "home", podium: o.podium, legs: o.legs as string[], extra: str(o.extra, 60) ? o.extra : null, ...(o.logo === true ? { logo: true } : {}) };
  if (o.kind === "market" && str(o.base, 60) && strs(o.podiums))
    return { kind: "market", base: o.base, podiums: o.podiums as string[], crown: o.crown === true };
  return null;
}

/** Цвета и вариант позиции (для автоакций) — только короткие строки */
function okAttrs(v: unknown): CartItem["attrs"] | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const colors = Array.isArray(o.colors) ? o.colors.filter((c): c is string => str(c, 40)).slice(0, 24) : undefined;
  const variant = str(o.variant, 60) ? o.variant : undefined;
  return colors || variant ? { ...(colors ? { colors } : {}), ...(variant ? { variant } : {}) } : undefined;
}

/** Картинка позиции в цветах — только если её получится нарисовать; иначе покажем фото товара */
function okView(v: unknown): CartView | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const colors = o.colors && typeof o.colors === "object" ? (o.colors as Record<string, unknown>) : null;
  try {
    if (o.kind === "layers")
      // только картинки с нашего сайта
      return Array.isArray(o.layers) && o.layers.length > 0 && o.layers.length <= 12 && o.layers.every((l) => l && localPath(l.src) && str(l.color, 60)) ? (v as CartView) : undefined;
    if (o.kind === "home")
      return str(o.podium, 60) && str(o.leg, 60) && colors && Object.values(colors).every((c) => str(c, 60)) ? (v as CartView) : undefined;
    if (o.kind === "market" && str(o.base, 60) && Array.isArray(o.slots) && colors && Array.isArray(colors.slots)) {
      const { kind: _k, ...input } = v as Extract<CartView, { kind: "market" }>;
      standScene(input); // бросит, если сборку не нарисовать
      return v as CartView;
    }
  } catch {
    /* не рисуем */
  }
  return undefined;
}

/**
 * Корзина из ссылки. Цены не берём из ссылки — считаем сами;
 * позиции, которые сейчас не заказать (сняли с продажи, сменились детали), пропускаем.
 */
export function decodeCart(s: string | null | undefined): { items: CartItem[]; skipped: number } {
  const raw = unpackState(s);
  if (!Array.isArray(raw)) return { items: [], skipped: 0 };
  const items: CartItem[] = [];
  let skipped = 0;
  for (const x of raw.slice(0, 50)) {
    const o = (x ?? {}) as Record<string, unknown>;
    const ref = okRef(o.r) ?? (str(o.s, 120) ? ({ kind: "product", slug: o.s } as ItemRef) : null);
    const price = ref ? priceOfRef(ref) : null;
    if (!ref || price === null || !str(o.k, 600) || !str(o.n, 200)) {
      skipped++;
      continue;
    }
    const qty = typeof o.q === "number" && Number.isInteger(o.q) && o.q > 0 ? Math.min(o.q, 99) : 1;
    const details = Array.isArray(o.d) ? o.d.filter((d): d is string => str(d, 300)).slice(0, 40) : undefined;
    const view = okView(o.v);
    const prev = items.find((i) => i.key === o.k);
    if (prev) {
      prev.qty = Math.min(prev.qty + qty, 99);
      continue;
    }
    items.push({
      key: o.k,
      name: o.n,
      price,
      qty,
      ...(details?.length ? { details } : {}),
      ref,
      ...(localPath(o.i) ? { image: o.i } : {}),
      ...(view ? { view } : o.a && typeof o.a === "object" ? { art: o.a as CartItem["art"] } : {}),
      ...(str(o.s, 120) ? { slug: o.s } : {}),
      ...(localPath(o.e) ? { edit: o.e } : {}),
      ...(okAttrs(o.t) ? { attrs: okAttrs(o.t) } : {}),
    });
  }
  return { items, skipped };
}
