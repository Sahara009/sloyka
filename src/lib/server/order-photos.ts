import "server-only";
import { db } from "./db";
import { deleteImage } from "./uploads";

/** Фото заказов храним год (на случай спора о повреждении в дороге), потом удаляем */
export const ORDER_PHOTO_DAYS = 365;

/** Удалить фото заказов старше года — вызывается при каждой новой загрузке, отдельный планировщик не нужен */
export async function cleanupOldOrderPhotos() {
  const before = new Date(Date.now() - ORDER_PHOTO_DAYS * 864e5);
  try {
    const old = await db().orderPhoto.findMany({ where: { createdAt: { lt: before } }, take: 200 });
    for (const p of old) await deleteImage(p.src);
    if (old.length) await db().orderPhoto.deleteMany({ where: { id: { in: old.map((p) => p.id) } } });
  } catch (e) {
    console.warn("[order-photos] очистка не удалась:", e instanceof Error ? e.message : e);
  }
}
