import Link from "next/link";
import { notFound } from "next/navigation";
import { products } from "@/data/products";
import { db, hasDb } from "@/lib/server/db";
import { Photo } from "@/components/ui/Photo";
import { PhotoUploader } from "@/components/admin/PhotoUploader";
import { deleteProductPhoto, movePhoto, toggleCover, toggleStaticPhoto } from "../../../../upload-actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ msg?: string }> };

/** Фото товара: загрузить свои (с компьютера или телефона), выбрать обложку, скрыть старые фото из файлов сайта */
export default async function ProductPhotos({ params, searchParams }: Props) {
  if (!hasDb) notFound();
  const { slug } = await params;
  const { msg } = await searchParams;
  const product = products.find((p) => p.slug === slug) ?? (await db().product.findUnique({ where: { slug } }));
  if (!product) notFound();
  const rows = await db().productPhoto.findMany({ where: { slug }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  const uploaded = rows.filter((r) => !r.hidden && r.src.startsWith("/uploads/"));
  const hidden = new Set(rows.filter((r) => r.hidden).map((r) => r.src));
  const p = product as { image?: string | null; cover?: string; gallery?: string[] };
  const own = [p.image, p.cover, ...(p.gallery ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);

  return (
    <>
      <Link href="/admin/products" className="more">
        ← Все товары
      </Link>
      <h1>Фото: {product.name}</h1>
      {msg && <p className={msg.startsWith("Ошибка") ? "error" : "admin-ok"}>{msg}</p>}
      <p className="admin-note">
        Загруженные фото встают в галерею на странице товара первыми. Сайт сам уменьшает их до 1600 px и сжимает, с телефона
        можно грузить прямо с камеры. «Обложка» — фото на карточке в каталоге. Кадр обложки можно поправить в разделе «Фото».
      </p>
      <PhotoUploader kind="product" target={slug} />

      <h2>Загруженные</h2>
      {uploaded.length === 0 && <p className="muted">Пока нет.</p>}
      <ul className="admin-gallery">
        {uploaded.map((r, i) => (
          <li key={r.id}>
            <Photo src={r.src} alt="" />
            {r.isCover && <span className="pill">обложка</span>}
            <div className="admin-inline">
              <form action={toggleCover}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn btn--sm btn--ghost">{r.isCover ? "Снять обложку" : "Обложка"}</button>
              </form>
              {i > 0 && (
                <form action={movePhoto}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="dir" value="up" />
                  <button className="btn btn--sm btn--ghost" aria-label="Левее">←</button>
                </form>
              )}
              {i < uploaded.length - 1 && (
                <form action={movePhoto}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="dir" value="down" />
                  <button className="btn btn--sm btn--ghost" aria-label="Правее">→</button>
                </form>
              )}
              <form action={deleteProductPhoto}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn btn--sm btn--ghost">Удалить</button>
              </form>
            </div>
          </li>
        ))}
      </ul>

      {own.length > 0 && (
        <>
          <h2>Из файлов сайта</h2>
          <p className="muted small">Старые фото (например, со скринов) можно скрыть — они пропадут со страницы товара и из каталога.</p>
          <ul className="admin-gallery">
            {own.map((src) => (
              <li key={src} className={hidden.has(src) ? "is-hidden" : ""}>
                <Photo src={src} alt="" />
                {hidden.has(src) && <span className="pill">скрыто</span>}
                <form action={toggleStaticPhoto}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="src" value={src} />
                  <button className="btn btn--sm btn--ghost">{hidden.has(src) ? "Вернуть" : "Скрыть"}</button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
