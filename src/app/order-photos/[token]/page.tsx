import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db, hasDb } from "@/lib/server/db";
import { Photo } from "@/components/ui/Photo";
import { fmtDateTime } from "@/lib/order-dates";
import { ORDER_PHOTO_DAYS } from "@/lib/server/order-photos";

export const metadata: Metadata = { title: "Фото заказа перед отправкой", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Страница для покупателя по секретной ссылке: как выглядел заказ перед отправкой, с датой и временем съёмки.
 * Ссылку знает только покупатель (и мы) — в ней случайный ключ, по номеру заказа страницу не найти.
 */
export default async function OrderPhotos({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!hasDb || !/^[\w-]{16,}$/.test(token)) notFound();
  const order = await db().order.findUnique({
    where: { photoToken: token },
    select: { number: true, photos: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();

  return (
    <div className="container page order-photos">
      <h1>Заказ {order.number}: фото перед отправкой</h1>
      {order.photos.length === 0 ? (
        <p className="muted">Фото пока нет — добавим перед отправкой.</p>
      ) : (
        <>
          <p className="muted">
            Так заказ выглядел, когда мы его упаковали. Если в дороге что-то случится, эти фото помогут разобраться со СДЭК.
            Фото хранятся {ORDER_PHOTO_DAYS === 365 ? "год" : `${ORDER_PHOTO_DAYS} дней`}.
          </p>
          <ul className="order-photos__list">
            {order.photos.map((p) => (
              <li key={p.id}>
                <a href={p.src} target="_blank" rel="noreferrer">
                  <Photo src={p.src} alt={`Заказ ${order.number}`} />
                </a>
                <span className="muted small">Снято: {fmtDateTime(p.createdAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
