"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { FLASH_COOKIE, adminTelegramChats, currentDevice, getSecurity, newBackupCodes, requireAdmin, sessionIdFromCookie } from "@/lib/server/auth";
import { newTotpSecret, verifyTotp } from "@/lib/server/totp";
import { db } from "@/lib/server/db";
import { sendTo } from "@/lib/integrations/telegram";

/** Запасные коды показываем один раз: кладём в короткую cookie (2 минуты), страница её читает */
const back = (msg?: string) => redirect(`/admin/security${msg ? `?msg=${encodeURIComponent(msg)}` : ""}`);

async function flashCodes(codes: string[]) {
  (await cookies()).set(FLASH_COOKIE, codes.join(" "), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/admin", maxAge: 120 });
}

/** Начать подключение Authenticator: новый секрет (пока не включён) */
export async function totpStart() {
  await requireAdmin();
  await getSecurity();
  await db().adminSecurity.update({ where: { id: "main" }, data: { totpSecret: newTotpSecret(), totpEnabled: false, totpLastStep: null } });
  back();
}

/** Подтвердить подключение: код из приложения → включаем, выдаём запасные коды */
export async function totpConfirm(formData: FormData) {
  await requireAdmin();
  const s = await getSecurity();
  const code = String(formData.get("code") ?? "");
  const step = s?.totpSecret ? verifyTotp(s.totpSecret, code) : null;
  if (step === null) back("Ошибка: код не подошёл. Проверьте время на телефоне и введите свежий код");
  const { codes, hashes } = newBackupCodes();
  await db().adminSecurity.update({ where: { id: "main" }, data: { totpEnabled: true, totpLastStep: step, backupCodes: hashes } });
  await flashCodes(codes);
  revalidatePath("/admin/security");
  back("Authenticator подключён. Сохраните запасные коды");
}

export async function totpDisable(formData: FormData) {
  await requireAdmin();
  if (!formData.get("confirm")) back("Ошибка: поставьте галочку подтверждения");
  await getSecurity();
  await db().adminSecurity.update({ where: { id: "main" }, data: { totpEnabled: false, totpSecret: null, totpLastStep: null } });
  back("Authenticator отключён");
}

export async function telegramToggle(formData: FormData) {
  await requireAdmin();
  const on = formData.get("on") === "1";
  if (on) {
    const sent = await sendTo(adminTelegramChats(), "✅ Вход в админку Sloyka по коду из Telegram включён. Коды для входа будут приходить сюда.");
    if (!sent) back("Ошибка: не получилось написать в Telegram — проверьте бота и id чата");
  }
  const s = await getSecurity();
  // запасные коды нужны при любом втором шаге
  const fresh = on && !s?.backupCodes.length ? newBackupCodes() : null;
  await db().adminSecurity.update({ where: { id: "main" }, data: { telegramEnabled: on, ...(fresh ? { backupCodes: fresh.hashes } : {}) } });
  if (fresh) await flashCodes(fresh.codes);
  back(on ? "Код в Telegram при входе включён" : "Код в Telegram выключен");
}

export async function backupRegenerate() {
  await requireAdmin();
  await getSecurity();
  const { codes, hashes } = newBackupCodes();
  await db().adminSecurity.update({ where: { id: "main" }, data: { backupCodes: hashes } });
  await flashCodes(codes);
  back("Новые запасные коды — старые больше не действуют");
}

/** Отключить устройство: все его входы закрываются, доверие снимается */
export async function deviceRevoke(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const me = await currentDevice();
  await db().adminDevice.update({ where: { id }, data: { revoked: true, trustedUntil: null } });
  await db().adminSession.updateMany({ where: { deviceId: id }, data: { revoked: true } });
  if (me?.id === id) redirect("/admin/login");
  back("Устройство отключено");
}

export async function deviceUntrust(formData: FormData) {
  await requireAdmin();
  await db().adminDevice.update({ where: { id: String(formData.get("id")) }, data: { trustedUntil: null } });
  back("Теперь на этом устройстве будет спрашиваться код");
}

/** Выйти везде, кроме текущего входа */
export async function logoutOthers() {
  await requireAdmin();
  const sid = await sessionIdFromCookie();
  await db().adminSession.updateMany({ where: { revoked: false, NOT: { id: sid ?? "" } }, data: { revoked: true } });
  back("Все остальные входы закрыты");
}
