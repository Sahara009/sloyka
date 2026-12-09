import { NextResponse } from "next/server";
import { z } from "zod";
import { db, hasDb } from "@/lib/server/db";
import { notify, requestText } from "@/lib/integrations/telegram";
import { rateLimited, tooMany } from "@/lib/server/rate-limit";

const schema = z.object({
  topic: z.string().max(100).default("Заявка"),
  name: z.string().trim().min(2).max(100),
  contact: z.string().trim().min(3).max(200),
  message: z.string().max(3000).optional(),
  pd: z.literal("on"),
});

/**
 * Заявки с форм «Для бизнеса» и «Контакты». Сохраняются в базу (если подключена) и видны в админке.
 * Плюс уведомление в Telegram (если задан бот).
 */
export async function POST(req: Request) {
  // не больше 3 заявок за 10 минут с одного IP
  if (rateLimited(req, "request", 3, 10 * 60_000)) return tooMany();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Заполните имя, контакт и дайте согласие" }, { status: 400 });
  const { topic, name, contact, message } = parsed.data;
  if (hasDb) await db().request.create({ data: { topic, name, contact, message } });
  else console.log("[request] без базы:", topic, name, contact);
  await notify(requestText({ topic, name, contact, message }));
  return NextResponse.json({ ok: true });
}
