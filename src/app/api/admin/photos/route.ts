import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/server/auth";
import { db, hasDb } from "@/lib/server/db";
import { deleteImage, saveImage } from "@/lib/server/uploads";
import { isSetPhoto, SET_MARK } from "@/lib/club/images";
import { cleanupOldOrderPhotos } from "@/lib/server/order-photos";
import { products } from "@/data/products";

/**
 * Загрузка фото из админки (уже сжатого в браузере).
 * kind=product → фото товара, target = slug; kind=order → фото заказа перед отправкой, target = id заказа.
 * kind=club → новое фото модели клуба; kind=club-edit → обрезанное фото вместо старого (src — какое заменить).
 * Обычный route handler, а не server action: у server action лимит 1 МБ на запрос.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "Войдите в админку заново" }, { status: 401 });
  if (!hasDb) return Response.json({ error: "База не подключена" }, { status: 400 });
  const fd = await req.formData();
  const kind = String(fd.get("kind"));
  const target = String(fd.get("target") ?? "");
  const file = fd.get("file");
  const w = Number(fd.get("w")), h = Number(fd.get("h"));
  if (!(file instanceof Blob) || !(w > 0 && h > 0)) return Response.json({ error: "Нет файла" }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());

  try {
    if (kind === "product") {
      if (!products.some((p) => p.slug === target) && !(await db().product.findUnique({ where: { slug: target } })))
        return Response.json({ error: "Товар не найден" }, { status: 404 });
      const src = await saveImage("products", buf, w, h);
      const last = await db().productPhoto.findFirst({ where: { slug: target }, orderBy: { sort: "desc" } });
      await db().productPhoto.create({ data: { slug: target, src, width: w, height: h, sort: (last?.sort ?? 0) + 1 } });
      revalidatePath("/", "layout");
      return Response.json({ ok: true, src });
    }
    if (kind === "order") {
      const order = await db().order.findUnique({ where: { id: target } });
      if (!order) return Response.json({ error: "Заказ не найден" }, { status: 404 });
      // секрет для ссылки покупателю — создаётся с первым фото
      const token = order.photoToken ?? randomBytes(16).toString("base64url");
      if (!order.photoToken) await db().order.update({ where: { id: order.id }, data: { photoToken: token } });
      const src = await saveImage(`orders/${token}`, buf, w, h);
      await db().orderPhoto.create({ data: { orderId: order.id, src, width: w, height: h } });
      await cleanupOldOrderPhotos();
      revalidatePath(`/admin/orders/${order.id}`);
      return Response.json({ ok: true, src });
    }
    if (kind === "club") {
      // фото модели SLOYKA CLUB (target — id модели)
      const m = await db().clubModel.findUnique({ where: { id: target } });
      if (!m) return Response.json({ error: "Модель не найдена" }, { status: 404 });
      const src = await saveImage("club", buf, w, h);
      await db().clubModel.update({ where: { id: m.id }, data: { images: [...m.images, src], imagesManual: true } });
      revalidatePath(`/admin/club/${m.id}`);
      revalidatePath("/club", "layout");
      return Response.json({ ok: true, src });
    }
    if (kind === "club-edit") {
      // обрезанное/выровненное фото модели клуба встаёт на место старого (пометка «комбинация» сохраняется)
      const m = await db().clubModel.findUnique({ where: { id: target } });
      if (!m) return Response.json({ error: "Модель не найдена" }, { status: 404 });
      const old = String(fd.get("src") ?? "");
      const i = m.images.indexOf(old);
      if (i < 0) return Response.json({ error: "Фото уже изменилось — обновите страницу" }, { status: 409 });
      const src = (await saveImage("club", buf, w, h)) + (isSetPhoto(old) ? SET_MARK : "");
      const images = [...m.images];
      images[i] = src;
      await db().clubModel.update({ where: { id: m.id }, data: { images, imagesManual: true } });
      await deleteImage(old); // удаляет только загруженные в админке (/uploads/…), исходные из сборки не трогает
      revalidatePath(`/admin/club/${m.id}`);
      revalidatePath("/club", "layout");
      return Response.json({ ok: true, src });
    }
    return Response.json({ error: "Неизвестный тип" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Не сохранилось" }, { status: 400 });
  }
}
