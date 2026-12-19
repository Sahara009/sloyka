/**
 * Уведомления в Telegram: новый заказ, оплата, отмена, возврат, заявка с сайта.
 * Без персональных данных покупателя (26.11): только номер, состав, сумма, город; остальное — в админке.
 * TELEGRAM_BOT_TOKEN — токен бота от @BotFather.
 * TELEGRAM_CHAT_ID — кому писать (можно несколько через запятую). Узнать id: каждый получатель
 * пишет боту /start, потом `node --env-file=.env.local scripts/telegram-chats.mjs`.
 * Без ключей уведомления просто не отправляются — сайт работает как обычно.
 */
import { formatPrice, site } from "@/lib/format";
import { contactLabels, type ContactVia } from "@/lib/contact";
import { fmtDate, fmtDateTime, PRODUCTION_WORK_DAYS, readyBy } from "@/lib/order-dates";
import { printPlan } from "./telegram-checklist";

/**
 * Адрес Telegram API. Если с сервера api.telegram.org недоступен (в РФ бывает), можно указать прокси
 * в TELEGRAM_API_BASE, например https://<воркер>.workers.dev — он должен пересылать запросы на api.telegram.org.
 */
export const telegramApiBase = () => (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/$/, "");

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/** Отправить сообщение всем получателям. Ошибки не роняют заказ — только пишутся в лог */
export async function notify(html: string): Promise<void> {
  if (!telegramConfigured()) return;
  await sendTo(process.env.TELEGRAM_CHAT_ID!.split(","), html);
}

/** Адреса Telegram API по очереди: сначала прокси (если задан), потом напрямую — и наоборот не страшно */
function apiBases(): string[] {
  const list = [telegramApiBase(), "https://api.telegram.org"];
  return list.filter((b, i) => list.indexOf(b) === i);
}

async function sendOnce(chat_id: string, html: string): Promise<boolean> {
  for (const base of apiBases()) {
    try {
      const res = await fetch(`${base}/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id, text: html, parse_mode: "HTML", disable_web_page_preview: true }),
        // не держим заказ и оплату, если Telegram недоступен с сервера (30.11)
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return true;
      const text = await res.text();
      console.warn("[telegram]", base, res.status, text.slice(0, 300));
      // 4xx (кроме 429) — ошибка в сообщении/чате, повтор не поможет
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return true;
    } catch (e) {
      console.warn("[telegram]", base, e instanceof Error ? e.message : e);
    }
  }
  return false;
}

/**
 * Повторы (09.12): 16:20 прокси Telegram не ответил, и уведомление о заказе потерялось.
 * Если сразу не ушло — пробуем ещё через 30 с, 2, 5, 15 и 30 минут в фоне (заказ при этом не ждёт).
 */
const RETRY_MS = [30_000, 2 * 60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000];
function retryLater(chat_id: string, html: string, attempt = 0) {
  if (attempt >= RETRY_MS.length) {
    console.error("[telegram] не отправлено после всех попыток:", html.slice(0, 120));
    return;
  }
  setTimeout(async () => {
    if (await sendOnce(chat_id, html)) console.log("[telegram] отправлено с попытки", attempt + 2);
    else retryLater(chat_id, html, attempt + 1);
  }, RETRY_MS[attempt]);
}

/** Отправить в конкретные чаты. true — хотя бы в один чат ушло сразу (остальные дойдут повторами) */
export async function sendTo(chatIds: string[], html: string): Promise<boolean> {
  if (!process.env.TELEGRAM_BOT_TOKEN) return false;
  const chats = chatIds.map((s) => s.trim()).filter(Boolean);
  const ok = await Promise.all(
    chats.map(async (chat_id) => {
      const sent = await sendOnce(chat_id, html);
      if (!sent) retryLater(chat_id, html);
      return sent;
    }),
  );
  return ok.some(Boolean);
}

type OrderInfo = {
  number: string;
  id?: string;
  customerName: string;
  phone: string;
  email: string;
  contactVia?: ContactVia;
  contactHandle?: string | null;
  delivery: string;
  address: string;
  amount: number;
  deliveryPrice?: number | null;
  items: { name: string; qty: number; price: number; details?: string[]; ref?: unknown }[];
  comment?: string | null;
  /** город — без адреса */
  city?: string;
  /** когда оформлен (по умолчанию — сейчас) */
  createdAt?: Date;
};

const adminLink = (o: { id?: string }) => (o.id ? `\n<a href="${site.url}/admin/orders/${o.id}">Открыть в админке</a>` : "");

export function newOrderText(o: OrderInfo) {
  // коротко (заказчик, 14.12): позиции одной строкой, ниже — что печатать, сложено по детали и цвету
  const lines = o.items.map((i) => `• ${esc(i.name)} × ${i.qty} — ${formatPrice(i.price * i.qty)}`);
  const jobs = printPlan(o.items.map((i) => ({ name: i.name, qty: i.qty, details: i.details ?? [], ref: i.ref }))).entries;
  const total = o.amount + (o.deliveryPrice ?? 0);
  return [
    `🧁 <b>Новый заказ ${o.number}</b> — ждёт оплаты`,
    ...lines,
    ...(jobs.length ? ["", "🖨 <b>Печать:</b>", ...jobs.flatMap((j) => [`▫️ ${esc(j.title)} — ${j.qty} шт`, ...j.sub.map((s) => `\u2003\u2003${esc(s)}`)]), ""] : []),
    `Товары: ${formatPrice(o.amount)}${o.deliveryPrice ? ` · доставка: ${formatPrice(o.deliveryPrice)}` : ""} · <b>итого ${formatPrice(total)}</b>`,
    // персональные данные покупателя в Telegram не отправляем (26.11, Политика): имя, телефон, почту, адрес и связь — смотреть в админке
    ...(o.contactVia ? [`📲 Удобная связь: ${contactLabels[o.contactVia]}`] : []),
    `📦 ${esc(o.delivery)}${o.city ? `, ${esc(o.city)}` : ""}`,
    `🕒 Оформлен: ${fmtDateTime(o.createdAt ?? new Date())}`,
  ].join("\n") + adminLink(o);
}

export const paidText = (o: { number: string; id?: string; total: number; customerName?: string; createdAt?: Date; paidAt?: Date }) => {
  const paid = o.paidAt ?? new Date();
  return (
    [
      `✅ <b>Оплачен заказ ${o.number}</b> — ${formatPrice(o.total)}`,
      ...(o.createdAt ? [`🕒 Оформлен: ${fmtDateTime(o.createdAt)}`] : []),
      `💳 Оплачен: ${fmtDateTime(paid)}`,
      `⏳ Готовность: до ${fmtDate(readyBy(paid))} (${PRODUCTION_WORK_DAYS} рабочих дней)`,
    ].join("\n") + adminLink(o)
  );
};

export const canceledText = (o: { number: string; id?: string }) => `⚪️ Заказ ${o.number}: оплата не прошла или отменена` + adminLink(o);

export const refundText = (o: { number: string; id?: string; amount: number; full: boolean }) =>
  `↩️ Возврат по заказу ${o.number}: ${formatPrice(o.amount)}${o.full ? " (полный)" : " (частичный)"}` + adminLink(o);

export const requestText = (r: { topic: string; name: string; contact: string; message?: string }) =>
  // без имени, контакта и текста — это персональные данные; читать в админке
  `✉️ <b>Новая заявка: ${esc(r.topic)}</b>` + `\n<a href="${site.url}/admin/requests">Открыть в админке</a>`;
