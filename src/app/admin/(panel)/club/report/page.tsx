import Link from "next/link";
import { db, hasDb } from "@/lib/server/db";
import { cbrRates, DEV_SHARE, LAVA_FEE, monthlyReport, type Rates } from "@/lib/club/report";

export const dynamic = "force-dynamic";

const rub = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽`);
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** Продажи клуба по месяцам и доля разработчика 10 % */
export default async function AdminClubReport({ searchParams }: { searchParams: Promise<{ usd?: string; eur?: string }> }) {
  const sp = await searchParams;
  const auto = await cbrRates();
  // курс можно задать вручную: ?usd=83&eur=90
  const rates: Rates = { ...auto };
  for (const c of ["usd", "eur"] as const) {
    const v = Number(String(sp[c] ?? "").replace(",", "."));
    if (v > 0) rates[c.toUpperCase()] = v;
  }
  const pays = hasDb
    ? await db().clubPayment.findMany({ where: { status: "paid" }, select: { amount: true, currency: true, status: true, kind: true, paidAt: true, createdAt: true } })
    : [];
  const rows = monthlyReport(pays, rates);
  const total = rows.reduce((s, r) => s + (r.shareNet ?? 0), 0);
  return (
    <>
      <p>
        <Link href="/admin/club">← Модели</Link> · <Link href="/admin/club/members">Участники</Link>
      </p>
      <h1>SLOYKA CLUB — продажи и доля 10 %</h1>
      <p className="muted small">
        Только оплаченные платежи (возвраты не считаются), месяц — по дате оплаты, по Москве. Комиссия Lava {LAVA_FEE * 100} %, доля разработчика{" "}
        {DEV_SHARE * 100} %: от оборота и от суммы после комиссии Lava — выберите, как договорились.
      </p>
      <form style={{ display: "flex", gap: 8, alignItems: "center", margin: "12px 0", flexWrap: "wrap" }}>
        <span className="small">Курс для пересчёта в рубли:</span>
        <label className="small">
          USD <input name="usd" defaultValue={rates.USD ? rates.USD.toFixed(2) : ""} className="input" style={{ width: 90 }} />
        </label>
        <label className="small">
          EUR <input name="eur" defaultValue={rates.EUR ? rates.EUR.toFixed(2) : ""} className="input" style={{ width: 90 }} />
        </label>
        <button className="btn btn--sm">Пересчитать</button>
        <span className="muted small">{auto.USD ? "по умолчанию — курс ЦБ на сегодня" : "курс ЦБ не загрузился — впишите вручную"}</span>
      </form>
      {rows.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Месяц</th>
              <th>Покупок</th>
              <th>Подписки / доп. билеты</th>
              <th>Оборот</th>
              <th>Оборот, ₽</th>
              <th>После Lava, ₽</th>
              <th>10 % от оборота</th>
              <th>10 % после Lava</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <td>{monthName(r.month)}</td>
                <td>{r.count}</td>
                <td>
                  {r.subs} / {r.extras}
                </td>
                <td>
                  {Object.entries(r.byCurrency)
                    .map(([c, v]) => `${v.toLocaleString("ru-RU")} ${c === "RUB" ? "₽" : c}`)
                    .join(" + ")}
                </td>
                <td>{rub(r.grossRub)}</td>
                <td>{rub(r.netRub)}</td>
                <td>
                  <b>{rub(r.shareGross)}</b>
                </td>
                <td>
                  <b>{rub(r.shareNet)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">Оплат пока нет.</p>
      )}
      {rows.length > 0 && <p className="small">Всего 10 % после Lava за всё время: {rub(Math.round(total * 100) / 100)}</p>}
    </>
  );
}
