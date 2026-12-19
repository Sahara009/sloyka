import { timingSafeEqual } from "node:crypto";
import { hasDb } from "@/lib/server/db";
import { sendRenewalNotices } from "@/lib/club/server";

/**
 * Ежедневные задачи клуба — вызывает cron на сервере (scripts/club-cron.sh, раз в день).
 * Сейчас: письма «подписка продлится через 3 дня» (юрист, 18.12).
 * Доступ — только с ключом CLUB_CRON_KEY из .env.local (заголовок x-cron-key).
 */
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const key = process.env.CLUB_CRON_KEY ?? "";
  const got = req.headers.get("x-cron-key") ?? "";
  if (key.length < 16 || got.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(key));
}

export async function POST(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  if (!hasDb) return new Response("no db", { status: 503 });
  const renewals = await sendRenewalNotices();
  console.log("[club cron] продления:", JSON.stringify(renewals));
  return Response.json({ ok: true, renewals });
}
