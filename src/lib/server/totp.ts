/**
 * Одноразовые коды для Google Authenticator / Яндекс Ключа (TOTP, RFC 6238: SHA-1, 6 цифр, 30 секунд).
 */
import { createHmac, randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Новый секрет: 20 случайных байт в base32 */
export const newTotpSecret = () => base32Encode(randomBytes(20));

export function totpCode(secret: string | Buffer, counter: number, digits = 6): string {
  const key = typeof secret === "string" ? base32Decode(secret) : secret;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const num = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(num % 10 ** digits).padStart(digits, "0");
}

/** Проверка кода: допускаем расхождение часов ±30 секунд. Возвращает номер шага (чтобы один код не принимать дважды) или null */
export function verifyTotp(secret: string, code: string, now = Date.now()): number | null {
  const c = code.replace(/\D/g, "");
  if (c.length !== 6) return null;
  const step = Math.floor(now / 1000 / 30);
  for (const d of [0, -1, 1]) if (totpCode(secret, step + d) === c) return step + d;
  return null;
}

export function otpauthUrl(secret: string, account = "admin", issuer = "Sloyka") {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
