"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { imageSizes } from "@/data/images";
import { requireAdmin } from "@/lib/server/auth";
import { db, hasDb } from "@/lib/server/db";

const back = (msg: string) => redirect(`/admin/photos?msg=${encodeURIComponent(msg)}`);

/** Кадр можно сохранить для фото из файлов сайта или для фото, загруженного в админке */
async function photoSrc(fd: FormData) {
  const src = String(fd.get("src") ?? "");
  if (src.startsWith("/photos/") && imageSizes[src]) return src;
  if (src.startsWith("/uploads/") && hasDb && (await db().productPhoto.findFirst({ where: { src } }))) return src;
  return null;
}

/** Сохранить кадр фото — сайт сразу показывает новый кадр в каталоге и на главной */
export async function savePhotoFrame(fd: FormData) {
  await requireAdmin();
  if (!hasDb) back("Ошибка: база не подключена");
  const src = await photoSrc(fd);
  const [left, top, size] = ["l", "t", "s"].map((k) => Number(fd.get(k)));
  const ok = [left, top, size].every(Number.isFinite) && size >= 0.1 && size <= 3 && Math.abs(left) <= 2 && Math.abs(top) <= 3;
  if (!src || !ok) back("Ошибка: кадр не сохранён");
  await db().photoFrame.upsert({ where: { src: src! }, update: { left, top, size }, create: { src: src!, left, top, size } });
  revalidatePath("/", "layout");
  back("Кадр сохранён — на сайте уже новый");
}

/** Вернуть кадр «как было» (из файла сайта) */
export async function resetPhotoFrame(fd: FormData) {
  await requireAdmin();
  const src = await photoSrc(fd);
  if (src && hasDb) await db().photoFrame.deleteMany({ where: { src } });
  revalidatePath("/", "layout");
  back("Кадр возвращён как был");
}
