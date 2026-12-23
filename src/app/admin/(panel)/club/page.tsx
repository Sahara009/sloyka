import Link from "next/link";
import { db, hasDb } from "@/lib/server/db";
import { CATEGORIES } from "@/lib/club/rules";
import { filesOf } from "@/lib/club/server";
import { smtpConfig } from "@/lib/club/smtp";
import { lavaReady } from "@/lib/club/lava";
import { createClubModel } from "../../club-actions";

export default async function AdminClub({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const list = hasDb ? await db().clubModel.findMany({ orderBy: [{ category: "asc" }, { exclusive: "asc" }, { sort: "asc" }, { createdAt: "asc" }], include: { _count: { select: { downloads: true } } } }) : [];
  return (
    <>
      <h1>SLOYKA CLUB — модели</h1>
      <p>
        <Link href="/admin/club/members">Участники →</Link> · <Link href="/admin/club/report">Продажи и 10 % →</Link> · <Link href="/admin/club/demand">Спрос →</Link> · <Link href="/admin/constructor">Конструктор логотипов (прототип) →</Link> · <Link href="/club">Открыть клуб →</Link>
      </p>
      <p className="muted small">
        Почта: {smtpConfig() ? "настроена" : "не настроена (SMTP_* в .env.local)"} · Оплата Lava: {lavaReady("personal") ? "подключена" : "не подключена (LAVA_* в .env.local)"}
      </p>
      {msg && <p className="admin-note">{msg}</p>}
      {CATEGORIES.map((c) => {
        const rows = list.filter((m) => m.category === c.id);
        return (
          <section key={c.id} style={{ marginTop: 24 }}>
            <h2>{c.ru}</h2>
            {rows.length ? (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Модель</th>
                    <th>Тип</th>
                    <th>Файлы</th>
                    <th>Фото</th>
                    <th>Выдано</th>
                    <th>На сайте</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.id} className={m.active ? "" : "is-done"}>
                      <td>
                        <Link href={`/admin/club/${m.id}`}>{m.title}</Link>
                      </td>
                      <td>{m.free ? "бесплатно (MINIES)" : m.exclusive ? "эксклюзив категории" : "по подписке"}</td>
                      <td>{filesOf(m.files).length}</td>
                      <td>{m.images.length}</td>
                      <td>{m._count.downloads}</td>
                      <td>{m.active ? "да" : "скрыта"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">Пока нет.</p>
            )}
          </section>
        );
      })}
      <form action={createClubModel} className="admin-form" style={{ maxWidth: 520 }}>
        <h2>Добавить модель</h2>
        <input name="title" placeholder="Название, например Classic Muffin 24" required className="input" />
        <select name="category" defaultValue="cakes">
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ru}
            </option>
          ))}
        </select>
        <button className="btn">Создать и перейти к файлам</button>
      </form>
    </>
  );
}
