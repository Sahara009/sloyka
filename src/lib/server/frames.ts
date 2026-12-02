import "server-only";
import type { Frame } from "@/lib/frame";
import { db, hasDb } from "./db";

/** Кадры фото, поправленные в админке. Без базы или при ошибке — пусто (работают кадры из файла) */
export async function getPhotoFrames(): Promise<Record<string, Frame>> {
  if (!hasDb) return {};
  try {
    const rows = await db().photoFrame.findMany();
    return Object.fromEntries(rows.map((r) => [r.src, [r.left, r.top, r.size] as Frame]));
  } catch (e) {
    console.warn("[frames] кадры из базы не прочитаны:", e instanceof Error ? e.message : e);
    return {};
  }
}
