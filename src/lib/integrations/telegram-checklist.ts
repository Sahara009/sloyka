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
import { productBySlug } from "@/data/products";
import { marketBases } from "@/data/parts";

const TG = () => `${telegramApiBase()}/bot${process.env.TELEGRAM_BOT_TOKEN}`;
export const OPEN = "⬜";
export const DONE = "✅";

type Item = { name: string; qty: number; details: string[]; ref?: unknown };
type Ref = { kind?: string; slug?: string; base?: string; podium?: string } | null | undefined;

/** «Столешница: Вишня» → «столешница Вишня» */
const pretty = (d: string) => {
  const m = d.match(/^([^:]{1,40}):\s*(.+)$/);
  if (!m) return d;
  const label = m[1].toLowerCase();
  const value = m[2].charAt(0).toLowerCase() + m[2].slice(1);
  return label === "цвет" ? value : `${label} ${value}`;
};
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** служебные строки — в печать не идут */
const skip = (d: string) => /^(Код сборки|Цвета набора|Акция «|Без логотипа)/i.test(d);
const isLogo = (d: string) => /логотип|лого\b/i.test(d) && !/^подложка/i.test(d) && !/без логотипа/i.test(d);

/**
 * Что печатать (заказчик, 14.12): вместо длинных строк — детали, сложенные по названию и цвету
 * на весь заказ («Маркиза-21 — пудра × 4»), чтобы сразу запускать партией; одинаковые логотипы —
 * одной строкой с количеством («Лого Париж × 2»), разные типы — отдельно.
 * Наборы раскладываются на детали: «(обе стойки)» = × 2.
 */
export function printPlan(items: Item[]): { composition: string[]; jobs: string[] } {
  const parts = new Map<string, number>(); // «Маркиза-21 — пудра» → штук
  const logos = new Map<string, number>(); // «Лого Париж» → штук
  const other = new Map<string, number>(); // готовые товары без разбора на детали
  const addTo = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  const part = (name: string, color: string, n: number) => addTo(parts, `${name.trim()} — ${lc(color.trim())}`, n);

  for (const it of items) {
    const ref = it.ref as Ref;
    const product = ref?.kind === "product" && ref.slug ? productBySlug(ref.slug) : undefined;
    const bundle = product?.bundle;
    const preset = product?.marketPreset;
    const baseId = ref?.kind === "market" ? ref.base : bundle ? "paris" : preset?.base;
    const baseName = baseId ? (marketBases.find((b) => b.id === baseId)?.name ?? "") : "";
    const stands = bundle?.stands ?? 1;
    const q = it.qty;
    const detailed = ref?.kind === "market" || ref?.kind === "home" || !!bundle || !!preset;

    if (!detailed) {
      // обычный товар — одной строкой, одинаковые складываем
      const rest = it.details.filter((d) => !isLogo(d) && !skip(d) && !/^Вкладыш .*: \+/.test(d)).map(pretty);
      const ins = it.details.find((d) => /^Вкладыш .*: \+/.test(d))?.split(":")[0];
      addTo(other, `${it.name}${ins ? ` + ${lc(ins)}` : ""}${rest.length ? ` (${rest.join(", ")})` : ""}`, q);
      if (it.details.some(isLogo)) addTo(logos, `Лого к «${it.name}»`, q);
      continue;
    }

    for (const raw of it.details) {
      if (skip(raw)) continue;
      // логотип в подарок / на столешнице: тип — по изделию
      if (isLogo(raw) && !/^Ножки /.test(raw)) {
        const type = baseId === "paris" || baseId === "leon" ? `Лого ${baseName}` : `Лого: ${lc(raw.split(" · ")[0].split(" — ")[0].replace(/^Логотип\s*/i, "")).trim() || it.name}`;
        addTo(logos, type, stands * q);
        continue;
      }
      // конструктор Market: «Ножки Париж · Серый, подложка Пудра · логотип в подарок (…)»
      const legs = raw.match(/^Ножки ([^·]+?) · ([^,·]+)(?:, подложка ([^·]+?))?(?: · (.+))?$/);
      if (legs) {
        part(`Ножки ${legs[1]}`, legs[2], q);
        if (legs[3]) part(`Подложка лого ${legs[1]}`, legs[3], q);
        if (legs[4] && isLogo(legs[4]) && !/без логотипа/i.test(legs[4])) addTo(logos, `Лого ${legs[1]}`, q);
        continue;
      }
      // конструктор: «Ярус 1 · верх: Маркиза-21 · Пудра», «Подиум Fleur · Марципан», «Шарики · Пудра / Серый»
      if ((ref?.kind === "market" || ref?.kind === "home") && raw.includes(" · ")) {
        const segs = raw.split(" · ");
        const color = segs[segs.length - 1];
        const name = segs[segs.length - 2].split(": ").pop()!;
        if (!/[:(]/.test(color)) part(name, color, q);
        else addTo(other, raw, q); // корона, диадема со вставками — как есть
        continue;
      }
      // карточка: «Метка: Цвет»; «(обе стойки)» — на каждую стойку набора
      const m = raw.match(/^(.+?): ([^:]+)$/);
      if (m) {
        let label = m[1];
        let n = q;
        if (/\(обе стойки\)/.test(label)) {
          label = label.replace(/\s*\(обе стойки\)/, "");
          n = q * stands;
        }
        const color = m[2];
        if (/^(Верхний|Средний|Нижний) подиум$/.test(label) && bundle) label = "Маркиза-21";
        else if (/ — /.test(label) && /^(Ярус|Приставной)/.test(label)) label = label.split(" — ").pop()!;
        else if (label === "Ножки" && baseName) label = `Ножки ${baseName}`;
        else if (label === "Подложка логотипа") label = `Подложка лого${baseName ? ` ${baseName}` : ""}`;
        else if (/^Шарики \(половина/.test(label)) label = "Шарики BonBon (половина)";
        part(label, color, n);
        continue;
      }
      addTo(other, `${it.name}: ${raw}`, q);
    }
  }

  const fmt = (k: string, n: number) => (n > 1 ? `${k} × ${n}` : k);
  const sorted = (m: Map<string, number>) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru")).map(([k, n]) => fmt(k, n));
  return {
    composition: items.map((i) => fmt(i.name, i.qty)),
    jobs: [...sorted(parts), ...sorted(other), ...sorted(logos)],
  };
}

/** Состав заказа → пункты чек-листа (по одной кнопке на деталь/цвет) */
export function checklistLines(items: Item[]): string[] {
  return printPlan(items).jobs;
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
  const meta = text.split("\n").filter((r) => /^(🕒|💳|⏳|🛒)/u.test(r));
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
  const plan = printPlan(o.items);
  const lines = plan.jobs;
  if (!lines.length) return;
  const done = lines.map(() => false);
  const paid = o.paidAt ?? new Date();
  const meta = [
    ...(o.createdAt ? [`🕒 Оформлен: ${fmtDateTime(o.createdAt)}`] : []),
    `⏳ Готовность: до ${fmtDate(readyBy(paid))}`,
    `🛒 ${plan.composition.join(", ")}`,
  ];
  for (const chat_id of process.env.TELEGRAM_CHAT_ID.split(",").map((s) => s.trim()).filter(Boolean)) {
    await tgCall("sendMessage", { chat_id, text: checklistText(o.number, lines, done, meta), reply_markup: checklistKeyboard(done, o.id) }).catch(() => false);
  }
}
