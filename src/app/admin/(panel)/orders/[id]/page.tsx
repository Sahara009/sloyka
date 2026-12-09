import Link from "next/link";
import { contactLabels, contactLink, type ContactVia } from "@/lib/contact";
import { notFound } from "next/navigation";
import { db, hasDb } from "@/lib/server/db";
import { formatPrice } from "@/lib/format";
import { boxes as boxList } from "@/data/shipping";
import { cdekShipmentAction, refundOrder, updateOrder, updateOrderPacking } from "../../../actions";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { cdekConfigured } from "@/lib/integrations/delivery";
import { fmtDate, fmtDateTime, readyBy } from "@/lib/order-dates";
import { PackingEditor } from "@/components/admin/PackingEditor";
import { PhotoUploader } from "@/components/admin/PhotoUploader";
import { ShareLink } from "@/components/admin/ShareLink";
import { Photo } from "@/components/ui/Photo";
import { deleteOrderPhoto } from "../../../upload-actions";
import { shareLink } from "@/lib/contact";
import { site } from "@/lib/format";
import { deliveryLabels, paymentLabels, statusLabels } from "../../../labels";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ refund?: string; cdek?: string; saved?: string }> };

export default async function AdminOrder({ params, searchParams }: Props) {
  if (!hasDb) notFound();
  const { id } = await params;
  const { refund: refundMsg, cdek: cdekMsg, saved } = await searchParams;
  const order = await db().order.findUnique({ where: { id }, include: { items: true, photos: { orderBy: { createdAt: "asc" } } } });
  if (!order) notFound();
  const total = order.amount + (order.deliveryPrice ?? 0);
  const refundLeft = total - order.refunded;
  const photosUrl = order.photoToken ? `${site.url}/order-photos/${order.photoToken}` : null;
  const shareText = `Здравствуйте! Это Sloyka. Ваш заказ ${order.number} упакован, вот фото перед отправкой:`;

  return (
    <>
      <Link href="/admin/orders" className="more">
        ← Все заказы
      </Link>
      <h1>
        Заказ {order.number} <span className={`pill pill--${order.status.toLowerCase()}`}>{statusLabels[order.status]}</span>
      </h1>
      <p className="muted">
        Оформлен: {fmtDateTime(order.createdAt)}
        {order.paidAt && (
          <>
            {" · "}Оплачен: {fmtDateTime(order.paidAt)}
            {" · "}
            <b>Готовность: до {fmtDate(readyBy(order.paidAt))}</b>
          </>
        )}
      </p>

      <div className="admin-grid">
        <section className="admin-box">
          <h2>Состав</h2>
          <table className="admin-table">
            <tbody>
              {order.items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <b>{i.name}</b>
                    {i.details.length > 0 && <div className="muted small">{i.details.join(" · ")}</div>}
                  </td>
                  <td>× {i.qty}</td>
                  <td>{formatPrice(i.price * i.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="admin-total">
            Товары: {formatPrice(order.amount)}
            {order.deliveryPrice ? ` + доставка СДЭК ${formatPrice(order.deliveryPrice)}` : ""} · к оплате: <b>{formatPrice(total)}</b>
          </p>

          <h2>Оплата</h2>
          <p>
            {order.paymentStatus ? paymentLabels[order.paymentStatus] ?? order.paymentStatus : "оплата не создавалась"}
            {order.refunded > 0 && <> · возвращено {formatPrice(order.refunded)}</>}
            {order.paymentId && <span className="muted small"><br />ЮKassa: {order.paymentId}</span>}
          </p>
          {refundMsg && (
            <p className={refundMsg.startsWith("ok") ? "admin-ok" : "error"}>
              {refundMsg === "ok-full" ? "Деньги возвращены полностью, заказ отменён." : refundMsg === "ok" ? "Частичный возврат отправлен." : refundMsg}
            </p>
          )}
          {order.paymentStatus === "succeeded" && refundLeft > 0 && (
            <details className="admin-refund">
              <summary>Вернуть деньги</summary>
              <form action={refundOrder} className="admin-form">
                <input type="hidden" name="id" value={order.id} />
                <label className="field">
                  <span>Сумма, ₽ (можно частично, максимум {formatPrice(refundLeft)})</span>
                  <input name="amount" type="number" min={1} max={refundLeft} defaultValue={refundLeft} required />
                </label>
                <label className="field">
                  <span>Причина (увидит покупатель в чеке)</span>
                  <input name="reason" placeholder="Например: отмена заказа" />
                </label>
                <label className="check">
                  <input type="checkbox" name="confirm" required />
                  <span>Подтверждаю возврат — деньги уйдут покупателю, отменить нельзя</span>
                </label>
                <button className="btn btn--sm">Вернуть через ЮKassa</button>
              </form>
            </details>
          )}
        </section>

        <section className="admin-box">
          <h2>Покупатель</h2>
          <p>
            {order.customerName}
            <br />
            <a href={`tel:${order.phone}`}>{order.phone}</a>
            <br />
            <a href={`mailto:${order.email}`}>{order.email}</a>
            {order.contactVia && (
              <>
                <br />
                <span className="muted">
                  Удобнее: {contactLabels[order.contactVia as ContactVia] ?? order.contactVia}
                  {order.contactHandle ? ` ${order.contactHandle}` : ""}
                </span>
              </>
            )}
          </p>
          <p className="admin-inline">
            {(Object.keys(contactLabels) as ContactVia[]).map((v) => {
              const link = contactLink(v, order.phone, v === order.contactVia ? order.contactHandle : null);
              return link ? (
                <a key={v} className={`btn btn--sm${v === order.contactVia ? "" : " btn--ghost"}`} href={link} target="_blank" rel="noreferrer">
                  {contactLabels[v]}
                </a>
              ) : null;
            })}
          </p>
          <h2>Доставка</h2>
          <p>
            {deliveryLabels[order.deliveryMethod] ?? order.deliveryMethod}
            {order.deliveryQuote && <span className="muted"> · на сайте: {order.deliveryQuote}</span>}
            <br />
            {[order.deliveryCity, order.deliveryAddress].filter(Boolean).join(", ") || <span className="muted">адрес не указан</span>}
          </p>
          <h2>Упаковка</h2>
          <p className="muted small">
            Сайт подобрал коробки по весу и габаритам. Если собрали по-другому — поменяйте, добавьте или уберите коробку и сохраните: вес пересчитается для СДЭК.
          </p>
          <form action={updateOrderPacking} className="admin-inline">
            <input type="hidden" name="id" value={order.id} />
            <PackingEditor
              boxes={boxList.map(({ id, name, length, width, height }) => ({ id, name, length, width, height }))}
              initial={Array.isArray(order.packing) ? (order.packing as { box: string; weight: number }[]) : [{ box: "M", weight: order.weight ?? 0 }]}
            />
            <button className="btn btn--sm">Сохранить</button>
          </form>
          {order.deliveryMethod.startsWith("cdek-") && cdekConfigured() && (
            <div id="cdek">
              <h2>Отправление СДЭК</h2>
              {cdekMsg && <p className={cdekMsg.startsWith("Ошибка") || cdekMsg.startsWith("СДЭК не") ? "error" : "admin-ok"}>{cdekMsg}</p>}
              <p>
                {order.cdekUuid
                  ? order.cdekState === "INVALID"
                    ? "СДЭК не принял заказ"
                    : order.trackNumber && order.cdekState === "SUCCESSFUL"
                      ? `Создано, номер СДЭК ${order.trackNumber}`
                      : "Отправлено в СДЭК, ждём номер"
                  : order.cdekState === "CANCELLED"
                    ? "Отправление отменено"
                    : "Ещё не создано"}
                {order.cdekError && <span className="error small"><br />{order.cdekError}</span>}
              </p>
              <p className="muted small">
                Создаётся с оплатой доставки получателем по коробкам выше. Поменяли коробку после создания — отмените и создайте заново.
                Посылку сдать в пункт СДЭК, наклейку печатают там.
              </p>
              <div className="admin-inline">
                {!order.cdekUuid && order.paymentStatus === "succeeded" && (
                  <form action={cdekShipmentAction}>
                    <input type="hidden" name="id" value={order.id} />
                    <input type="hidden" name="op" value="create" />
                    <button className="btn btn--sm">{order.cdekTries > 0 ? "Создать заново" : "Создать в СДЭК"}</button>
                  </form>
                )}
                {order.cdekUuid && (
                  <form action={cdekShipmentAction}>
                    <input type="hidden" name="id" value={order.id} />
                    <input type="hidden" name="op" value="refresh" />
                    <SubmitButton className="btn btn--sm btn--ghost" pendingText="Спрашиваю СДЭК…">Обновить статус</SubmitButton>
                  </form>
                )}
              </div>
              {order.cdekUuid && (
                <details className="admin-refund">
                  <summary>Отменить отправление</summary>
                  <form action={cdekShipmentAction} className="admin-form">
                    <input type="hidden" name="id" value={order.id} />
                    <input type="hidden" name="op" value="cancel" />
                    <label className="check">
                      <input type="checkbox" name="confirm" required />
                      <span>Отменить заказ в СДЭК (только пока посылку не сдали в пункт)</span>
                    </label>
                    <button className="btn btn--sm">Отменить в СДЭК</button>
                  </form>
                </details>
              )}
            </div>
          )}
          {order.comment && (
            <>
              <h2>Комментарий</h2>
              <p>{order.comment}</p>
            </>
          )}

          <form action={updateOrder} className="admin-form" key={`${order.status}|${order.trackNumber ?? ""}`}>
            <input type="hidden" name="id" value={order.id} />
            <label className="field">
              <span>Статус</span>
              <select name="status" defaultValue={order.status}>
                {Object.entries(statusLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Трек-номер</span>
              <input name="trackNumber" defaultValue={order.trackNumber ?? ""} placeholder="СДЭК / Ozon" />
            </label>
            <SubmitButton>Сохранить</SubmitButton>
            {saved && <p className="admin-note" role="status">Статус сохранён: {statusLabels[order.status]}</p>}
          </form>
        </section>
      </div>
      <section className="admin-box" id="photos">
        <h2>Фото перед отправкой</h2>
        <p className="muted small">
          Снимите заказ перед упаковкой и коробку — с телефона прямо отсюда. Фото сжимаются до ~300 КБ, у каждого дата и время.
          Покупателю уходит секретная ссылка. Через год фото удаляются сами.
        </p>
        <PhotoUploader kind="order" target={order.id} label="Добавить фото" />
        {order.photos.length > 0 && (
          <ul className="admin-gallery">
            {order.photos.map((p) => (
              <li key={p.id}>
                <a href={p.src} target="_blank" rel="noreferrer">
                  <Photo src={p.src} alt="" />
                </a>
                <span className="muted small">{fmtDateTime(p.createdAt)}</span>
                <form action={deleteOrderPhoto}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn btn--sm btn--ghost">Удалить</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {photosUrl && order.photos.length > 0 && (
          <div className="admin-share">
            <ShareLink url={photosUrl} />
            <span className="admin-inline">
              <a className="btn btn--sm" href={shareLink("telegram", order.phone, photosUrl, shareText)} target="_blank" rel="noreferrer">
                Отправить в Telegram
              </a>
              <a className="btn btn--sm" href={shareLink("whatsapp", order.phone, photosUrl, shareText)} target="_blank" rel="noreferrer">
                Отправить в WhatsApp
              </a>
            </span>
          </div>
        )}
      </section>
    </>
  );
}
