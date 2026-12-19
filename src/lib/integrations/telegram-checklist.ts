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
import { cachettes, cachetteZones } from "@/data/products";
import { allColors } from "@/data/palette";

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

/** Пункт списка печати: заголовок, количество и детали столбиком («Столешница: чёрный») */
export type Job = { group?: string; title: string; sub: string[]; qty: number };

const COLOR_NAMES = new Map(allColors.map((c) => [c.id, c.name.toLowerCase()]));
/**
 * Шкатулка из набора: «Цирк · Pastel — малиновый йогурт, ледяной» → детали по раскраске сайта
 * (заказчик, 18.12: элементы как на сайте, столбиком, к ним цвета). Цвет 1 — основной, цвет 2 — добавочный;
 * какой элемент каким цветом — по стартовой раскраске сайта (у Цирка крышка и полоски — цвет 2, «инверсия»).
 */
function cachetteJob(value: string): { title: string; sub: string[] } {
  const [namePart, ...rest] = value.split(" · ");
  const c = cachettes.find((x) => x.name.toLowerCase() === namePart.trim().toLowerCase());
  const styleRaw = rest.join(" · ");
  if (!c) return { title: `Шкатулка ${lc(value)}`, sub: [] };
  const dash = styleRaw.match(/^(.+?) — (.+)$/);
  const style = dash ? dash[1] : styleRaw;
  const colors = dash ? dash[2].split(/,\s*/) : /\+/.test(style) ? style.split(/\s*\+\s*/) : [];
  const title = `Шкатулка ${lc(c.name)}${dash ? ` · ${style}` : ""}`;
  if (!colors.length) return { title: `${title} · ${style}`, sub: ["Цвета — по фото стиля"] };
  const zones = cachetteZones[c.id] ?? [];
  const ref = [c.pastel, c.vintage].map((l) => l.toLowerCase().split(/,\s*/));
  const idx = (z: (typeof zones)[number]): number => {
    if (z.sameAs) return -1;
    const name = COLOR_NAMES.get(z.start ?? "") ?? "";
    for (const r of ref) {
      const i = r.indexOf(name);
      if (i >= 0) return i;
    }
    return 0;
  };
  const sub = zones
    .map((z) => [z, idx(z)] as const)
    .filter(([, i]) => i >= 0)
    .map(([z, i]) => `${z.label}: ${lc((colors[i] ?? colors[0]).trim())}`);
  return { title, sub: sub.length ? sub : [`Цвет: ${colors.map((x) => lc(x.trim())).join(", ")}`] };
}

/**
 * Что печатать. Стойки Market и наборы — детали, сложенные по названию и цвету на весь заказ
 * («Маркиза-21 — пудра», 14.12). Столики и шкатулки (18.12) — одной позицией, ниже элементы столбиком
 * с цветами, как в раскраске сайта; одинаковые позиции схлопываются с количеством.
 */
export function printPlan(items: Item[]): { composition: string[]; entries: Job[]; jobs: string[] } {
  const parts = new Map<string, number>(); // «Маркиза-21 — пудра» → штук
  const logos = new Map<string, number>(); // «Лого Париж» → штук
  const whole = new Map<string, Job>(); // столики, шкатулки и другие изделия целиком
  const addTo = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  const part = (name: string, color: string, n: number) => addTo(parts, `${name.trim()} — ${lc(color.trim())}`, n);
  const addWhole = (j: Omit<Job, "qty">, n: number) => {
    const key = [j.group ?? "", j.title, ...j.sub].join("\n");
    const cur = whole.get(key);
    if (cur) cur.qty += n;
    else whole.set(key, { ...j, qty: n });
  };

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
      // набор шкатулок: каждая шкатулка — своя позиция, одинаковые складываем
      const boxes = it.details.map((d) => d.match(/^Шкатулка \d+: (.+)$/)?.[1]).filter((x): x is string => !!x);
      if (boxes.length) {
        for (const b of boxes) addWhole({ group: "ШКАТУЛКИ CACHETTE", ...cachetteJob(b) }, q);
        continue;
      }
      // одна шкатулка в готовом стиле: «Стиль: Pastel — …» → элементы, как в наборе
      const styleDetail = product?.series === "cachette" ? it.details.find((d) => /^Стиль: /.test(d)) : undefined;
      const one = product?.series === "cachette" ? cachettes.find((c) => product.slug === `cachette-${c.id}`) : undefined;
      if (one && styleDetail && !/Свои цвета/i.test(styleDetail)) {
        addWhole({ group: "ШКАТУЛКИ CACHETTE", ...cachetteJob(`${one.name} · ${styleDetail.replace(/^Стиль: /, "")}`) }, q);
        continue;
      }
      // столик / изделие — одной позицией: размер в заголовок, элементы раскраски столбиком
      let title = it.name;
      const sub: string[] = [];
      for (const d of it.details) {
        if (isLogo(d) || skip(d)) continue;
        const ins = d.match(/^(Вкладыш [^:]*): \+/);
        if (ins) {
          title += ` + ${lc(ins[1])}`;
          continue;
        }
        const m = d.match(/^([^:]{1,40}):\s*(.+)$/);
        if (m && /^(размер|диаметр|вариант|вариант сборки|количество|состав|исполнение)$/i.test(m[1].trim())) title += ` ${m[2].replace(/,\s*/g, " ").trim()}`;
        else if (m) sub.push(`${m[1].trim()}: ${lc(m[2].trim())}`);
        else sub.push(d);
      }
      addWhole({ title, sub }, q);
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
        else addWhole({ title: raw, sub: [] }, q); // корона, диадема со вставками — как есть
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
      addWhole({ title: `${it.name}: ${raw}`, sub: [] }, q);
    }
  }

  const byName = <T,>(m: Map<string, T>) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  const wholeList = [...whole.values()];
  const entries: Job[] = [
    ...byName(parts).map(([k, n]) => ({ title: k, sub: [], qty: n })),
    // изделия — в порядке заказа, шкатулки группой в конце
    ...wholeList.filter((j) => !j.group),
    ...wholeList.filter((j) => j.group),
    ...byName(logos).map(([k, n]) => ({ title: k, sub: [], qty: n })),
  ];
  const fmt = (j: Job) => `${j.title} — ${j.qty} шт${j.sub.length ? ` (${j.sub.join(", ")})` : ""}`;
  return {
    composition: items.map((i) => (i.qty > 1 ? `${i.name} × ${i.qty}` : i.name)),
    entries,
    jobs: entries.map(fmt),
  };
}

/** Состав заказа → пункты чек-листа (по одной кнопке на позицию) */
export function checklistLines(items: Item[]): string[] {
  return printPlan(items).jobs;
}

/** отступ деталей под пунктом — неразрывные пробелы, Telegram их не съедает */
const INDENT = "\u2003\u2003";
const DONE_LINE = /^(🎉 )?(Всё готово|Готово): \d+ из \d+$/u;

/** Текст чек-листа (заказчик, 18.12): без эмодзи, позиция — строка с номером, элементы столбиком под ней */
export function checklistText(number: string, entries: Job[], done: boolean[], meta: string[] = []) {
  const n = done.filter(Boolean).length;
  const rows: string[] = [`Заказ ${number} — в работу`, ...meta, ""];
  let group: string | undefined;
  entries.forEach((j, i) => {
    if (j.group !== group) {
      if (j.group) rows.push("", j.group);
      group = j.group;
    }
    rows.push(`${done[i] ? DONE : OPEN} ${i + 1}. ${j.title} — ${j.qty} шт`, ...j.sub.map((s) => INDENT + s));
  });
  rows.push("", n === entries.length ? `Всё готово: ${n} из ${entries.length}` : `Готово: ${n} из ${entries.length}`);
  return rows.join("\n");
}

export function checklistKeyboard(done: boolean[], orderId?: string) {
  const btns = done.map((d, i) => ({ text: `${d ? DONE : OPEN} ${i + 1}`, callback_data: `cl:${i}` }));
  const rows: { text: string; callback_data?: string; url?: string }[][] = [];
  for (let i = 0; i < btns.length; i += 4) rows.push(btns.slice(i, i + 4));
  if (orderId) rows.push([{ text: "Открыть в админке", url: `${site.url}/admin/orders/${orderId}` }]);
  return { inline_keyboard: rows };
}

/**
 * Нажатие кнопки: отметить/снять i-й пункт прямо в тексте сообщения — остальное (детали, группы,
 * сроки) не трогаем. Работает и со старыми сообщениями (с эмодзи), отправленными до 18.12.
 */
export function toggleChecklist(text: string, i: number): { text: string; done: boolean[] } | null {
  const rows = text.split("\n");
  const marks: number[] = [];
  rows.forEach((r, k) => {
    if (/^(⬜|✅) \d+\. /u.test(r)) marks.push(k);
  });
  if (!(i >= 0 && i < marks.length)) return null;
  const k = marks[i];
  rows[k] = (rows[k].startsWith(DONE) ? OPEN : DONE) + rows[k].slice(rows[k].startsWith(DONE) ? DONE.length : OPEN.length);
  const done = marks.map((m) => rows[m].startsWith(DONE));
  const n = done.filter(Boolean).length;
  const total = marks.length;
  const last = rows.map((r, idx) => [r, idx] as const).filter(([r]) => DONE_LINE.test(r)).pop();
  const line = n === total ? `Всё готово: ${n} из ${total}` : `Готово: ${n} из ${total}`;
  if (last) rows[last[1]] = line;
  else rows.push("", line);
  return { text: rows.join("\n"), done };
}

/** Разобрать сообщение обратно: пункты и отметки */
export function parseChecklist(text: string) {
  const number = text.match(/Заказ (\S+)/)?.[1] ?? "";
  const lines: string[] = [];
  const done: boolean[] = [];
  for (const row of text.split("\n")) {
    const m = row.match(/^(⬜|✅) \d+\. (.+)$/u);
    if (m) {
      done.push(m[1] === DONE);
      lines.push(m[2]);
    }
  }
  return { number, lines, done };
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
  const { entries } = printPlan(o.items);
  if (!entries.length) return;
  const done = entries.map(() => false);
  const paid = o.paidAt ?? new Date();
  const meta = [...(o.createdAt ? [`Оформлен: ${fmtDateTime(o.createdAt)}`] : []), `Готовность: до ${fmtDate(readyBy(paid))}`];
  let text = checklistText(o.number, entries, done, meta);
  // лимит Telegram — 4096 символов: при огромном заказе детали сворачиваем в строку
  if (text.length > 4000) text = checklistText(o.number, entries.map((j) => ({ ...j, title: j.sub.length ? `${j.title} (${j.sub.join(", ")})` : j.title, sub: [] })), done, meta).slice(0, 4090);
  for (const chat_id of process.env.TELEGRAM_CHAT_ID.split(",").map((s) => s.trim()).filter(Boolean)) {
    await tgCall("sendMessage", { chat_id, text, reply_markup: checklistKeyboard(done, o.id) }).catch(() => false);
  }
}
