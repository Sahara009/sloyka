import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/server/db";
import { sha256, sign } from "@/lib/server/auth";
import { uploadDir } from "@/lib/server/uploads";
import { site } from "@/lib/format";
import { activeTier, decide, needsRenewalNotice, newLicenseNo, normEmail, periodKey, quota, type Decision } from "./rules";
import { TARIFFS } from "./tariffs";
import { packForMember, safeName } from "./files";
import { sendMail, smtpConfig } from "./smtp";
import { isLang, LANG_COOKIE, locale, t, type Lang } from "./i18n";

/*
 * SLOYKA CLUB — серверная часть: вход по ссылке из письма, участник, выдача моделей письмом.
 * Файлы моделей лежат в UPLOAD_DIR/club-files/<id модели>/ — наружу по адресу не отдаются, только во вложении письма.
 */

export const CLUB_COOKIE = "sloyka_club";
const SESSION_DAYS = 60;
const LOGIN_MIN = 30;
/** Почта пропускает вложения примерно до 25 МБ (base64 раздувает на треть) — держим запас */
/** Сколько дней живёт личная ссылка на большие файлы */
const LINK_DAYS = 7;

export const clubFilesDir = (modelId: string) => path.join(/*turbopackIgnore: true*/ uploadDir(), "club-files", modelId.replace(/[^a-z0-9]/gi, ""));

/* ---------- сессия ---------- */

export async function setSession(memberId: string) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const v = `${memberId}.${exp}`;
  (await cookies()).set(CLUB_COOKIE, `${v}.${sign(`club:${v}`)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function clearSession() {
  (await cookies()).delete(CLUB_COOKIE);
}

export async function currentMember() {
  const raw = (await cookies()).get(CLUB_COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig || Number(exp) < Date.now() || sign(`club:${id}.${exp}`) !== sig) return null;
  return db().clubMember.findUnique({ where: { id } });
}
export type Member = NonNullable<Awaited<ReturnType<typeof currentMember>>>;

/* ---------- вход по ссылке ---------- */

/**
 * Отправить ссылку для входа. Новый участник регистрируется сразу (страна и язык — из формы).
 * Возвращает "sent" | "unknown" (нет такого участника и не передана страна) | "often" (слишком часто)
 */
export async function requestLogin(
  emailRaw: string,
  reg?: { country: string; lang: Lang; news: boolean },
  ip?: string | null,
): Promise<"sent" | "unknown" | "often"> {
  const email = normEmail(emailRaw);
  // защита от ботов: не больше 10 писем в час с одного IP
  if (ip && (await db().clubLogin.count({ where: { ip, createdAt: { gt: new Date(Date.now() - 3600e3) } } })) >= 10) return "often";
  let member = await db().clubMember.findUnique({ where: { email } });
  if (!member) {
    if (!reg) return "unknown";
    // номер лицензии уникален — на случай совпадения пробуем ещё раз
    for (let i = 0; i < 5 && !member; i++) {
      try {
        member = await db().clubMember.create({ data: { email, country: reg.country, lang: reg.lang, news: reg.news, licenseNo: newLicenseNo() } });
      } catch (e) {
        if (i === 4) throw e;
      }
    }
  }
  const recent = await db().clubLogin.count({ where: { email, createdAt: { gt: new Date(Date.now() - 10 * 60e3) } } });
  if (recent >= 3) return "often";
  const token = randomBytes(24).toString("base64url");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db().clubLogin.create({
    data: { email, tokenHash: sha256(token), codeHash: sha256(`${email}:${code}`), ip: ip ?? null, expiresAt: new Date(Date.now() + LOGIN_MIN * 60e3) },
  });
  const lang = memberLang(member!);
  const link = `${site.url}/club/auth?t=${token}`;
  await sendMail({
    to: email,
    subject: `${code} — ${t(lang, "mailLoginSubject")}`,
    text: `${t(lang, "mailLoginCode")}\n\n${code}\n\n${t(lang, "mailLoginText")}\n${link}\n\n${t(lang, "mailLoginNote")}`,
    html: mailHtml(
      lang,
      `<p>${t(lang, "mailLoginCode")}</p>
       <p style="font-size:34px;font-weight:800;letter-spacing:0.3em;margin:8px 0 18px;color:#3b2a20">${code}</p>
       <p>${t(lang, "mailLoginText")}</p><p><a href="${link}" style="display:inline-block;padding:12px 22px;background:#3b2a20;color:#fff;border-radius:999px;text-decoration:none">${t(lang, "mailLoginButton")}</a></p><p style="color:#888;font-size:13px">${t(lang, "mailLoginNote")}</p>`,
    ),
  });
  return "sent";
}

/** Вход по коду из письма: последний запрос этой почты, 5 попыток, 30 минут */
export async function verifyCode(emailRaw: string, codeRaw: string): Promise<"ok" | "bad" | "locked" | "expired"> {
  const email = normEmail(emailRaw);
  const code = String(codeRaw ?? "").replace(/\D/g, "");
  const row = await db().clubLogin.findFirst({ where: { email, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt < new Date() || !row.codeHash) return "expired";
  if (row.attempts >= 5) return "locked";
  if (code.length !== 6 || row.codeHash !== sha256(`${email}:${code}`)) {
    await db().clubLogin.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return row.attempts + 1 >= 5 ? "locked" : "bad";
  }
  await db().clubLogin.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  const member = await db().clubMember.findUnique({ where: { email } });
  if (!member) return "expired";
  await setSession(member.id);
  return "ok";
}

/** Язык интерфейса участника — из профиля (выбирается на экране языка, меняется в кабинете); валюта — от страны */
export const memberLang = (m: { country: string; lang?: string | null }): Lang => (isLang(m.lang) ? m.lang : m.country === "RU" ? "ru" : "en");

/** Вход по ссылке: токен одноразовый, живёт 30 минут */
export async function verifyLogin(token: string) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const row = await db().clubLogin.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return null;
  await db().clubLogin.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  const member = await db().clubMember.findUnique({ where: { email: row.email } });
  if (!member) return null;
  await setSession(member.id);
  return member;
}

/* ---------- лимиты ---------- */

export async function memberState(member: Member | null, now = new Date()) {
  if (!member) return { downloaded: new Set<string>(), used: 0, quota: quota({ tier: null, paidUntil: null, extraSlots: 0, extraPeriod: null }, 0, now) };
  const rows = await db().clubDownload.findMany({ where: { memberId: member.id }, select: { modelId: true, period: true, via: true, obtainedAt: true, createdAt: true } });
  const period = periodKey(member, now);
  const used = rows.filter((r) => r.period === period && (r.via === "limit" || r.via === "extra" || r.via === "exclusive")).length;
  // права на модели — только полученные в текущей непрерывной подписке (оферта п. 8.1); бесплатные — всегда
  const since = member.subscribedSince?.getTime() ?? 0;
  const current = rows.filter((r) => r.via === "free" || (r.obtainedAt ?? r.createdAt).getTime() >= since);
  return { downloaded: new Set<string>(current.map((r) => r.modelId)), used, quota: quota(member, used, now) };
}

type FileRec = { name: string; path: string; size: number };
export const filesOf = (v: unknown): FileRec[] =>
  Array.isArray(v) ? v.filter((f): f is FileRec => !!f && typeof f === "object" && typeof (f as FileRec).name === "string" && typeof (f as FileRec).path === "string") : [];

/**
 * Выдать модель: проверить доступ, поставить номер лицензии в файлы, отправить письмом, записать выдачу.
 * Лимит тратится только после того, как письмо принял почтовый сервер.
 */
export async function deliver(member: Member, modelId: string): Promise<Decision | { ok: false; reason: "mail" | "big" | "nofiles" }> {
  const model = await db().clubModel.findUnique({ where: { id: modelId } });
  if (!model) return { ok: false, reason: "inactive" };
  const st = await memberState(member);
  const categoryModels = await db().clubModel.findMany({ where: { category: model.category, active: true }, select: { id: true, category: true, exclusive: true, free: true, active: true } });
  const d = decide(member, model, { downloaded: st.downloaded, used: st.used, categoryModels });
  if (!d.ok) return d;
  const files = filesOf(model.files);
  if (!files.length) return { ok: false, reason: "nofiles" };
  if (!smtpConfig()) return { ok: false, reason: "mail" };

  const lang = memberLang(member);
  const title = (lang !== "ru" && model.titleEn) || model.title;
  const now = new Date();
  // Файлы — всегда по личной ссылке (одобрено юристом 16.12): письмо = подтверждение получения модели + ссылка.
  // Архив с номером лицензии собирается в момент скачивания, каждое скачивание пишется в журнал.
  const linkToken = randomBytes(24).toString("base64url");
  const link = `${site.url}/club/file/${linkToken}`;
  const head = t(lang, "mailModelLink").replace("{model}", title);
  const when = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";

  let messageId: string;
  try {
    messageId = await sendMail({
      to: member.email,
      bcc: process.env.SMTP_BCC ? [process.env.SMTP_BCC] : [],
      subject: `${t(lang, "mailModelSubject")}: ${title} — ${member.licenseNo}`,
      text: [
        head,
        "",
        link,
        "",
        `${t(lang, "mailModelName")}: ${title}`,
        `${t(lang, "license")}: ${member.licenseNo}`,
        `${t(lang, "issuedTo")}: ${member.email}`,
        `${t(lang, "date")}: ${when}`,
        "",
        t(lang, "mailModelTerms"),
        `${site.url}/club/license`,
      ].join("\n"),
      html: mailHtml(
        lang,
        `<p>${esc(head)}</p>
         <p><a href="${link}" style="display:inline-block;padding:12px 22px;background:#3b2a20;color:#fff;border-radius:999px;text-decoration:none">${t(lang, "mailModelLinkButton")}</a></p>
         <table style="font-size:14px;color:#3b2a20"><tr><td style="padding-right:12px">${t(lang, "mailModelName")}</td><td><b>${esc(title)}</b></td></tr>
         <tr><td>${t(lang, "license")}</td><td><b>${member.licenseNo}</b></td></tr>
         <tr><td>${t(lang, "issuedTo")}</td><td>${esc(member.email)}</td></tr><tr><td>${t(lang, "date")}</td><td>${when}</td></tr></table>
         <p style="color:#888;font-size:13px">${esc(t(lang, "mailModelTerms"))} <a href="${site.url}/club/license">${site.url}/club/license</a></p>`,
      ),
    });
  } catch (e) {
    console.error("[club] письмо не ушло", e instanceof Error ? e.message : e);
    return { ok: false, reason: "mail" };
  }
  const linkData = { linkHash: sha256(linkToken), linkExpires: new Date(now.getTime() + LINK_DAYS * 864e5) };

  const period = periodKey(member, now) ?? "none";
  if (d.via === "resend") {
    await db().clubDownload.update({ where: { memberId_modelId: { memberId: member.id, modelId: model.id } }, data: { sentAt: now, messageId, ...linkData } });
  } else {
    await db().clubDownload.upsert({
      where: { memberId_modelId: { memberId: member.id, modelId: model.id } },
      create: { memberId: member.id, modelId: model.id, period, via: d.via, obtainedAt: now, sentAt: now, messageId, ...linkData },
      // получена заново после перерыва — новые права, новый период и способ (оферта п. 8.1)
      update: { period, via: d.via, obtainedAt: now, sentAt: now, messageId, ...linkData },
    });
  }
  return d;
}

/** Архив модели для участника: файлы с номером лицензии + LICENSE.txt */
export async function buildPack(model: { id: string; title: string; titleEn: string | null; files: unknown }, member: Member, date: Date) {
  const lang = memberLang(member);
  const title = (lang !== "ru" && model.titleEn) || model.title;
  const files = filesOf(model.files);
  const data = await Promise.all(files.map(async (f) => ({ name: f.name, data: await readFile(path.join(clubFilesDir(model.id), path.basename(f.path))) })));
  return packForMember(data, { licenseNo: member.licenseNo, email: member.email, model: title, date });
}

/** Скачивание по личной ссылке из письма (для больших файлов). null — ссылка неверная или устарела */
export async function fileByLink(token: string, hit: { ip: string; ua: string }) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const dl = await db().clubDownload.findUnique({ where: { linkHash: sha256(token) } });
  if (!dl || !dl.linkExpires || dl.linkExpires < new Date()) return null;
  const [member, model] = await Promise.all([db().clubMember.findUnique({ where: { id: dl.memberId } }), db().clubModel.findUnique({ where: { id: dl.modelId } })]);
  if (!member || !model) return null;
  // подписка кончилась — ссылки отключаются (оферта п. 8.3); бесплатные модели — без подписки
  if (!model.free && !activeTier(member)) return null;
  const hits = Array.isArray(dl.linkHits) ? dl.linkHits : [];
  await db().clubDownload.update({ where: { id: dl.id }, data: { linkHits: [...hits, { at: new Date().toISOString(), ip: hit.ip.slice(0, 64), ua: hit.ua.slice(0, 200) }].slice(-50) } });
  const lang = memberLang(member);
  const title = (lang !== "ru" && model.titleEn) || model.title;
  return { zip: await buildPack(model, member, dl.sentAt ?? new Date()), name: `${safeName(title)} — ${member.licenseNo}.zip` };
}

/* ---------- файлы моделей (админка) ---------- */

export async function saveModelFile(modelId: string, name: string, buf: Buffer) {
  if (!/\.(stl|3mf)$/i.test(name)) throw new Error("Нужен файл STL или 3MF");
  const dir = clubFilesDir(modelId);
  await mkdir(dir, { recursive: true });
  const clean = safeName(name);
  const stored = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}${path.extname(clean).toLowerCase()}`;
  await writeFile(path.join(dir, stored), buf);
  return { name: clean, path: stored, size: buf.length };
}

export async function deleteModelFile(modelId: string, stored: string) {
  await rm(path.join(clubFilesDir(modelId), path.basename(stored)), { force: true });
}

/* ---------- письмо ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function mailHtml(lang: Lang, body: string) {
  return `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f7f1e8;font-family:Arial,Helvetica,sans-serif;color:#3b2a20">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="font-size:13px;letter-spacing:.2em;margin:0 0 20px">SLOYKA CLUB</p>
  <div style="background:#fff;border-radius:18px;padding:24px;font-size:15px;line-height:1.5">${body}</div>
  <p style="font-size:12px;color:#998;margin-top:18px">sloyka-home.ru/club</p></div></body></html>`;
}

/** Язык страниц клуба: участник — из профиля; гость — выбранный на экране языка (cookie), иначе по браузеру */
export async function clubLang(member: Member | null): Promise<Lang> {
  if (member) return memberLang(member);
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  return browserLang((await headers()).get("accept-language") ?? "");
}
/** Язык по заголовку браузера: первый поддерживаемый; украинский, белорусский, казахский — русский */
export function browserLang(al: string): Lang {
  for (const part of al.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (["ru", "uk", "be", "kk"].includes(code)) return "ru";
    if (isLang(code)) return code;
  }
  return al ? "en" : "ru";
}
/** Гость ещё не выбирал язык — показать экран выбора после заставки */
export async function needLangChoice(member: Member | null) {
  return !member && !isLang((await cookies()).get(LANG_COOKIE)?.value);
}

/* ---------- модели для страниц ---------- */

export type ClubModelRow = Awaited<ReturnType<typeof listModels>>[number];
export async function listModels(category?: string) {
  return db().clubModel.findMany({
    where: { active: true, ...(category ? { category } : {}) },
    orderBy: [{ category: "asc" }, { exclusive: "asc" }, { sort: "asc" }, { createdAt: "asc" }],
  });
}
export const modelBySlug = (slug: string) => db().clubModel.findUnique({ where: { slug } });

/* ---------- уведомление о продлении (юрист, 18.12) ---------- */

const fmtDay = (d: Date, lang: Lang) => d.toLocaleDateString(locale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" });
const fmtMoney = (amount: number, currency: string) =>
  currency === "RUB" ? `${Math.round(amount).toLocaleString("ru-RU")} ₽` : currency === "EUR" ? `€${amount}` : `$${amount}`;

/** Раз в день (api/club/cron): участникам, у кого подписка продлится через ≤ 3–4 дня, — письмо. Один раз за период. */
export async function sendRenewalNotices(now = new Date()) {
  const until = new Date(now.getTime() + 5 * 864e5);
  const members = await db().clubMember.findMany({ where: { tier: { not: null }, contractId: { not: null }, paidUntil: { gt: now, lte: until } } });
  let sent = 0;
  const failed: string[] = [];
  for (const m of members) {
    if (!needsRenewalNotice(m, now)) continue;
    const lang = memberLang(m);
    const last = await db().clubPayment.findFirst({ where: { memberId: m.id, kind: "subscription", status: "paid" }, orderBy: { paidAt: "desc" } });
    const tariff = TARIFFS.find((x) => x.id === m.tier) ?? TARIFFS[0];
    const fallback = m.country === "RU" ? tariff.price.rub : tariff.price.usd;
    const amount = last?.amount ? fmtMoney(last.amount, last.currency) : (fallback ?? "");
    const vars = { date: fmtDay(m.paidUntil!, lang), amount, tariff: tariff.name[lang] };
    const link = `${site.url}/club/account`;
    try {
      await sendMail({
        to: m.email,
        subject: t(lang, "mailRenewSubject", vars),
        text: [t(lang, "mailRenewText", vars), t(lang, "mailRenewKeep"), t(lang, "mailRenewCancel", vars), link, t(lang, "mailRenewNote")].join("\n\n"),
        html: mailHtml(
          lang,
          `<p>${t(lang, "mailRenewText", vars)}</p><p>${t(lang, "mailRenewKeep")}</p><p>${t(lang, "mailRenewCancel", vars)}</p>
           <p><a href="${link}" style="display:inline-block;padding:12px 22px;background:#3b2a20;color:#fff;border-radius:999px;text-decoration:none">${t(lang, "mailRenewButton")}</a></p>
           <p style="color:#888;font-size:13px">${t(lang, "mailRenewNote")}</p>`,
        ),
      });
      await db().clubMember.update({ where: { id: m.id }, data: { renewNoticeFor: m.paidUntil } });
      sent++;
    } catch (e) {
      failed.push(m.id);
      console.error("[club] письмо о продлении", m.id, e instanceof Error ? e.message : e);
    }
  }
  return { checked: members.length, sent, failed: failed.length };
}

/** Письмо-подтверждение после отключения автопродления (оферта п. 7.4) */
export async function sendCancelConfirmation(m: Member) {
  const lang = memberLang(m);
  const tariff = TARIFFS.find((x) => x.id === m.tier) ?? TARIFFS[0];
  const date = m.paidUntil ? fmtDay(m.paidUntil, lang) : "—";
  const vars = { tariff: tariff.name[lang], date };
  await sendMail({
    to: m.email,
    subject: t(lang, "mailCancelSubject"),
    text: [t(lang, "mailCancelText", vars), t(lang, "mailCancelAgain"), `${site.url}/club/account`].join("\n\n"),
    html: mailHtml(lang, `<p>${t(lang, "mailCancelText", vars)}</p><p>${t(lang, "mailCancelAgain")}</p>`),
  });
}
