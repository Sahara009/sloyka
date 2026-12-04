/**
 * Чек-лист заказа в Telegram (заказчик, 29.11): после оплаты приходит список «что напечатать»,
 * под ним кнопки с номерами — нажал, пункт отмечается ✅, счётчик «Готово N из M» обновляется.
 * Настоящие чек-листы Telegram боты могут слать только через Telegram Business, поэтому делаем кнопками.
 * Нажатия приходят на /api/telegram/webhook (настройка: bash scripts/telegram-webhook.sh).
 * Состояние хранится в самом сообщении — базе ничего не нужно.
 */
import { site } from "@/lib/format";
import { telegramApiBase } from "./telegram";
import { fmtDate, fmtDateTime, readyBy } from "@/lib/order-dates";

const TG = () => `${telegramApiBase()}/bot${process.env.TELEGRAM_BOT_TOKEN}`;
export const OPEN = "⬜";
export const DONE = "✅";

type Item = { name: string; qty: number; details: string[]; ref?: unknown };

/** «Столешница: Вишня» → «столешница Вишня» */
const pretty = (d: string) => {
  const m = d.match(/^([^:]{1,40}):\s*(.+)$/);
  if (!m) return d;
  const label = m[1].toLowerCase();
  const value = m[2].charAt(0).toLowerCase() + m[2].slice(1);
  return label === "цвет" ? value : `${label} ${value}`;
};
const isLogo = (d: string) => /логотип|лого\b/i.test(d);
const skip = (d: string) => /^Код сборки/i.test(d);

/** Состав заказа → пункты чек-листа: детали конструктора — по отдельности, логотип — отдельным пунктом */
export function checklistLines(items: Item[]): string[] {
  const out: string[] = [];
  for (const it of items) {
    const kind = (it.ref as { kind?: string } | null)?.kind;
    const times = it.qty > 1 ? ` × ${it.qty}` : "";
    if (kind === "home" || kind === "market") {
      // сборка из конструктора: в деталях уже по строке на деталь («Подиум Fleur · Марципан»)
      for (const d of it.details.filter((d) => !skip(d))) {
        const k = d.lastIndexOf(" · ");
        out.push(`${k > 0 ? `${d.slice(0, k)} (${d.slice(k + 3).toLowerCase()})` : d}${times}`);
      }
      continue;
    }
    const logos = it.details.filter(isLogo);
    const rest = it.details.filter((d) => !isLogo(d) && !skip(d)).map(pretty);
    out.push(`${it.name}${rest.length ? ` (${rest.join(", ")})` : ""}${times}`);
    for (const l of logos) if (!/без логотипа/i.test(l)) out.push(`Лого к «${it.name}»${times}`);
  }
  return out;
}

/** meta — строки со сроками («🕒 Оформлен…», «⏳ Готовность…»), сохраняются при нажатии кнопок */
export function checklistText(number: string, lines: string[], done: boolean[], meta: string[] = []) {
  const n = done.filter(Boolean).length;
  return [
    `📋 Заказ ${number} — в работу`,
    ...meta,
    "",
    ...lines.map((l, i) => `${done[i] ? DONE : OPEN} ${i + 1}. ${l}`),
    "",
    n === lines.length ? `🎉 Всё готово: ${n} из ${lines.length}` : `Готово: ${n} из ${lines.length}`,
  ].join("\n");
}

export function checklistKeyboard(done: boolean[], orderId?: string) {
  const btns = done.map((d, i) => ({ text: `${d ? DONE : OPEN} ${i + 1}`, callback_data: `cl:${i}` }));
  const rows: { text: string; callback_data?: string; url?: string }[][] = [];
  for (let i = 0; i < btns.length; i += 5) rows.push(btns.slice(i, i + 5));
  if (orderId) rows.push([{ text: "Открыть в админке", url: `${site.url}/admin/orders/${orderId}` }]);
  return { inline_keyboard: rows };
}

/** Разобрать сообщение обратно: пункты и отметки (для нажатия кнопки) */
export function parseChecklist(text: string) {
  const number = text.match(/Заказ (\S+)/)?.[1] ?? "";
  const lines: string[] = [];
  const done: boolean[] = [];
  const meta = text.split("\n").filter((r) => /^(🕒|💳|⏳)/u.test(r));
  for (const row of text.split("\n")) {
    const m = row.match(/^(⬜|✅) \d+\. (.+)$/u);
    if (m) {
      done.push(m[1] === DONE);
      lines.push(m[2]);
    }
  }
  return { number, lines, done, meta };
}

export async function tgCall(method: string, body: unknown) {
  const res = await fetch(`${TG()}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) }).catch((e) => {
    console.warn("[telegram]", method, e instanceof Error ? e.message : e);
    return null;
  });
  if (!res) return false;
  if (!res.ok) console.warn("[telegram]", method, res.status, await res.text().catch(() => ""));
  return res.ok;
}

/** Отправить чек-лист заказа всем получателям уведомлений */
export async function sendOrderChecklist(o: { number: string; id?: string; items: Item[]; createdAt?: Date; paidAt?: Date }) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  const lines = checklistLines(o.items);
  if (!lines.length) return;
  const done = lines.map(() => false);
  const paid = o.paidAt ?? new Date();
  const meta = [
    ...(o.createdAt ? [`🕒 Оформлен: ${fmtDateTime(o.createdAt)}`] : []),
    `⏳ Готовность: до ${fmtDate(readyBy(paid))}`,
  ];
  for (const chat_id of process.env.TELEGRAM_CHAT_ID.split(",").map((s) => s.trim()).filter(Boolean)) {
    await tgCall("sendMessage", { chat_id, text: checklistText(o.number, lines, done, meta), reply_markup: checklistKeyboard(done, o.id) }).catch(() => false);
  }
}
