import { NextResponse } from "next/server";
import { z } from "zod";
import { cdekConfigured, cdekQuote, type DeliveryMethod } from "@/lib/integrations/delivery";
import { marketplaceRange, pack } from "@/lib/shipping";
import { getProduct } from "@/lib/server/catalog";
import { getShippingData } from "@/lib/server/shipping";
import { DELIVERY_MARGIN_G, DELIVERY_PAID_ON_RECEIPT, cdekReceiverPrice } from "@/data/settings";
import { rateLimited, tooMany } from "@/lib/server/rate-limit";

const schema = z.object({
  city: z.string().trim().min(2).max(120),
  /** код города СДЭК из подсказки — по нему расчёт точнее, чем по названию */
  cityCode: z.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        qty: z.number().int().min(1).max(100),
        ref: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("product"), slug: z.string() }).passthrough(),
          z.object({ kind: z.literal("home"), podium: z.string(), legs: z.array(z.string()).max(2), extra: z.string().nullable().optional(), logo: z.boolean().optional() }),
          z.object({ kind: z.literal("market"), base: z.string(), podiums: z.array(z.string()).max(8), crown: z.boolean() }),
        ]),
      }),
    )
    .min(1)
    .max(50),
});

export type QuoteOption = {
  method: DeliveryMethod;
  /** точная цена (СДЭК по API) */
  price?: number;
  /** или вилка «≈ от–до» */
  min?: number;
  max?: number;
  days: [number, number];
  approx: boolean;
};

/**
 * Стоимость доставки для корзины. СДЭК — точная цена по API (её же сервер возьмёт в оплату, см. /api/orders).
 * 1) подбираем коробки по весу и габаритам; 2) СДЭК — по API (если есть ключи), иначе ориентир;
 * 3) Ozon и WB — вилка по зоне города от Санкт-Петербурга.
 */
export async function POST(req: Request) {
  if (rateLimited(req, "cdek-quote", 30, 60_000)) return tooMany();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Укажите город" }, { status: 400 });
  const { city, cityCode, items } = parsed.data;

  const withKind = await Promise.all(
    items.map(async (i) => ({ qty: i.qty, ref: i.ref as never, kind: i.ref.kind === "product" ? (await getProduct(i.ref.slug))?.kind : undefined })),
  );
  const { boxes, zones, capacity } = await getShippingData();
  const packing = pack(withKind, boxes, capacity);
  const ozon = marketplaceRange("ozon", city, packing, zones);

  const options: QuoteOption[] = [];
  let cdekExact = false;
  if (cdekConfigured()) {
    try {
      const to = cityCode ?? city;
      if (DELIVERY_PAID_ON_RECEIPT) {
        // доставку платит получатель — показываем вилку того, что он заплатит в СДЭК (НДС, наклейки, комиссия банка):
        // от — по подобранным коробкам, до — с запасом веса (упаковку собираем перед отправкой)
        const padded = { ...packing, boxes: packing.boxes.map((b, i) => (i === 0 ? { ...b, weight: b.weight + DELIVERY_MARGIN_G } : b)) };
        const [q, qMax] = await Promise.all([cdekQuote(to, packing), cdekQuote(to, padded).catch(() => [])]);
        for (const o of q) {
          const min = cdekReceiverPrice(o.price, packing.boxes.length);
          const top = qMax.find((x) => x.method === o.method);
          const max = Math.max(min, top ? cdekReceiverPrice(top.price, packing.boxes.length) : Math.round(min * 1.25));
          options.push({ method: o.method, min, max, days: o.days, approx: false });
        }
        cdekExact = q.length > 0;
      } else {
        const q = await cdekQuote(to, packing);
        for (const o of q) options.push({ method: o.method, price: o.price, days: o.days, approx: false });
        cdekExact = q.length > 0;
      }
    } catch (e) {
      console.warn("[delivery] СДЭК:", e instanceof Error ? e.message : e);
    }
  }
  if (!cdekExact) {
    // пока нет ключей — ориентир чуть выше Ozon
    const r = (n: number) => Math.round((n * 1.3) / 10) * 10;
    options.push({ method: "cdek-pvz", min: r(ozon.min), max: r(ozon.max), days: [ozon.days[0], ozon.days[1] + 1], approx: true });
    options.push({ method: "cdek-courier", min: r(ozon.min) + 250, max: r(ozon.max) + 400, days: [ozon.days[0], ozon.days[1] + 1], approx: true });
  }
  // Ozon и WB отключены (26.11) — в оферте доставка только СДЭК

  return NextResponse.json({
    zone: ozon.zone,
    weight: packing.weight,
    boxes: packing.boxes.map((b) => ({ id: b.box.id, name: b.box.name, size: `${b.box.length}×${b.box.width}×${b.box.height} см`, weight: b.weight })),
    options,
  });
}
