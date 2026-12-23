import { t, type Key, type Lang } from "@/lib/club/i18n";

const keys = new Set<string>([
  "sentOk", "collectionSoon", "errMail", "errBig", "errNoFiles", "errInactive", "exclusiveLockedShort", "limitOver", "needSub", "needLogin", "payFail", "payBusy", "payEmail", "payDup", "paySoon", "payReturn", "needConsent", "needCountry",
  "cancelDone", "cancelFail", "linkSent", "unknownEmail", "tooOften", "badEmail", "needAgree", "linkBad", "mailNotReady", "applyDone",
]);

/** Сообщение после действия: ?ok=… / ?e=… (только известные ключи — чужой текст в адресе не покажем) */
export function Flash({ lang, sp, email }: { lang: Lang; sp: Record<string, string | string[] | undefined>; email?: string }) {
  const ok = typeof sp.ok === "string" && keys.has(sp.ok) ? sp.ok : null;
  const e = typeof sp.e === "string" && keys.has(sp.e) ? sp.e : null;
  const k = (ok ?? e) as Key | null;
  if (!k) return null;
  const mail = typeof sp.email === "string" ? sp.email.slice(0, 120) : email ?? "";
  const text = t(lang, k, { email: mail });
  return (
    <p className={`club-flash ${ok ? "is-ok" : "is-err"}`} role="status">
      {text}
    </p>
  );
}
