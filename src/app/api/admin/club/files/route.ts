import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/server/auth";
import { db, hasDb } from "@/lib/server/db";
import { filesOf, saveModelFile } from "@/lib/club/server";
import { isBinaryStl, readZipRaw } from "@/lib/club/files";

/** Загрузка файла модели клуба (STL / 3MF) из админки. Файлы не публичные: лежат в UPLOAD_DIR/club-files */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "Войдите в админку заново" }, { status: 401 });
  if (!hasDb) return Response.json({ error: "База не подключена" }, { status: 400 });
  const fd = await req.formData();
  const id = String(fd.get("model") ?? "");
  const file = fd.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Нет файла" }, { status: 400 });
  if (file.size > 400 * 1024 * 1024) return Response.json({ error: "Больше 400 МБ" }, { status: 400 });
  const model = await db().clubModel.findUnique({ where: { id } });
  if (!model) return Response.json({ error: "Модель не найдена" }, { status: 404 });
  const buf = Buffer.from(await file.arrayBuffer());
  // проверяем, что файл правда STL / 3MF — иначе потом не поставим номер лицензии
  try {
    if (/\.3mf$/i.test(file.name)) {
      if (!readZipRaw(buf).some((e) => /\.model$/i.test(e.name))) throw new Error("в 3MF нет модели");
    } else if (/\.stl$/i.test(file.name)) {
      if (!isBinaryStl(buf) && !/^\s*solid/.test(buf.subarray(0, 64).toString("latin1"))) throw new Error("не похоже на STL");
    } else throw new Error("нужен STL или 3MF");
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "файл не подходит" }, { status: 400 });
  }
  try {
    const rec = await saveModelFile(model.id, file.name, buf);
    await db().clubModel.update({ where: { id }, data: { files: [...filesOf(model.files), rec] } });
    revalidatePath(`/admin/club/${id}`);
    return Response.json({ ok: true, file: rec });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Не сохранилось" }, { status: 400 });
  }
}
