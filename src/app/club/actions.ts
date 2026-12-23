"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/server/db";
import { site } from "@/lib/format";
import { clearSession, clubLang, currentMember, deliver, memberLang, memberState, requestLogin, sendCancelConfirmation, verifyCode } from "@/lib/club/server";
import { CONSENT_VERSION } from "@/lib/club/offer";
import { cookies } from "next/headers";
import { currencyFor, isCountry, isLang, LANG_COOKIE, type Lang } from "@/lib/club/i18n";
import { normEmail, okEmail } from "@/lib/club/rules";
import { LavaError, lavaCancel, lavaInvoice, lavaReady } from "@/lib/club/lava";
import { smtpConfig } from "@/lib/club/smtp";
import { notify } from "@/lib/integrations/telegram";

const back = (path: string, q: Record<string, string>) => redirect(`${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams(q)}`);
/** Возврат на ту же страницу клуба (только свои адреса) */
const from = (fd: FormData, fallback: string) => {
  const p = String(fd.get("from") ?? "");
  return /^\/club(\/[\w\-/]*)?$/.test(p) ? p : fallback;
};

/* ---------- язык интерфейса (19.12) ---------- */
/** Выбор языка: гостю — cookie на год, участнику — ещё и в профиль. Валюта от языка не зависит. */
export async function setLang(fd: FormData) {
  const lang = String(fd.get("lang") ?? "");
  const to = from(fd, "/club");
  if (!isLang(lang)) redirect(to);
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  const m = await currentMember();
  if (m && m.lang !== lang) await db().clubMember.update({ where: { id: m.id }, data: { lang } });
  redirect(to);
}

/* ---------- вход и регистрация ---------- */
/** Cloudflare Turnstile — включается ключами TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY; без них проверка пропускается */
async function turnstileOk(fd: FormData, ip: string | null) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !process.env.TURNSTILE_SITE_KEY) return true;
  const token = String(fd.get("cf-turnstile-response") ?? "");
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    return Boolean(((await res.json()) as { success?: boolean }).success);
  } catch {
    return true; // Cloudflare недоступен — не блокируем людей, остальные защиты работают
  }
}

export async function login(fd: FormData) {
  const email = normEmail(String(fd.get("email") ?? ""));
  const mode = fd.get("mode") === "register" ? "register" : "login";
  const page = mode === "register" ? "/club/login?mode=register" : "/club/login";
  const h = await headers();
  const ip = (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim() || null;
  // ловушка для ботов: невидимое поле, человек его не заполняет — делаем вид, что всё ок
  if (String(fd.get("website") ?? "")) back(page, { ok: "codeSent", email });
  if (!okEmail(email)) back(page, { e: "badEmail" });
  if (!(await turnstileOk(fd, ip))) back(page, { e: "botCheck", email });
  if (!smtpConfig()) back(page, { e: "mailNotReady" });
  let reg: { country: string; lang: Lang; news: boolean } | undefined;
  if (mode === "register") {
    // страна выбирается один раз при регистрации и фиксирует валюту: Россия — рубли, остальные — доллары (19.12).
    // Язык аккаунта — тот, на котором сейчас интерфейс (выбран на экране языка).
    const country = String(fd.get("country") ?? "");
    if (!isCountry(country)) back(page, { e: "needCountry", email });
    if (fd.get("agree") !== "on") back(page, { e: "needAgree", email });
    reg = { country, lang: await clubLang(null), news: fd.get("news") === "on" };
  }
  let r: "sent" | "unknown" | "often";
  try {
    r = await requestLogin(email, reg, ip);
  } catch (e) {
    console.error("[club] вход", e instanceof Error ? e.message : e);
    back(page, { e: "errMail" });
  }
  if (r! === "unknown") back("/club/login?mode=register", { e: "unknownEmail", email });
  if (r! === "often") back(page, { e: "tooOften" });
  back(page, { ok: "codeSent", email });
}

/** Вход по 6-значному коду из письма — на том устройстве, где введён код */
export async function loginCode(fd: FormData) {
  const email = normEmail(String(fd.get("email") ?? ""));
  const r = await verifyCode(email, String(fd.get("code") ?? ""));
  if (r === "ok") redirect("/club/account");
  if (r === "bad") back("/club/login", { ok: "codeSent", e: "badCode", email });
  back("/club/login", { e: r === "locked" ? "codeLocked" : "codeExpired", email });
}

export async function logout() {
  await clearSession();
  redirect("/club");
}

/* ---------- получить модель ---------- */
export async function getModel(fd: FormData) {
  const page = from(fd, "/club/models");
  const m = await currentMember();
  if (!m) redirect("/club/login");
  const r = await deliver(m!, String(fd.get("model") ?? ""));
  if (r.ok) back(page, { ok: "sentOk" });
  const map: Record<string, string> = { mail: "errMail", big: "errBig", nofiles: "errNoFiles", inactive: "errInactive", locked: "exclusiveLockedShort", limit: "limitOver", subscribe: "needSub", login: "needLogin", collection: "collectionSoon" };
  back(page, { e: map[(r as { reason: string }).reason] ?? "errMail" });
}

/* ---------- оплата ---------- */
export async function buy(fd: FormData) {
  const kind = fd.get("kind") === "extra" ? "extra" : "personal";
  const m = await currentMember();
  if (!m) redirect("/club/login?mode=register");
  // подписка — только с согласием на автоплатежи (оферта п. 7.1–7.3): кнопка с текстом согласия на странице тарифов
  const consent = String(fd.get("consent") ?? "");
  if (kind === "personal" && consent !== CONSENT_VERSION) back("/club/tariffs", { e: "needConsent" });
  if (!lavaReady(kind)) back("/club/account", { e: "paySoon" });
  if (kind === "extra") {
    const st = await memberState(m!);
    if (!st.quota.tier || st.quota.canBuyExtra <= 0) back("/club/account", { e: "limitOver" });
  }
  let url = "";
  const currency = currencyFor(m!.country) as "RUB" | "USD";
  try {
    const inv = await lavaInvoice({ kind, email: m!.email, currency, lang: memberLang(m!), returnUrl: `${site.url}/club/account?ok=payReturn` });
    await db().clubPayment.create({
      data: {
        memberId: m!.id,
        kind: kind === "personal" ? "subscription" : "extra",
        providerId: inv.id,
        amount: inv.amount,
        currency,
        ...(kind === "personal" ? { consentAt: new Date(), consentVersion: CONSENT_VERSION } : {}),
      },
    });
    url = inv.paymentUrl;
  } catch (e) {
    // 23.12: в журнал — кто и что пытался оплатить, чтобы разбирать ошибки Лавы по конкретному покупателю
    console.error(`[club] оплата ${kind} ${currency} ${m!.email} (${m!.country}):`, e instanceof Error ? e.message : e);
    back(kind === "personal" ? "/club/tariffs" : "/club/account", { e: e instanceof LavaError ? e.reason : "payFail" });
  }
  redirect(url);
}

export async function cancelSubscription() {
  const m = await currentMember();
  if (!m) redirect("/club/login");
  try {
    if (!m!.contractId) throw new Error("нет договора");
    await lavaCancel(m!.contractId, m!.email);
    await db().clubMember.update({ where: { id: m!.id }, data: { contractId: null } });
    // подтверждение плательщику (оферта п. 7.4)
    await sendCancelConfirmation(m!).catch((e) => console.error("[club] письмо об отмене", e instanceof Error ? e.message : e));
  } catch (e) {
    console.error("[club] отмена", e instanceof Error ? e.message : e);
    back("/club/account", { e: "cancelFail" });
  }
  back("/club/account", { ok: "cancelDone" });
}

/* ---------- заявка на VIP ---------- */
export async function applyExclusive(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const contact = String(fd.get("contact") ?? "").trim().slice(0, 160);
  const shops = String(fd.get("shops") ?? "").trim().slice(0, 1000);
  const country = String(fd.get("country") ?? "").slice(0, 10);
  const city = String(fd.get("city") ?? "").trim().slice(0, 120);
  const equipment = String(fd.get("equipment") ?? "").trim().slice(0, 1000);
  const experience = String(fd.get("experience") ?? "").trim().slice(0, 1000);
  if (!name || !contact) back("/club/apply", { e: "badEmail" });
  // не чаще 3 заявок за 10 минут с одного адреса
  const ip = (await headers()).get("x-real-ip") ?? "";
  const recent = await db().request.count({ where: { topic: { in: ["SLOYKA CLUB — VIP", "SLOYKA CLUB — Эксклюзивная"] }, createdAt: { gt: new Date(Date.now() - 10 * 60e3) }, message: { contains: ip || "—" } } });
  if (recent >= 3) back("/club/apply", { e: "tooOften" });
  await db().request.create({ data: { topic: "SLOYKA CLUB — VIP", name, contact, message: `Страна: ${country || "—"}\nГород/регион: ${city || "—"}\nОборудование: ${equipment || "—"}\nОпыт: ${experience || "—"}\nГде продаёт: ${shops || "—"}\nIP: ${ip || "—"}` } });
  notify(`⭐️ <b>Заявка на VIP-подписку</b> (SLOYKA CLUB)\nПодробности — в админке, раздел «Заявки».`).catch(() => undefined);
  back("/club/apply", { ok: "applyDone" });
}
