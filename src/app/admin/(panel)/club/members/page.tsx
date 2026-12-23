import Link from "next/link";
import { db, hasDb } from "@/lib/server/db";
import { activeTier } from "@/lib/club/rules";
import { grantClub } from "../../../club-actions";
import { dateFmt } from "../../../labels";

export default async function AdminClubMembers({ searchParams }: { searchParams: Promise<{ msg?: string; q?: string }> }) {
  const { msg, q } = await searchParams;
  const list = hasDb
    ? await db().clubMember.findMany({
        where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { licenseNo: { contains: q.toUpperCase() } }] } : {},
        orderBy: { createdAt: "desc" },
        take: 300,
        include: { _count: { select: { downloads: true } }, payments: { where: { status: "paid" }, select: { id: true } } },
      })
    : [];
  return (
    <>
      <p>
        <Link href="/admin/club">← Модели</Link> · <Link href="/admin/club/demand">Спрос: Россия и иностранцы →</Link>
      </p>
      <h1>SLOYKA CLUB — участники</h1>
      {msg && <p className="admin-note">{msg}</p>}
      <form style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        <input name="q" defaultValue={q ?? ""} placeholder="Почта или номер лицензии SC-…" className="input" />
        <button className="btn btn--sm">Найти</button>
      </form>
      <p className="muted small">Номер лицензии из слитого файла ищется здесь же — по нему видно, кому и когда выданы файлы.</p>
      <table className="admin-table">
        <thead>
          <tr>
            <th>Почта</th>
            <th>Лицензия</th>
            <th>Страна</th>
            <th>Тариф</th>
            <th>Получено</th>
            <th>Оплат</th>
            <th>С нами с</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((m) => {
            const tier = activeTier(m);
            return (
              <tr key={m.id}>
                <td>{m.email}</td>
                <td>{m.licenseNo}</td>
                <td>{m.country}</td>
                <td>{tier ? `Личная до ${dateFmt.format(m.paidUntil!)}` : "—"}</td>
                <td>{m._count.downloads ? <Link href={`/admin/club/members/${m.id}`}>{m._count.downloads} →</Link> : 0}</td>
                <td>{m.payments.length}</td>
                <td>{dateFmt.format(m.createdAt)}</td>
                <td>
                  <form action={grantClub} style={{ display: "flex", gap: 6 }}>
                    <input type="hidden" name="id" value={m.id} />
                    <button className="btn btn--sm btn--ghost" title="Включить или продлить Личную на 1 календарный месяц вручную">
                      +1 месяц
                    </button>
                    {tier && (
                      <button className="btn btn--sm btn--ghost" name="off" value="1">
                        Выключить
                      </button>
                    )}
                  </form>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
