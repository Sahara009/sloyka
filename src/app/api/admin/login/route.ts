import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  PENDING_COOKIE,
  adminConfigured,
  checkPassword,
  clientInfo,
  cookieOpts,
  isTrustedDevice,
  makePending,
  secondFactors,
  sessionIdFromCookie,
  startSession,
} from "@/lib/server/auth";
import { clearFails, recordFail, tooManyAttempts } from "@/lib/server/login-guard";
import { db, hasDb } from "@/lib/server/db";
import { notify } from "@/lib/integrations/telegram";

/** Шаг 1: пароль. Если включён второй шаг и устройство не доверенное — просим код */
export async function POST(req: Request) {
  if (!adminConfigured()) {
    return NextResponse.json({ error: "Админка не настроена: задайте ADMIN_PASSWORD и ADMIN_SECRET в .env.local" }, { status: 503 });
  }
  const { ip } = await clientInfo();
  if (tooManyAttempts(ip)) return NextResponse.json({ error: "Слишком много попыток. Попробуйте через 15 минут" }, { status: 429 });
  const body = await req.json().catch(() => null);
  // небольшая пауза — чтобы пароль было неудобно перебирать
  await new Promise((r) => setTimeout(r, 400));
  if (!checkPassword(String(body?.password ?? ""))) {
    recordFail(ip);
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }

  const methods = await secondFactors();
  if (methods.length && !(await isTrustedDevice())) {
    const p = makePending();
    const res = NextResponse.json({ step: "code", methods });
    res.cookies.set(PENDING_COOKIE, p.value, cookieOpts(p.maxAge));
    return res;
  }

  clearFails(ip);
  const s = await startSession("password", false);
  if (s.device) await notify(`🔐 Вход в админку: ${s.device}${methods.length ? " (доверенное устройство)" : ""}`);
  const res = NextResponse.json({ ok: true });
  for (const c of s.cookies) res.cookies.set(c.name, c.value, cookieOpts(c.maxAge));
  return res;
}

/** Выход: сессия в базе отключается */
export async function DELETE() {
  if (hasDb) {
    const id = await sessionIdFromCookie();
    if (id) await db().adminSession.updateMany({ where: { id }, data: { revoked: true } });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
