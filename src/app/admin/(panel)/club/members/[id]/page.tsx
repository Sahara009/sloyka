import Link from "next/link";
import { notFound } from "next/navigation";
import { db, hasDb } from "@/lib/server/db";
import { activeTier } from "@/lib/club/rules";
import { dateFmt } from "../../../../labels";

export const dynamic = "force-dynamic";

const VIA: Record<string, string> = { limit: "подписка", extra: "доп. билет", free: "бесплатно", exclusive: "эксклюзив" };

/** Карточка участника клуба: какие модели взял (22.12 — заказчик хочет видеть спрос) */
export default async function AdminClubMember({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasDb) notFound();
  const m = await db().clubMember.findUnique({
    where: { id },
    include: {
      downloads: { orderBy: { createdAt: "desc" }, include: { model: { select: { id: true, title: true } } } },
      payments: { where: { status: "paid" }, orderBy: { paidAt: "desc" } },
    },
  });
  if (!m) notFound();
  const tier = activeTier(m);
  return (
    <>
      <p>
        <Link href="/admin/club/members">← Участники</Link> · <Link href="/admin/club/demand">Спрос →</Link>
      </p>
      <h1>{m.email}</h1>
      <p className="muted small">
        Лицензия {m.licenseNo} · страна {m.country} · {tier ? `Личная до ${dateFmt.format(m.paidUntil!)}` : "без подписки"} · с нами с {dateFmt.format(m.createdAt)}
      </p>

      <h2>Модели ({m.downloads.length})</h2>
      {m.downloads.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Модель</th>
              <th>За что</th>
              <th>Когда</th>
              <th>Скачал по ссылке</th>
            </tr>
          </thead>
          <tbody>
            {m.downloads.map((d) => {
              const hits = Array.isArray(d.linkHits) ? (d.linkHits as { at?: string }[]) : [];
              const last = hits.at(-1)?.at;
              return (
                <tr key={d.id}>
                  <td>
                    <Link href={`/admin/club/${d.model.id}`}>{d.model.title}</Link>
                  </td>
                  <td>{VIA[d.via] ?? d.via}</td>
                  <td>{dateFmt.format(d.createdAt)}</td>
                  <td>
                    {hits.length ? `${hits.length} раз, последний ${dateFmt.format(new Date(last!))}` : "ещё не скачивал"}
                    {d.error && <span className="muted small"> · ошибка письма: {d.error}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="muted">Пока ничего не брал.</p>
      )}

      <h2>Оплаты ({m.payments.length})</h2>
      {m.payments.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Когда</th>
              <th>Что</th>
              <th>Сумма</th>
            </tr>
          </thead>
          <tbody>
            {m.payments.map((p) => (
              <tr key={p.id}>
                <td>{dateFmt.format(p.paidAt ?? p.createdAt)}</td>
                <td>{p.kind === "extra" ? "доп. билет" : "подписка"}</td>
                <td>
                  {p.amount ?? "—"} {p.currency}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">Оплат нет.</p>
      )}
    </>
  );
}
