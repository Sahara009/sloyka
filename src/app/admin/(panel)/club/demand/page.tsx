import Link from "next/link";
import { db, hasDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** Спрос на модели: Россия и иностранцы отдельно (заказчик, 22.12). Бесплатные (Minies) не учитываются. */
export default async function AdminClubDemand({ searchParams }: { searchParams: Promise<{ free?: string }> }) {
  const { free } = await searchParams;
  const withFree = free === "1";
  const rows = hasDb
    ? await db().clubDownload.findMany({
        where: withFree ? {} : { via: { not: "free" } },
        select: { model: { select: { id: true, title: true } }, member: { select: { country: true } } },
      })
    : [];
  const by = new Map<string, { id: string; title: string; ru: number; intl: number }>();
  for (const r of rows) {
    const x = by.get(r.model.id) ?? { id: r.model.id, title: r.model.title, ru: 0, intl: 0 };
    if (r.member.country === "RU") x.ru++;
    else x.intl++;
    by.set(r.model.id, x);
  }
  const list = [...by.values()].sort((a, b) => b.ru + b.intl - (a.ru + a.intl) || a.title.localeCompare(b.title, "ru"));
  const sum = list.reduce((s, x) => ({ ru: s.ru + x.ru, intl: s.intl + x.intl }), { ru: 0, intl: 0 });
  const top = (key: "ru" | "intl") => [...list].filter((x) => x[key]).sort((a, b) => b[key] - a[key]).slice(0, 5);
  const Col = ({ title, items, k }: { title: string; items: typeof list; k: "ru" | "intl" }) => (
    <div className="admin-card" style={{ flex: "1 1 240px" }}>
      <h3>{title}</h3>
      {items.length ? (
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          {items.map((x) => (
            <li key={x.id}>
              {x.title} — {x[k]}
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted small">Пока пусто.</p>
      )}
    </div>
  );
  return (
    <>
      <p>
        <Link href="/admin/club">← Модели</Link> · <Link href="/admin/club/members">Участники</Link>
      </p>
      <h1>SLOYKA CLUB — спрос на модели</h1>
      <p className="muted small">
        Сколько раз модель взяли участники из России и из других стран (страна — та, что указана при регистрации).{" "}
        {withFree ? (
          <>
            С бесплатными. <Link href="/admin/club/demand">Без бесплатных</Link>
          </>
        ) : (
          <>
            Бесплатные (Minies) не считаются. <Link href="/admin/club/demand?free=1">Показать с бесплатными</Link>
          </>
        )}
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "12px 0" }}>
        <Col title={`Топ Россия (всего ${sum.ru})`} items={top("ru")} k="ru" />
        <Col title={`Топ иностранцы (всего ${sum.intl})`} items={top("intl")} k="intl" />
      </div>
      <table className="admin-table">
        <thead>
          <tr>
            <th>Модель</th>
            <th>Россия</th>
            <th>Иностранцы</th>
            <th>Всего</th>
          </tr>
        </thead>
        <tbody>
          {list.map((x) => (
            <tr key={x.id}>
              <td>
                <Link href={`/admin/club/${x.id}`}>{x.title}</Link>
              </td>
              <td>{x.ru || "—"}</td>
              <td>{x.intl || "—"}</td>
              <td>{x.ru + x.intl}</td>
            </tr>
          ))}
          {!list.length && (
            <tr>
              <td colSpan={4} className="muted">
                Пока никто ничего не брал.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
