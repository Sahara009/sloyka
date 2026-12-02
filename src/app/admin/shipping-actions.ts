"use server";

import { revalidatePath } from "next/cache";
import { capacityRows } from "@/lib/shipping";
import { requireAdmin } from "@/lib/server/auth";
import { db, hasDb } from "@/lib/server/db";
import { getShippingData } from "@/lib/server/shipping";

type Change = { item: string; boxId: string; count: number | null };

/** Сохранить вместимость коробок: count — штук в коробке (0 — не влезает), null — убрать (сайт считает по объёму) */
export async function saveCapacity(changes: Change[]): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  if (!hasDb) return { ok: false, error: "База не подключена" };
  const items = new Set(capacityRows().map((r) => r.key));
  const boxes = new Set((await getShippingData()).boxes.map((b) => b.id));
  const valid = changes.filter(
    (c) => items.has(c.item) && boxes.has(c.boxId) && (c.count === null || (Number.isInteger(c.count) && c.count >= 0 && c.count <= 999)),
  );
  if (valid.length !== changes.length) return { ok: false, error: "Есть неверные значения — нужны целые числа от 0" };
  await db().$transaction(
    valid.map((c) =>
      c.count === null
        ? db().boxCapacity.deleteMany({ where: { item: c.item, boxId: c.boxId } })
        : db().boxCapacity.upsert({
            where: { item_boxId: { item: c.item, boxId: c.boxId } },
            update: { count: c.count },
            create: { item: c.item, boxId: c.boxId, count: c.count },
          }),
    ),
  );
  revalidatePath("/admin/shipping");
  return { ok: true };
}
