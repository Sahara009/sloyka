import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, hasDb } from "./db";

/*
 * Вход в админку.
 * 1) Пароль из ADMIN_PASSWORD.
 * 2) Второй шаг (если включён в «Безопасности»): код из Google Authenticator, код в Telegram или запасной код.
 *    Устройство можно сделать доверенным на 30 дней — тогда код на нём не спрашивается.
 * Каждый вход — запись AdminSession в базе: в «Безопасности» видно устройства и любое можно отключить.
 * В cookie — id сессии + подпись HMAC (ADMIN_SECRET). Без базы — как раньше: подписанный срок действия, без второго шага.
 * Аварийно (потерян телефон и запасные коды): ADMIN_2FA_OFF=1 в .env.local и перезапуск — вход только по паролю.
 */
export const ADMIN_COOKIE = "sloyka_admin";
export const DEVICE_COOKIE = "sloyka_admin_device";
export const PENDING_COOKIE = "sloyka_admin_pending";
export const FLASH_COOKIE = "sloyka_admin_codes"; // запасные коды — показать один раз
export const SESSION_DAYS = 14;
export const TRUST_DAYS = 30;
const PENDING_MIN = 10;

function secret() {
  const s = process.env.ADMIN_SECRET;
  if (!s || s.length < 16) throw new Error("ADMIN_SECRET не задан (нужна строка от 16 символов) — см. .env.example");
  return s;
}

export const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("hex");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function adminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_SECRET);
}

export function checkPassword(password: string) {
  const real = process.env.ADMIN_PASSWORD ?? "";
  return real.length > 0 && safeEq(password, real);
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

/** «iPhone · Safari» — понятное имя устройства по User-Agent */
export function deviceName(ua: string) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Устройство";
  const br = /YaBrowser/.test(ua) ? "Яндекс Браузер" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "браузер";
  return `${os} · ${br}`;
}

export async function clientInfo() {
  const h = await headers();
  const ip = (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim() || null;
  return { ip, ua: (h.get("user-agent") ?? "").slice(0, 400) };
}

/* ---------- второй шаг ---------- */

export type SecondFactor = "totp" | "telegram" | "backup";

export async function getSecurity() {
  if (!hasDb) return null;
  return db().adminSecurity.upsert({ where: { id: "main" }, update: {}, create: { id: "main" } });
}

/** Какие способы второго шага включены (пусто — вход только по паролю) */
export async function secondFactors(): Promise<SecondFactor[]> {
  if (!hasDb || process.env.ADMIN_2FA_OFF === "1") return [];
  const s = await getSecurity();
  if (!s) return [];
  const out: SecondFactor[] = [];
  if (s.totpEnabled && s.totpSecret) out.push("totp");
  if (s.telegramEnabled && process.env.TELEGRAM_BOT_TOKEN && adminTelegramChats().length) out.push("telegram");
  if (out.length && s.backupCodes.length) out.push("backup");
  return out;
}

export function adminTelegramChats() {
  return (process.env.ADMIN_TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHAT_ID || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Cookie «пароль уже введён, ждём код»: id + срок + подпись, живёт 10 минут */
export function makePending() {
  const id = randomBytes(12).toString("hex");
  const exp = Date.now() + PENDING_MIN * 60_000;
  return { id, value: `${id}.${exp}.${sign(`p.${id}.${exp}`)}`, maxAge: PENDING_MIN * 60 };
}
export async function readPending(): Promise<string | null> {
  const raw = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig || Number(exp) < Date.now()) return null;
  return safeEq(sig, sign(`p.${id}.${exp}`)) ? id : null;
}

/* ---------- устройства и сессии ---------- */

/** Устройство из cookie (если есть и не отключено) */
export async function currentDevice() {
  if (!hasDb) return null;
  const raw = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!raw) return null;
  const [id, token] = raw.split(".");
  if (!id || !token) return null;
  const d = await db().adminDevice.findUnique({ where: { id } });
  if (!d || d.revoked || !safeEq(d.tokenHash, sha256(token))) return null;
  return d;
}

export async function isTrustedDevice() {
  const d = await currentDevice();
  return Boolean(d?.trustedUntil && d.trustedUntil > new Date());
}

/**
 * Создать сессию после успешного входа. Возвращает cookie, которые надо поставить.
 * trust — запомнить устройство на 30 дней (код не спрашивать).
 */
export async function startSession(method: "password" | SecondFactor, trust: boolean) {
  const out: { name: string; value: string; maxAge: number }[] = [];
  if (!hasDb) {
    const expires = Date.now() + SESSION_DAYS * 86400_000;
    out.push({ name: ADMIN_COOKIE, value: `${expires}.${sign(String(expires))}`, maxAge: SESSION_DAYS * 86400 });
    return { cookies: out, device: null as string | null };
  }
  const { ip, ua } = await clientInfo();
  let device = await currentDevice();
  const trustedUntil = trust ? new Date(Date.now() + TRUST_DAYS * 86400_000) : undefined;
  if (!device) {
    const token = randomBytes(24).toString("hex");
    device = await db().adminDevice.create({
      data: { name: deviceName(ua), userAgent: ua, tokenHash: sha256(token), lastIp: ip, trustedUntil: trustedUntil ?? null },
    });
    out.push({ name: DEVICE_COOKIE, value: `${device.id}.${token}`, maxAge: 400 * 86400 });
  } else {
    await db().adminDevice.update({
      where: { id: device.id },
      data: { lastIp: ip, lastSeenAt: new Date(), name: deviceName(ua), userAgent: ua, ...(trustedUntil ? { trustedUntil } : {}) },
    });
  }
  const session = await db().adminSession.create({
    data: { deviceId: device.id, method, ip, expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000) },
  });
  out.push({ name: ADMIN_COOKIE, value: `${session.id}.${sign(`s.${session.id}`)}`, maxAge: SESSION_DAYS * 86400 });
  return { cookies: out, device: device.name };
}

/** id текущей сессии (подпись проверена), без похода в базу */
export async function sessionIdFromCookie(): Promise<string | null> {
  const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!raw) return null;
  const [id, sig] = raw.split(".");
  if (!id || !sig) return null;
  return safeEq(sig, sign(`s.${id}`)) ? id : null;
}

export async function isAdmin(): Promise<boolean> {
  if (!adminConfigured()) return false;
  if (!hasDb) {
    const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
    if (!raw) return false;
    const [expires, sig] = raw.split(".");
    if (!expires || !sig || Number(expires) < Date.now()) return false;
    return safeEq(sig, sign(expires));
  }
  const id = await sessionIdFromCookie();
  if (!id) return false;
  const s = await db().adminSession.findUnique({ where: { id }, include: { device: { select: { revoked: true } } } });
  if (!s || s.revoked || s.device.revoked || s.expiresAt < new Date()) return false;
  // отмечаем активность не чаще раза в 5 минут
  if (Date.now() - s.lastSeenAt.getTime() > 5 * 60_000) {
    const { ip } = await clientInfo();
    void db()
      .adminSession.update({ where: { id }, data: { lastSeenAt: new Date(), ip } })
      .then(() => db().adminDevice.update({ where: { id: s.deviceId }, data: { lastSeenAt: new Date(), lastIp: ip } }))
      .catch(() => {});
  }
  return true;
}

/** Для страниц админки: если не вошли — на страницу входа */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

/* ---------- запасные коды ---------- */

export function newBackupCodes(n = 8) {
  const codes = Array.from({ length: n }, () => {
    const s = randomBytes(5).toString("hex").slice(0, 8);
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
  return { codes, hashes: codes.map((c) => sha256(c.replace(/\W/g, "").toLowerCase())) };
}
export const backupHash = (code: string) => sha256(code.replace(/\W/g, "").toLowerCase());
