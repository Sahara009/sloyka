"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { deleteImage } from "@/lib/server/uploads";
import { addMonth, BADGES, isCategory, mskDay } from "@/lib/club/rules";
import { deleteModelFile, filesOf } from "@/lib/club/server";
import { isSetPhoto, makeMain, moveImage, toggleSet } from "@/lib/club/images";

const back = (path: string, msg: string) => redirect(`${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}`);
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[а-яё]/g, (c) => ({ а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" })[c] ?? "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "model";

/** Новая модель (скрыта, пока не загружены файлы и фото) */
export async function createClubModel(fd: FormData) {
  await requireAdmin();
  const title = String(fd.get("title") ?? "").trim().slice(0, 120);
  const category = String(fd.get("category"));
  if (!title || !isCategory(category)) back("/admin/club", "Укажите название и категорию");
  let slug = slugify(title);
  for (let i = 2; await db().clubModel.findUnique({ where: { slug } }); i++) slug = `${slugify(title)}-${i}`;
  const m = await db().clubModel.create({ data: { title, slug, category, active: false } });
  redirect(`/admin/club/${m.id}`);
}

/** Сохранить поля модели */
export async function saveClubModel(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id"));
  const page = `/admin/club/${id}`;
  const category = String(fd.get("category"));
  const title = String(fd.get("title") ?? "").trim().slice(0, 120);
  if (!title || !isCategory(category)) back(page, "Укажите название и категорию");
  const badges = Object.keys(BADGES).filter((b) => fd.get(`badge_${b}`) === "on");
  const free = fd.get("free") === "on";
  const exclusive = fd.get("exclusive") === "on" && !free;
  const model = await db().clubModel.findUnique({ where: { id } });
  const active = fd.get("active") === "on";
  if (active && model && !filesOf(model.files).length) back(page, "Сначала загрузите файлы модели — без них её нельзя показать");
  await db().clubModel.update({
    where: { id },
    data: {
      title,
      titleEn: String(fd.get("titleEn") ?? "").trim().slice(0, 120) || null,
      description: String(fd.get("description") ?? "").trim().slice(0, 5000) || null,
      descriptionEn: String(fd.get("descriptionEn") ?? "").trim().slice(0, 5000) || null,
      category,
      badges,
      free,
      exclusive,
      active,
      sort: Number(fd.get("sort")) || 0,
      textsManual: true,
    },
  });
  revalidatePath("/club", "layout");
  back(page, "Сохранено");
}

export async function deleteClubFile(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id")), stored = String(fd.get("path"));
  const m = await db().clubModel.findUnique({ where: { id } });
  if (!m) redirect("/admin/club");
  await deleteModelFile(id, stored);
  const files = filesOf(m!.files).filter((f) => f.path !== stored);
  await db().clubModel.update({ where: { id }, data: { files, ...(files.length ? {} : { active: false }) } });
  back(`/admin/club/${id}`, "Файл удалён");
}

export async function deleteClubImage(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id")), src = String(fd.get("src"));
  const m = await db().clubModel.findUnique({ where: { id } });
  if (!m) redirect("/admin/club");
  await deleteImage(src);
  await saveImages(id, m!.images.filter((s) => s !== src));
  back(`/admin/club/${id}#photos`, "Фото удалено");
}

/** Фото — первым (главное, на нём значки меток, оно же в каталоге) */
export async function makeMainImage(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id")), src = String(fd.get("src"));
  const m = await db().clubModel.findUnique({ where: { id } });
  if (!m) redirect("/admin/club");
  await saveImages(id, makeMain(m!.images, src));
  back(`/admin/club/${id}#photos`, "Главное фото обновлено");
}

/** Сдвинуть фото влево/вправо */
export async function moveClubImage(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id")), src = String(fd.get("src"));
  const dir = fd.get("dir") === "-1" ? -1 : 1;
  const m = await db().clubModel.findUnique({ where: { id } });
  if (!m) redirect("/admin/club");
  await saveImages(id, moveImage(m!.images, src, dir));
  back(`/admin/club/${id}#photos`, "Порядок фото обновлён");
}

/** Пометка «комбинация»: на фото подпись «Вариант сборки с другими моделями» */
export async function toggleSetImage(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id")), src = String(fd.get("src"));
  const m = await db().clubModel.findUnique({ where: { id } });
  if (!m) redirect("/admin/club");
  await saveImages(id, toggleSet(m!.images, src));
  back(`/admin/club/${id}#photos`, isSetPhoto(src) ? "Пометка «комбинация» снята" : "Фото отмечено как комбинация");
}

/** Фото поменяли в админке: запоминаем, чтобы импорт при обновлении сайта их не перезаписал */
async function saveImages(id: string, images: string[]) {
  await db().clubModel.update({ where: { id }, data: { images, imagesManual: true } });
  revalidatePath("/club", "layout");
}

/** Участнику вручную: включить Личную на месяц (тест, подарок, оплата мимо Lava) или выключить */
export async function grantClub(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id"));
  const m = await db().clubMember.findUnique({ where: { id } });
  if (!m) redirect("/admin/club/members");
  if (fd.get("off") === "1") {
    await db().clubMember.update({ where: { id }, data: { paidUntil: new Date(), tier: null } });
    back("/admin/club/members", `Подписка ${m!.email} выключена`);
  }
  const now = new Date();
  const going = m!.paidUntil && m!.paidUntil > now;
  const data = going
    ? { tier: "personal", paidUntil: addMonth(m!.paidUntil!, m!.anchorDay ?? mskDay(m!.paidUntil!)) }
    : { tier: "personal", paidUntil: addMonth(now, mskDay(now)), anchorDay: mskDay(now), subscribedSince: now };
  await db().clubMember.update({ where: { id }, data });
  back("/admin/club/members", `${m!.email}: Личная продлена на месяц`);
}
