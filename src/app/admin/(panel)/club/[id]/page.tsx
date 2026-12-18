import Link from "next/link";
import { notFound } from "next/navigation";
import { db, hasDb } from "@/lib/server/db";
import { BADGES, CATEGORIES } from "@/lib/club/rules";
import { filesOf } from "@/lib/club/server";
import { PhotoUploader } from "@/components/admin/PhotoUploader";
import { ClubFileUploader } from "@/components/admin/ClubFileUploader";
import { deleteClubFile, deleteClubImage, makeMainImage, saveClubModel } from "../../../club-actions";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} МБ`;

export default async function AdminClubModel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  if (!hasDb) notFound();
  const { id } = await params;
  const { msg } = await searchParams;
  const m = await db().clubModel.findUnique({ where: { id }, include: { _count: { select: { downloads: true } } } });
  if (!m) notFound();
  const files = filesOf(m.files);
  const total = files.reduce((a, f) => a + f.size, 0);
  return (
    <>
      <p>
        <Link href="/admin/club">← Все модели</Link>
        {m.active && (
          <>
            {" "}
            · <Link href={`/club/models/${m.slug}`}>Открыть на сайте →</Link>
          </>
        )}
      </p>
      <h1>{m.title}</h1>
      {msg && <p className="admin-note">{msg}</p>}

      <section className="admin-form">
        <h2>Файлы (STL, 3MF)</h2>
        <p className="muted small">
          Хранятся закрыто. Покупателю приходит письмо-подтверждение с личной ссылкой на 7 дней: zip с номером лицензии в каждом
          файле, каждое скачивание записывается. Всего: {mb(total)}.
        </p>
        <ul>
          {files.map((f) => (
            <li key={f.path} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span>
                {f.name} · {mb(f.size)}
              </span>
              <form action={deleteClubFile}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="path" value={f.path} />
                <button className="btn btn--sm btn--ghost">Удалить</button>
              </form>
            </li>
          ))}
        </ul>
        <ClubFileUploader modelId={m.id} />
      </section>

      <section className="admin-form">
        <h2>Фото</h2>
        <p className="muted small">Первое — главное: на нём значки меток, оно же в каталоге.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {m.images.map((src, i) => (
            <div key={src} style={{ width: 150 }}>
              <img src={src} alt="" style={{ width: 150, height: 150, objectFit: "cover", borderRadius: 12 }} />
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                {i > 0 && (
                  <form action={makeMainImage}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="src" value={src} />
                    <button className="btn btn--sm btn--ghost">Главное</button>
                  </form>
                )}
                <form action={deleteClubImage}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="src" value={src} />
                  <button className="btn btn--sm btn--ghost">×</button>
                </form>
              </div>
            </div>
          ))}
        </div>
        <PhotoUploader kind="club" target={m.id} />
      </section>

      <form action={saveClubModel} className="admin-form" style={{ maxWidth: 720 }}>
        <h2>Описание и настройки</h2>
        <input type="hidden" name="id" value={m.id} />
        <label>
          Название
          <input name="title" defaultValue={m.title} required className="input" />
        </label>
        <label>
          Название по-английски
          <input name="titleEn" defaultValue={m.titleEn ?? ""} className="input" />
        </label>
        <label>
          Категория
          <select name="category" defaultValue={m.category}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ru}
              </option>
            ))}
          </select>
        </label>
        <label>
          Описание (абзацы — через пустую строку)
          <textarea name="description" rows={6} defaultValue={m.description ?? ""} />
        </label>
        <label>
          Описание по-английски
          <textarea name="descriptionEn" rows={6} defaultValue={m.descriptionEn ?? ""} />
        </label>
        <fieldset>
          <legend>Метки (значки на главном фото + строки в описании)</legend>
          {Object.entries(BADGES).map(([id, b]) => (
            <label key={id} style={{ display: "flex", gap: 8 }}>
              <input type="checkbox" name={`badge_${id}`} defaultChecked={m.badges.includes(id)} /> <b>{b.ru}</b> — <span className="muted small">{b.hint.ru}</span>
            </label>
          ))}
        </fieldset>
        <label style={{ display: "flex", gap: 8 }}>
          <input type="checkbox" name="free" defaultChecked={m.free} /> Бесплатно и вне лимита (MINIES)
        </label>
        <label style={{ display: "flex", gap: 8 }}>
          <input type="checkbox" name="exclusive" defaultChecked={m.exclusive} /> Эксклюзив категории — открывается после всех остальных моделей категории, стоит 1 билет
        </label>
        <label>
          Порядок в категории (меньше — выше)
          <input name="sort" type="number" defaultValue={m.sort} className="input" />
        </label>
        <label style={{ display: "flex", gap: 8 }}>
          <input type="checkbox" name="active" defaultChecked={m.active} /> Показывать в клубе
        </label>
        <button className="btn">Сохранить</button>
        <p className="muted small">Выдано участникам: {m._count.downloads}</p>
      </form>
    </>
  );
}
