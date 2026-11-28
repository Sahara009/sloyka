import { NextResponse } from "next/server";
import {
  PENDING_COOKIE,
  adminTelegramChats,
  backupHash,
  clientInfo,
  cookieOpts,
  getSecurity,
  readPending,
  secondFactors,
  startSession,
  type SecondFactor,
} from "@/lib/server/auth";
import { checkTelegramCode, clearFails, issueTelegramCode, recordFail, tooManyAttempts } from "@/lib/server/login-guard";
import { verifyTotp } from "@/lib/server/totp";
import { db } from "@/lib/server/db";
import { notify, sendTo } from "@/lib/integrations/telegram";

const labels: Record<SecondFactor, string> = { totp: "Authenticator", telegram: "код из Telegram", backup: "запасной код" };

/**
 * Шаг 2 входа (после пароля):
 * { action: "send-telegram" } — прислать код в Telegram;
 * { method, code, trust } — проверить код; trust — не спрашивать код на этом устройстве 30 дней.
 */
export async function POST(req: Request) {
  const pending = await readPending();
  if (!pending) return NextResponse.json({ error: "Время вышло — введите пароль ещё раз", restart: true }, { status: 401 });
  const { ip } = await clientInfo();
  if (tooManyAttempts(ip)) return NextResponse.json({ error: "Слишком много попыток. Попробуйте через 15 минут" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { action?: string; method?: SecondFactor; code?: string; trust?: boolean } | null;
  const methods = await secondFactors();

  if (body?.action === "send-telegram") {
    if (!methods.includes("telegram")) return NextResponse.json({ error: "Вход по коду из Telegram выключен" }, { status: 400 });
    const code = issueTelegramCode(pending);
    if (!code) return NextResponse.json({ error: "Код уже отправлен — новый можно запросить через минуту" }, { status: 429 });
    const sent = await sendTo(adminTelegramChats(), `🔑 Код для входа в админку Sloyka: <b>${code}</b>\nДействует 5 минут. Если входите не вы — смените пароль.`);
    if (!sent) return NextResponse.json({ error: "Не получилось отправить в Telegram" }, { status: 502 });
    return NextResponse.json({ ok: true });
  }

  const method = body?.method;
  const code = String(body?.code ?? "").trim();
  if (!method || !methods.includes(method) || !code) return NextResponse.json({ error: "Введите код" }, { status: 400 });

  await new Promise((r) => setTimeout(r, 300));
  let ok = false;
  const sec = await getSecurity();
  if (method === "totp" && sec?.totpSecret) {
    const step = verifyTotp(sec.totpSecret, code);
    // один и тот же код дважды не принимаем
    if (step !== null && (sec.totpLastStep === null || step > sec.totpLastStep)) {
      ok = true;
      await db().adminSecurity.update({ where: { id: "main" }, data: { totpLastStep: step } });
    }
  } else if (method === "telegram") {
    ok = checkTelegramCode(pending, code);
  } else if (method === "backup" && sec) {
    const h = backupHash(code);
    if (sec.backupCodes.includes(h)) {
      ok = true;
      await db().adminSecurity.update({ where: { id: "main" }, data: { backupCodes: sec.backupCodes.filter((x) => x !== h) } });
    }
  }
  if (!ok) {
    recordFail(ip);
    return NextResponse.json({ error: "Код не подошёл" }, { status: 401 });
  }

  clearFails(ip);
  const s = await startSession(method, Boolean(body?.trust));
  const left = method === "backup" && sec ? ` · осталось запасных кодов: ${sec.backupCodes.length - 1}` : "";
  if (s.device) await notify(`🔐 Вход в админку: ${s.device} (${labels[method]})${left}`);
  const res = NextResponse.json({ ok: true });
  for (const c of s.cookies) res.cookies.set(c.name, c.value, cookieOpts(c.maxAge));
  res.cookies.set(PENDING_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
