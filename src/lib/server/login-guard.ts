import "server-only";
import { randomInt } from "node:crypto";
import { sha256 } from "./auth";

/*
 * Защита от перебора (в памяти процесса — сайт работает одним процессом):
 * не больше 8 неудачных попыток за 15 минут с одного IP (пароль и коды считаются вместе).
 * Коды из Telegram тоже живут здесь: 6 цифр, 5 минут, 5 попыток.
 */
const WINDOW = 15 * 60_000;
const MAX_FAILS = 8;
const fails = new Map<string, number[]>();

export function tooManyAttempts(ip: string | null) {
  const key = ip ?? "?";
  const now = Date.now();
  const list = (fails.get(key) ?? []).filter((t) => now - t < WINDOW);
  fails.set(key, list);
  return list.length >= MAX_FAILS;
}
export function recordFail(ip: string | null) {
  const key = ip ?? "?";
  fails.set(key, [...(fails.get(key) ?? []), Date.now()]);
}
export function clearFails(ip: string | null) {
  fails.delete(ip ?? "?");
}

const tgCodes = new Map<string, { hash: string; exp: number; tries: number; sentAt: number }>();

/** Новый код для входа (по id ожидания). null — просили меньше минуты назад */
export function issueTelegramCode(pendingId: string): string | null {
  const prev = tgCodes.get(pendingId);
  if (prev && Date.now() - prev.sentAt < 60_000) return null;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  tgCodes.set(pendingId, { hash: sha256(code), exp: Date.now() + 5 * 60_000, tries: 0, sentAt: Date.now() });
  for (const [k, v] of tgCodes) if (v.exp < Date.now()) tgCodes.delete(k);
  return code;
}

export function checkTelegramCode(pendingId: string, code: string) {
  const c = tgCodes.get(pendingId);
  if (!c || c.exp < Date.now() || c.tries >= 5) return false;
  c.tries++;
  if (c.hash !== sha256(code.replace(/\D/g, ""))) return false;
  tgCodes.delete(pendingId);
  return true;
}
