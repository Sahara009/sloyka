import "server-only";
import { timingSafeEqual } from "node:crypto";

/*
 * Lava.top — оплата подписок клуба (API v3, документация: gate.lava.top/docs).
 * .env.local:
 *   LAVA_API_KEY=…                 ключ API (app.lava.top → Интеграции → API)
 *   LAVA_OFFER_PERSONAL=<uuid>     оффер «Личная подписка» (ежемесячно, RUB и USD)
 *   LAVA_OFFER_EXTRA=<uuid>        оффер «Доп. модель» (разово)
 *   LAVA_EXTRA_API_PRICE=1         у «Доп. билета» включена «Цена по запросу через API» — сайт сам передаёт цену
 *                                  (500 ₽ / 6 $; купить его в обход сайта, по ссылке Лавы, тогда нельзя)
 *   LAVA_WEBHOOK_KEY=…             придуманная строка: та же — в настройках вебхука Lava (авторизация «API key»)
 * Вебхук: https://sloyka-home.ru/api/club/lava
 */

const BASE = "https://gate.lava.top";
/** Цена доп. билета, когда Лава берёт её у сайта (Личная: 500 ₽ / $6) */
export const EXTRA_PRICE = { RUB: 500, USD: 6 } as const;
export const lavaOffers = () => ({ personal: process.env.LAVA_OFFER_PERSONAL, extra: process.env.LAVA_OFFER_EXTRA });
export const lavaReady = (kind: "personal" | "extra") => Boolean(process.env.LAVA_API_KEY && lavaOffers()[kind]);

export async function lavaInvoice(p: {
  kind: "personal" | "extra";
  email: string;
  currency: "RUB" | "USD";
  lang: "ru" | "en";
  returnUrl: string;
}): Promise<{ id: string; paymentUrl: string; amount?: number }> {
  // цена «по запросу через API» — только для доп. билета и только если так настроено в Лаве
  const amount = p.kind === "extra" && process.env.LAVA_EXTRA_API_PRICE === "1" ? EXTRA_PRICE[p.currency] : undefined;
  const offerId = lavaOffers()[p.kind];
  if (!process.env.LAVA_API_KEY || !offerId) throw new Error("Lava не настроена");
  const res = await fetch(`${BASE}/api/v3/invoice`, {
    method: "POST",
    headers: { "X-Api-Key": process.env.LAVA_API_KEY, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      email: p.email,
      offerId,
      currency: p.currency,
      ...(amount ? { amount } : {}),
      periodicity: p.kind === "personal" ? "MONTHLY" : "ONE_TIME",
      buyerLanguage: p.lang === "en" ? "EN" : "RU",
      successful_return_url: p.returnUrl,
      failure_return_url: p.returnUrl,
      cancel_return_url: p.returnUrl,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; paymentUrl?: string; amountTotal?: { amount?: number }; error?: string; message?: string };
  if (!res.ok || !data.id || !data.paymentUrl) throw new Error(`Lava ${res.status}: ${data.error ?? data.message ?? "нет ссылки на оплату"}`);
  return { id: data.id, paymentUrl: data.paymentUrl, amount: data.amountTotal?.amount ?? amount };
}

/** Отменить автопродление подписки (договор первого платежа + почта) */
export async function lavaCancel(contractId: string, email: string) {
  if (!process.env.LAVA_API_KEY) throw new Error("Lava не настроена");
  const q = new URLSearchParams({ contractId, email });
  const res = await fetch(`${BASE}/api/v1/subscriptions?${q}`, { method: "DELETE", headers: { "X-Api-Key": process.env.LAVA_API_KEY }, signal: AbortSignal.timeout(15000) });
  if (res.status !== 204 && !res.ok) throw new Error(`Lava ${res.status}`);
}

/** Вебхук пришёл от Lava: ключ в X-Api-Key (или Basic с этим ключом паролем) */
export function lavaWebhookAuthorized(req: Request): boolean {
  const key = process.env.LAVA_WEBHOOK_KEY;
  if (!key) return false;
  const same = (a: string) => {
    const x = Buffer.from(a), y = Buffer.from(key);
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const h = req.headers.get("x-api-key");
  if (h && same(h)) return true;
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Basic ")) {
    const [, pass = ""] = Buffer.from(auth.slice(6), "base64").toString().split(":");
    return same(pass);
  }
  return false;
}

export type LavaEvent = {
  eventType?: string;
  contractId?: string;
  parentContractId?: string | null;
  buyer?: { email?: string };
  amount?: number;
  currency?: string;
  status?: string;
  product?: { id?: string; title?: string };
};
