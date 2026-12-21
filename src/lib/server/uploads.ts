import "server-only";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

/*
 * Загруженные файлы (фото товаров и фото заказов) лежат вне сборки сайта, чтобы не пропадали при обновлении:
 * UPLOAD_DIR (на сервере — /var/www/sloyka-uploads), локально — папка uploads в проекте.
 * Отдаются по адресу /uploads/… (src/app/uploads/[...path]/route.ts).
 */
export const uploadDir = () => process.env.UPLOAD_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads");

/** Пускаем только картинки: проверяем первые байты файла, а не расширение */
export function imageType(buf: Buffer): "webp" | "jpg" | "png" | null {
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.toString("hex", 0, 8) === "89504e470d0a1a0a") return "png";
  return null;
}

export const MAX_UPLOAD = 3 * 1024 * 1024;

/**
 * Сохранить картинку. В имени файла — размер в пикселях (…-1600x1200.webp): по нему сайт ставит
 * ширину и высоту фото, чтобы страница не прыгала при загрузке.
 */
export async function saveImage(subdir: string, buf: Buffer, w: number, h: number): Promise<string> {
  const ext = imageType(buf);
  if (!ext) throw new Error("Это не картинка (нужен JPG, PNG или WebP)");
  if (buf.length > MAX_UPLOAD) throw new Error("Файл слишком большой");
  const safe = subdir.replace(/[^a-z0-9/_-]/gi, "");
  const name = `${Date.now().toString(36)}${randomBytes(4).toString("hex")}-${Math.round(w)}x${Math.round(h)}.${ext}`;
  const dir = path.join(/*turbopackIgnore: true*/ uploadDir(), safe);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buf);
  return `/uploads/${safe}/${name}`;
}

/** Удалить загруженный файл по его адресу /uploads/… (чужие пути не трогаем) */
export async function deleteImage(src: string) {
  src = src.split("#")[0];
  if (!src.startsWith("/uploads/") || src.includes("..")) return;
  await rm(path.join(/*turbopackIgnore: true*/ uploadDir(), src.slice("/uploads/".length)), { force: true });
}

export async function deleteDir(rel: string) {
  if (rel.includes("..") || !rel) return;
  await rm(path.join(/*turbopackIgnore: true*/ uploadDir(), rel), { recursive: true, force: true });
}
