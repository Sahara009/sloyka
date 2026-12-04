"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { deleteImage } from "@/lib/server/uploads";

const backTo = (slug: string, msg: string) => redirect(`/admin/products/${encodeURIComponent(slug)}/photos?msg=${encodeURIComponent(msg)}`);
const done = (slug: string, msg: string) => {
  revalidatePath("/", "layout");
  backTo(slug, msg);
};

/** Скрыть фото из файлов сайта со страницы товара / вернуть его */
export async function toggleStaticPhoto(fd: FormData) {
  await requireAdmin();
  const slug = String(fd.get("slug")), src = String(fd.get("src"));
  if (!src.startsWith("/")) backTo(slug, "Ошибка");
  const row = await db().productPhoto.findFirst({ where: { slug, src, hidden: true } });
  if (row) await db().productPhoto.delete({ where: { id: row.id } });
  else await db().productPhoto.create({ data: { slug, src, hidden: true } });
  done(slug, row ? "Фото вернули на сайт" : "Фото скрыто с сайта");
}

/** Сделать загруженное фото обложкой в каталоге (или снять) */
export async function toggleCover(fd: FormData) {
  await requireAdmin();
  const p = await db().productPhoto.findUnique({ where: { id: String(fd.get("id")) } });
  if (!p) redirect("/admin/products");
  await db().productPhoto.updateMany({ where: { slug: p!.slug }, data: { isCover: false } });
  if (!p!.isCover) await db().productPhoto.update({ where: { id: p!.id }, data: { isCover: true } });
  done(p!.slug, p!.isCover ? "Обложка — снова как в файлах сайта" : "Теперь это обложка в каталоге");
}

/** Подвинуть загруженное фото левее/правее в галерее */
export async function movePhoto(fd: FormData) {
  await requireAdmin();
  const p = await db().productPhoto.findUnique({ where: { id: String(fd.get("id")) } });
  if (!p) redirect("/admin/products");
  const list = await db().productPhoto.findMany({ where: { slug: p!.slug, hidden: false }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  const i = list.findIndex((x) => x.id === p!.id);
  const j = i + (fd.get("dir") === "up" ? -1 : 1);
  if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
  await db().$transaction(list.map((x, k) => db().productPhoto.update({ where: { id: x.id }, data: { sort: k + 1 } })));
  done(p!.slug, "Порядок сохранён");
}

export async function deleteProductPhoto(fd: FormData) {
  await requireAdmin();
  const p = await db().productPhoto.findUnique({ where: { id: String(fd.get("id")) } });
  if (!p) redirect("/admin/products");
  await db().productPhoto.delete({ where: { id: p!.id } });
  await deleteImage(p!.src);
  done(p!.slug, "Фото удалено");
}

export async function deleteOrderPhoto(fd: FormData) {
  await requireAdmin();
  const p = await db().orderPhoto.findUnique({ where: { id: String(fd.get("id")) } });
  if (!p) redirect("/admin/orders");
  await db().orderPhoto.delete({ where: { id: p!.id } });
  await deleteImage(p!.src);
  revalidatePath(`/admin/orders/${p!.orderId}`);
  redirect(`/admin/orders/${p!.orderId}#photos`);
}
