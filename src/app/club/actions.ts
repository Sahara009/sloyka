"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/server/db";
import { site } from "@/lib/format";
import { clearSession, currentMember, deliver, memberState, requestLogin } from "@/lib/club/server";
import { currencyFor, isCountry, isLang, LANG_COOKIE } from "@/lib/club/i18n";
import { normEmail, okEmail } from "@/lib/club/rules";
import { lavaCancel, lavaInvoice, lavaReady } from "@/lib/club/lava";
import { smtpConfig } from "@/lib/club/smtp";
import { notify } from "@/lib/integrations/telegram";

const back = (path: string, q: Record<string, string>) => redirect(`${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams(q)}`);
/** Возврат на ту же страницу клуба (только свои адреса) */
const from = (fd: FormData, fallback: string) => {
  const p = String(fd.get("from") ?? "");
  return /^\/club(\/[\w\-/]*)?$/.test(p) ? p : fallback;
};

/* ---------- язык ---------- */
export async function setLang(fd: FormData) {
  const lang = String(fd.get("lang"));
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  const m = await currentMember();
  if (m) await db().clubMember.update({ where: { id: m.id }, data: { lang } });
  // вернуться на ту же страницу клуба
  let to = "/club";
  try {
    const ref = new URL((await headers()).get("referer") ?? "");
    for (const k of ["ok", "e", "email"]) ref.searchParams.delete(k);
    if (/^\/club(\/[\w\-/]*)?$/.test(ref.pathname)) to = ref.pathname + ref.search;
  } catch {
    /* нет referer */
  }
  redirect(to);
}

/* ---------- вход и регистрация ---------- */
export async function login(fd: FormData) {
  const email = normEmail(String(fd.get("email") ?? ""));
  const mode = fd.get("mode") === "register" ? "register" : "login";
  const page = mode === "register" ? "/club/login?mode=register" : "/club/login";
  if (!okEmail(email)) back(page, { e: "badEmail" });
  if (!smtpConfig()) back(page, { e: "mailNotReady" });
  let reg: { country: string; lang: "ru" | "en"; news: boolean } | undefined;
  if (mode === "register") {
    const country = String(fd.get("country") ?? "");
    const lang = String(fd.get("lang") ?? "");
    if (fd.get("agree") !== "on") back(page, { e: "needAgree" });
    reg = { country: isCountry(country) ? country : "OTHER", lang: isLang(lang) ? lang : country === "RU" ? "ru" : "en", news: fd.get("news") === "on" };
  }
  let r: "sent" | "unknown" | "often";
  try {
    r = await requestLogin(email, reg);
  } catch (e) {
    console.error("[club] вход", e instanceof Error ? e.message : e);
    back(page, { e: "errMail" });
  }
  if (r! === "unknown") back("/club/login?mode=register", { e: "unknownEmail", email });
  if (r! === "often") back(page, { e: "tooOften" });
  back(page, { ok: "linkSent", email });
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
  if (!lavaReady(kind)) back("/club/account", { e: "paySoon" });
  if (kind === "extra") {
    const st = await memberState(m!);
    if (!st.quota.tier || st.quota.canBuyExtra <= 0) back("/club/account", { e: "limitOver" });
  }
  let url = "";
  try {
    const currency = currencyFor(m!.country) as "RUB" | "USD";
    const inv = await lavaInvoice({ kind, email: m!.email, currency, lang: m!.lang === "en" ? "en" : "ru", returnUrl: `${site.url}/club/account?ok=payReturn` });
    await db().clubPayment.create({ data: { memberId: m!.id, kind: kind === "personal" ? "subscription" : "extra", providerId: inv.id, amount: inv.amount, currency } });
    url = inv.paymentUrl;
  } catch (e) {
    console.error("[club] оплата", e instanceof Error ? e.message : e);
    back("/club/account", { e: "payFail" });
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
  } catch (e) {
    console.error("[club] отмена", e instanceof Error ? e.message : e);
    back("/club/account", { e: "cancelFail" });
  }
  back("/club/account", { ok: "cancelDone" });
}

/* ---------- заявка на Эксклюзивную ---------- */
export async function applyExclusive(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const contact = String(fd.get("contact") ?? "").trim().slice(0, 160);
  const shops = String(fd.get("shops") ?? "").trim().slice(0, 1000);
  const country = String(fd.get("country") ?? "").slice(0, 10);
  if (!name || !contact) back("/club/apply", { e: "badEmail" });
  // не чаще 3 заявок за 10 минут с одного адреса
  const ip = (await headers()).get("x-real-ip") ?? "";
  const recent = await db().request.count({ where: { topic: "SLOYKA CLUB — Эксклюзивная", createdAt: { gt: new Date(Date.now() - 10 * 60e3) }, message: { contains: ip || "—" } } });
  if (recent >= 3) back("/club/apply", { e: "tooOften" });
  await db().request.create({ data: { topic: "SLOYKA CLUB — Эксклюзивная", name, contact, message: `Страна: ${country || "—"}\nГде продаёт: ${shops || "—"}\nIP: ${ip || "—"}` } });
  notify(`⭐️ <b>Заявка на Эксклюзивную подписку</b> (SLOYKA CLUB)\nПодробности — в админке, раздел «Заявки».`).catch(() => undefined);
  back("/club/apply", { ok: "applyDone" });
}
