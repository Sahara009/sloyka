/*
 * Отчёт по продажам клуба по месяцам — для расчёта доли разработчика (10 % с продаж лицензий).
 * Чистые функции: считают и на сервере, и в тестах.
 */
export const LAVA_FEE = 0.08; // комиссия Lava.top
export const DEV_SHARE = 0.1; // доля разработчика

type Pay = { amount: number | null; currency: string; status: string; kind: string; paidAt: Date | null; createdAt: Date };
export type Rates = Record<string, number>; // сколько рублей в 1 единице валюты (RUB = 1)

export type MonthRow = {
  month: string; // YYYY-MM (по Москве)
  count: number;
  subs: number;
  extras: number;
  byCurrency: Record<string, number>; // оборот в каждой валюте
  grossRub: number | null; // оборот в рублях (null — нет курса для какой-то валюты)
  netRub: number | null; // после комиссии Lava
  shareGross: number | null; // 10 % от оборота
  shareNet: number | null; // 10 % от суммы после комиссии
};

/** Месяц оплаты по московскому времени */
export const monthMsk = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 7);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Оплаченные платежи (возвраты и неудачные не считаются), по месяцам — новые сверху */
export function monthlyReport(payments: Pay[], rates: Rates): MonthRow[] {
  const map = new Map<string, MonthRow & { missingRate: boolean; rub: number }>();
  for (const p of payments) {
    if (p.status !== "paid" || !p.amount || p.amount <= 0) continue;
    const month = monthMsk(p.paidAt ?? p.createdAt);
    let row = map.get(month);
    if (!row) {
      row = { month, count: 0, subs: 0, extras: 0, byCurrency: {}, grossRub: 0, netRub: 0, shareGross: 0, shareNet: 0, missingRate: false, rub: 0 };
      map.set(month, row);
    }
    row.count++;
    if (p.kind === "subscription") row.subs++;
    else row.extras++;
    const cur = (p.currency || "RUB").toUpperCase();
    row.byCurrency[cur] = r2((row.byCurrency[cur] ?? 0) + p.amount);
    const rate = cur === "RUB" ? 1 : rates[cur];
    if (rate) row.rub += p.amount * rate;
    else row.missingRate = true;
  }
  return [...map.values()]
    .sort((a, b) => b.month.localeCompare(a.month))
    .map(({ missingRate, rub, ...row }) => {
      if (missingRate) return { ...row, grossRub: null, netRub: null, shareGross: null, shareNet: null };
      const net = rub * (1 - LAVA_FEE);
      return { ...row, grossRub: r2(rub), netRub: r2(net), shareGross: r2(rub * DEV_SHARE), shareNet: r2(net * DEV_SHARE) };
    });
}

/** Курсы ЦБ (рублей за 1 USD / EUR) — для пересчёта; без сети вернёт пусто */
export async function cbrRates(): Promise<Rates> {
  try {
    const res = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", { next: { revalidate: 3600 } } as RequestInit);
    if (!res.ok) return {};
    const j = (await res.json()) as { Valute?: Record<string, { Value: number; Nominal: number }> };
    const out: Rates = {};
    for (const c of ["USD", "EUR"]) {
      const v = j.Valute?.[c];
      if (v?.Value && v.Nominal) out[c] = v.Value / v.Nominal;
    }
    return out;
  } catch {
    return {};
  }
}
