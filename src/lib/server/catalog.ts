import "server-only";
import type { Prisma } from "@prisma/client";
import { products as staticProducts, type Product } from "@/data/products";
import { db, hasDb } from "./db";

/*
 * Единая точка получения каталога.
 * CATALOG_SOURCE=db и подключённая база → товары из базы (их правят в админке).
 * Иначе → статичные данные из src/data/products.ts (как сейчас).
 */
const fromDb = hasDb && process.env.CATALOG_SOURCE === "db";

type Row = Prisma.ProductGetPayload<object>;

function toProduct(r: Row): Product {
  const extra = (r.extra ?? {}) as Pick<Product, "art" | "constructorPreset">;
  return {
    slug: r.slug,
    name: r.name,
    line: r.line as Product["line"],
    kind: r.kind as Product["kind"],
    price: r.price,
    short: r.short,
    description: r.description,
    specs: r.specs,
    image: r.image ?? undefined,
    gallery: r.gallery.length ? r.gallery : undefined,
    hit: r.hit,
    isNew: r.isNew,
    options: (r.options as Product["options"]) ?? undefined,
    variants: (r.variants as Product["variants"]) ?? undefined,
    colors: (r.colors as Product["colors"]) ?? undefined,
    logoAddon: r.logoAddon,
    art: extra.art,
    constructorPreset: extra.constructorPreset,
  };
}

/**
 * Правки из админки поверх товаров из файла: цена, «в продаже», «хит».
 * Хранятся в таблице Product по slug (создаются при первом сохранении в админке, seed не нужен).
 * Остальное (фото, слои, конструктор) всегда берётся из src/data/products.ts.
 */
type Override = { price: number | null; active: boolean; hit: boolean };
async function overrides(): Promise<Map<string, Override>> {
  if (!hasDb) return new Map();
  try {
    const rows = await db().product.findMany({ select: { slug: true, price: true, active: true, hit: true } });
    return new Map(rows.map((r) => [r.slug, { price: r.price, active: r.active, hit: r.hit }]));
  } catch (e) {
    console.warn("[catalog] правки из базы не прочитаны:", e instanceof Error ? e.message : e);
    return new Map();
  }
}
const applyOverride = (p: Product, o?: Override): Product =>
  o ? { ...p, price: o.price ?? p.price, hit: o.hit, hidden: p.hidden || !o.active } : p;

/*
 * Фото из админки (ProductPhoto): загруженные добавляются в галерею товара (одно можно сделать обложкой каталога),
 * фото из файлов сайта можно скрыть. Читаем все строки разом — их немного.
 */
type PhotoRow = { slug: string; src: string; isCover: boolean; hidden: boolean; sort: number; createdAt: Date };
async function photoRows(): Promise<Map<string, PhotoRow[]>> {
  if (!hasDb) return new Map();
  try {
    const rows = await db().productPhoto.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
    const m = new Map<string, PhotoRow[]>();
    for (const r of rows) m.set(r.slug, [...(m.get(r.slug) ?? []), r]);
    return m;
  } catch (e) {
    console.warn("[catalog] фото из админки не прочитаны:", e instanceof Error ? e.message : e);
    return new Map();
  }
}
export function applyPhotos(p: Product, rows?: PhotoRow[]): Product {
  if (!rows?.length) return p;
  const hidden = new Set(rows.filter((r) => r.hidden).map((r) => r.src));
  const uploaded = rows.filter((r) => !r.hidden && r.src.startsWith("/uploads/"));
  const ok = (s?: string) => (s && !hidden.has(s) ? s : undefined);
  const cover = uploaded.find((r) => r.isCover)?.src ?? ok(p.cover);
  const gallery = [...uploaded.map((r) => r.src), ...(p.gallery ?? []).filter((s) => !hidden.has(s))];
  // главное фото скрыли — на его место обложка или первое загруженное.
  // Но если у товара есть рендер из слоёв (перекраска), главным остаётся рендер: иначе пропадают
  // перекраска на миниатюре и «мини-копия» при выборе цветов (заказчик, 07.12)
  const hasLayers = (p.zones ?? []).some((z) => z.layer) || (p.options ?? []).some((o) => o.layers);
  const image = p.image && hidden.has(p.image) ? (hasLayers ? undefined : (cover ?? uploaded[0]?.src)) : p.image;
  return { ...p, image, cover, gallery: gallery.length ? gallery : undefined };
}

/** Товары для витрины; includeHidden — со скрытыми (админка, страницы по прямой ссылке) */
export async function getProducts(opts?: { includeHidden?: boolean }): Promise<Product[]> {
  if (!fromDb) {
    const [ov, ph] = await Promise.all([overrides(), photoRows()]);
    const list = staticProducts.map((p) => applyPhotos(applyOverride(p, ov.get(p.slug)), ph.get(p.slug)));
    return opts?.includeHidden ? list : list.filter((p) => !p.hidden);
  }
  const [rows, ph] = await Promise.all([
    db().product.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    photoRows(),
  ]);
  return rows.map((r) => applyPhotos(toProduct(r), ph.get(r.slug)));
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  if (!fromDb) {
    const p = staticProducts.find((x) => x.slug === slug);
    if (!p) return undefined;
    const o = (await overrides()).get(slug);
    // снят с продажи в админке — страницы и покупки нет
    if (o && !o.active) return undefined;
    return applyPhotos(applyOverride(p, o), (await photoRows()).get(slug));
  }
  const row = await db().product.findFirst({ where: { slug, active: true } });
  return row ? applyPhotos(toProduct(row), (await photoRows()).get(slug)) : undefined;
}

export const catalogSource = fromDb ? "db" : "static";
/** Цены, наличие и «хит» можно править в админке, когда подключена база */
export const catalogEditable = hasDb;
