import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { currentMember } from "@/lib/club/server";
import { isLang, LANG_COOKIE } from "@/lib/club/i18n";
import { db, hasDb } from "@/lib/server/db";

/**
 * Выбор языка обычной ссылкой: /club/lang?l=es&from=/club/models
 * (21.12: на старых iPhone скрипты сайта не запускаются, и кнопки-формы выбора языка не срабатывали — ссылка работает везде).
 * Гостю — cookie на год, участнику — ещё и в профиль.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lang = q.get("l") ?? "";
  const p = q.get("from") ?? "";
  const to = /^\/club(\/[\w\-/]*)?$/.test(p) ? p : "/club";
  if (isLang(lang)) {
    (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    if (hasDb) {
      const m = await currentMember();
      if (m && m.lang !== lang) await db().clubMember.update({ where: { id: m.id }, data: { lang } });
    }
  }
  redirect(to);
}
