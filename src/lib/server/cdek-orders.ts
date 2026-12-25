import "server-only";
/**
 * Отправления в СДЭК (API v2, POST /v2/orders), решение заказчика 27.11.
 * Договор «Интернет-магазин» (type 1): доставку оплачивает получатель — это «доп. сбор за доставку»
 * (delivery_recipient_cost), сумма как в кабинете: тариф + НДС + 15 ₽ за коробку, с комиссией банка 5% (settings.ts).
 * Товар уже оплачен на сайте: наложенного платежа за товары нет (payment 0).
 * Посылки заказчик сдаёт сам в пункт СДЭК (shipment_point) — код из CDEK_SHIPMENT_POINT или по адресу ORIGIN.address.
 * СДЭК регистрирует заказ не сразу: сначала ACCEPTED, номер (трек) и ошибки — через GET /v2/orders/{uuid}.
 */
import { boxes as staticBoxes, ORIGIN } from "@/data/shipping";
import { CDEK_DECLARE_VALUE, CDEK_INSURANCE_RATE, cdekReceiverPrice } from "@/data/settings";
import { CDEK_API, CDEK_TARIFFS, cdekConfigured, cdekPoints, cdekQuote, getCdekToken } from "@/lib/integrations/delivery";
import type { Packing } from "@/lib/shipping";
import { db } from "./db";
import { getShippingData } from "./shipping";

type CdekRequestState = { state?: string; errors?: { code?: string; message?: string }[] };
type CdekEntity = { uuid?: string; cdek_number?: string; statuses?: { code?: string; name?: string }[] };
type CdekResponse = { entity?: CdekEntity; requests?: CdekRequestState[] };

async function cdekCall(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<CdekResponse> {
  const token = await getCdekToken();
  const res = await fetch(`${CDEK_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as CdekResponse;
  if (!res.ok && !json.requests) throw new Error(`СДЭК ответил ${res.status}`);
  return json;
}

const errorsOf = (r: CdekResponse) =>
  (r.requests ?? []).flatMap((q) => q.errors ?? []).map((e) => e.message || e.code).filter(Boolean).join("; ");

let shipmentPoint: string | null = null;
/** Пункт, куда сдаём посылки: CDEK_SHIPMENT_POINT или пункт в городе отправки по адресу ORIGIN.address */
async function getShipmentPoint(): Promise<string> {
  if (process.env.CDEK_SHIPMENT_POINT) return process.env.CDEK_SHIPMENT_POINT;
  if (shipmentPoint) return shipmentPoint;
  const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]/g, "");
  const [street, house] = ORIGIN.address.split(",").map((x) => x.trim());
  const streetKey = norm(street.replace(/^(пр-кт|пр\.|проспект|ул\.|улица)\s*/i, ""));
  const houseKey = norm(house ?? "").replace(/к/, "(к|корп|корпус|k)");
  const re = new RegExp(`${streetKey}.*?(д|дом)?${houseKey}(?![0-9])`);
  const found = (await cdekPoints(ORIGIN.cdekCityCode)).filter((p) => re.test(norm(p.address)));
  if (found.length !== 1)
    throw new Error(
      found.length
        ? `по адресу ${ORIGIN.address} несколько пунктов СДЭК (${found.map((p) => p.code).join(", ")}) — укажите нужный в CDEK_SHIPMENT_POINT`
        : `не нашёл пункт СДЭК по адресу ${ORIGIN.address} — укажите его код в CDEK_SHIPMENT_POINT`,
    );
  shipmentPoint = found[0].code;
  return shipmentPoint;
}

const phoneE164 = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 11 && (d[0] === "8" || d[0] === "7") ? `+7${d.slice(1)}` : d.length === 10 ? `+7${d}` : `+${d}`;
};

/** Создать отправление в СДЭК по заказу. Возвращает текст для админки. */
export async function createCdekShipment(orderId: string): Promise<string> {
  if (!cdekConfigured()) throw new Error("ключи СДЭК не заданы");
  const order = await db().order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new Error("заказ не найден");
  const method = order.deliveryMethod;
  if (method !== "cdek-pvz" && method !== "cdek-courier") throw new Error("в заказе не СДЭК");
  if (order.cdekUuid) throw new Error("отправление уже создано — сначала отмените его");
  if (order.paymentStatus !== "succeeded") throw new Error("заказ не оплачен");
  if (method === "cdek-pvz" && !order.deliveryPoint) throw new Error("в заказе нет пункта выдачи");
  if (!order.cdekCityCode) throw new Error("в заказе нет кода города СДЭК (заказ оформлен до 27.11) — оформите вручную");

  // коробки — как сохранены в заказе (менеджер мог поменять)
  const { boxes } = await getShippingData();
  const list = boxes.length ? boxes : staticBoxes;
  const biggest = [...list].sort((a, b) => b.length * b.width * b.height - a.length * a.width * a.height)[0];
  const saved = Array.isArray(order.packing) ? (order.packing as { box: string; weight: number }[]) : [];
  const packs = (saved.length ? saved : [{ box: biggest.id, weight: order.weight ?? 1000 }]).map((p) => ({
    box: list.find((b) => b.id === p.box) ?? biggest,
    weight: Math.max(100, Math.round(p.weight || 0)),
  }));

  // цена доставки для получателя — по текущему тарифу и коробкам
  const quote = (await cdekQuote(order.cdekCityCode, { boxes: packs.map((p) => ({ ...p, volume: 0 })), weight: 0 } as Packing)).find(
    (q) => q.method === method,
  );
  if (!quote) throw new Error("СДЭК не считает доставку этим способом в этот город");
  // сбор за объявленную стоимость (страховка) — тоже с получателя
  const declared = CDEK_DECLARE_VALUE ? order.items.reduce((sum, i) => sum + i.price * i.qty, 0) : 0;
  const recipientCost = cdekReceiverPrice(quote.price + declared * CDEK_INSURANCE_RATE, packs.length);

  const qty = order.items.reduce((s, i) => s + i.qty, 0) || 1;
  const unitWeight = Math.max(1, Math.floor(packs[0].weight / qty));
  const packages = packs.map((p, k) => ({
    number: String(k + 1),
    weight: p.weight,
    length: Math.ceil(p.box.length),
    width: Math.ceil(p.box.width),
    height: Math.ceil(p.box.height),
    items:
      k === 0
        ? order.items.map((i, n) => ({
            name: i.name.slice(0, 255),
            ware_key: `${n + 1}`,
            payment: { value: 0 },
            cost: CDEK_DECLARE_VALUE ? i.price : 0,
            weight: unitWeight,
            amount: i.qty,
          }))
        : [{ name: `Заказ ${order.number}, место ${k + 1}`, ware_key: `box${k + 1}`, payment: { value: 0 }, cost: 0, weight: p.weight, amount: 1 }],
  }));

  const number = order.cdekTries > 0 ? `${order.number}-${order.cdekTries + 1}` : order.number;
  const address = order.deliveryAddress.split(" · ")[0];
  const body = {
    type: 1,
    number,
    tariff_code: CDEK_TARIFFS[method],
    comment: `Sloyka, заказ ${order.number}`,
    shipment_point: await getShipmentPoint(),
    ...(method === "cdek-pvz" ? { delivery_point: order.deliveryPoint } : { to_location: { code: order.cdekCityCode, address } }),
    delivery_recipient_cost: { value: recipientCost },
    recipient: { name: order.customerName, email: order.email, phones: [{ number: phoneE164(order.phone) }] },
    packages,
  };

  const res = await cdekCall("POST", "/orders", body);
  const uuid = res.entity?.uuid;
  const err = errorsOf(res);
  await db().order.update({
    where: { id: order.id },
    data: { cdekUuid: uuid ?? null, cdekState: uuid ? "ACCEPTED" : "INVALID", cdekError: err || null, cdekTries: { increment: 1 } },
  });
  if (!uuid) throw new Error(err || "СДЭК не принял заказ");
  // номер СДЭК появляется через пару секунд
  await new Promise((r) => setTimeout(r, 2500));
  return refreshCdekShipment(order.id).catch(() => "Отправление отправлено в СДЭК, номер появится чуть позже");
}

/**
 * Статус заказа по статусу СДЭК (25.12: «Обновить статус» менял только строку СДЭК, а не статус заказа).
 * Вручен → «Получен»; посылка принята/в пути/в пункте выдачи → «Отправлен». Назад статус не откатываем,
 * отменённые и уже полученные заказы не трогаем.
 */
const CDEK_DELIVERED = new Set(["DELIVERED"]);
const CDEK_ON_THE_WAY = new Set([
  "RECEIVED_AT_SHIPMENT_WAREHOUSE", "READY_TO_SHIP_AT_SENDING_OFFICE", "READY_FOR_SHIPMENT_IN_TRANSIT_CITY", "READY_FOR_SHIPMENT_IN_SENDER_CITY",
  "RETURNED_TO_SENDER_CITY_WAREHOUSE", "TAKEN_BY_TRANSPORTER_FROM_SENDER_CITY", "SENT_TO_TRANSIT_CITY", "ACCEPTED_IN_TRANSIT_CITY",
  "ACCEPTED_AT_TRANSIT_WAREHOUSE", "RETURNED_TO_TRANSIT_WAREHOUSE", "READY_TO_SHIP_IN_TRANSIT_OFFICE", "TAKEN_BY_TRANSPORTER_FROM_TRANSIT_CITY",
  "SENT_TO_SENDER_CITY", "SENT_TO_RECIPIENT_CITY", "ACCEPTED_IN_SENDER_CITY", "ACCEPTED_IN_RECIPIENT_CITY", "ACCEPTED_AT_RECIPIENT_CITY_WAREHOUSE",
  "ACCEPTED_AT_PICK_UP_POINT", "TAKEN_BY_COURIER", "RETURNED_TO_RECIPIENT_CITY_WAREHOUSE", "POSTOMAT_POSTED", "POSTOMAT_SEIZED",
]);
export function orderStatusFromCdek(current: string, cdekCode: string | undefined): "DONE" | "SHIPPED" | null {
  if (!cdekCode || current === "DONE" || current === "CANCELLED") return null;
  if (CDEK_DELIVERED.has(cdekCode)) return "DONE";
  if (CDEK_ON_THE_WAY.has(cdekCode) && current !== "SHIPPED") return "SHIPPED";
  return null;
}

/** Обновить статус отправления: номер СДЭК (трек), ошибки регистрации, статус заказа по статусу СДЭК */
export async function refreshCdekShipment(orderId: string): Promise<string> {
  const order = await db().order.findUnique({ where: { id: orderId } });
  if (!order?.cdekUuid) throw new Error("отправления в СДЭК нет");
  const res = await cdekCall("GET", `/orders/${order.cdekUuid}`);
  const states = (res.requests ?? []).map((q) => q.state);
  const invalid = states.includes("INVALID");
  const err = errorsOf(res);
  const cdekNumber = res.entity?.cdek_number;
  const status = res.entity?.statuses?.[0]?.name;
  const next = invalid ? null : orderStatusFromCdek(order.status, res.entity?.statuses?.[0]?.code);
  await db().order.update({
    where: { id: order.id },
    data: {
      cdekState: invalid ? "INVALID" : cdekNumber ? "SUCCESSFUL" : order.cdekState,
      cdekError: err || null,
      ...(cdekNumber ? { trackNumber: cdekNumber } : {}),
      ...(next ? { status: next } : {}),
    },
  });
  if (invalid) return `СДЭК не принял заказ: ${err || "без пояснений"}`;
  const moved = next === "DONE" ? " · статус заказа → «Получен»" : next === "SHIPPED" ? " · статус заказа → «Отправлен»" : "";
  return cdekNumber ? `Создано в СДЭК, номер ${cdekNumber}${status ? ` · ${status}` : ""}${moved}` : "СДЭК ещё регистрирует заказ, обновите через минуту";
}

/** Отменить (удалить) отправление в СДЭК — пока посылку не сдали в пункт */
export async function cancelCdekShipment(orderId: string): Promise<string> {
  const order = await db().order.findUnique({ where: { id: orderId } });
  if (!order?.cdekUuid) throw new Error("отправления в СДЭК нет");
  // если СДЭК не принял заказ — удалять нечего, просто забываем
  if (order.cdekState !== "INVALID") {
    const res = await cdekCall("DELETE", `/orders/${order.cdekUuid}`);
    const err = errorsOf(res);
    if (err) throw new Error(err);
  }
  await db().order.update({
    where: { id: order.id },
    data: {
      cdekUuid: null,
      cdekState: "CANCELLED",
      cdekError: null,
      ...(order.trackNumber && order.cdekState === "SUCCESSFUL" ? { trackNumber: null } : {}),
    },
  });
  return "Отправление в СДЭК отменено";
}

/** После оплаты: создать отправление, если включено CDEK_AUTO_ORDERS=1. Ошибку пишем в заказ, оплату не ломаем. */
export async function autoCreateCdekShipment(orderId: string) {
  if (process.env.CDEK_AUTO_ORDERS !== "1") return;
  const order = await db().order.findUnique({ where: { id: orderId }, select: { deliveryMethod: true, cdekUuid: true, cdekTries: true } });
  if (!order || order.cdekUuid || order.cdekTries > 0 || !order.deliveryMethod.startsWith("cdek-")) return;
  try {
    await createCdekShipment(orderId);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn("[cdek] автосоздание:", msg);
    await db()
      .order.update({ where: { id: orderId }, data: { cdekError: `Автосоздание не получилось: ${msg}` } })
      .catch(() => {});
  }
}
