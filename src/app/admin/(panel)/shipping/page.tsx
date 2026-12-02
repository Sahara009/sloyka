import { getShippingData } from "@/lib/server/shipping";
import { capacityRows } from "@/lib/shipping";
import { hasDb } from "@/lib/server/db";
import { formatPrice } from "@/lib/format";
import { ShippingTools } from "./ShippingTools";

/**
 * Доставка: проверка упаковки, вместимость коробок (правится здесь), коробки и зоны Ozon/WB.
 * Если база подключена и заполнена (npm run db:seed) — коробки и зоны из базы.
 */
export default async function AdminShipping() {
  const { boxes, zones, capacity } = await getShippingData();
  const range = (r?: [number, number]) => (r ? `${formatPrice(r[0])} – ${formatPrice(r[1])}` : "—");

  return (
    <>
      <h1>Доставка</h1>
      <section className="admin-box">
        <h2>Как сайт выбирает коробку</h2>
        <ol className="small">
          <li>Заказ раскладывается на детали: сборка столика — подиум, ножки, вкладыш; стойка — ножки, подиумы, корона.</li>
          <li>Для каждой коробки сайт складывает, сколько места занимает каждая деталь (по таблице «Вместимость коробок» ниже).</li>
          <li>Берёт самую маленькую коробку, куда влезает весь заказ. Не влезает в одну — раскладывает по нескольким.</li>
          <li>Вес деталей + 10 % и 150 г на упаковку — и с этими коробками и весом считает цену СДЭК.</li>
        </ol>
        <p className="muted small">В конкретном заказе коробку и вес всегда можно поменять вручную — на странице заказа.</p>
      </section>

      <ShippingTools rows={capacityRows()} boxes={boxes} capacity={capacity} canSave={hasDb} />

      <section className="admin-box">
        <h2>Коробки</h2>
        <p className="muted small">Размеры внутри. Поменять размеры или добавить коробку — через меня.</p>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Коробка</th>
              <th>Внутри, см</th>
              <th>До, кг</th>
            </tr>
          </thead>
          <tbody>
            {boxes.map((b) => (
              <tr key={b.id}>
                <td>{b.name}</td>
                <td>
                  {b.length} × {b.width} × {b.height}
                </td>
                <td>{b.maxWeight / 1000}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="admin-box">
        <h2>Ozon и Wildberries: от Санкт-Петербурга</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Зона</th>
              <th>Срок, дн.</th>
              {boxes.map((b) => (
                <th key={b.id}>Ozon · {b.id}</th>
              ))}
              {boxes.map((b) => (
                <th key={b.id}>WB · {b.id}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.id}>
                <td>
                  <b>{z.title}</b>
                  {z.match.length > 0 && <div className="muted small">{z.match.slice(0, 6).join(", ")}…</div>}
                </td>
                <td>
                  {z.days[0]}–{z.days[1]}
                </td>
                {boxes.map((b) => (
                  <td key={b.id}>{range(z.ozon[b.id])}</td>
                ))}
                {boxes.map((b) => (
                  <td key={b.id}>{range(z.wb[b.id])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

    </>
  );
}
