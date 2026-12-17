import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clubLang, currentMember } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { COUNTRIES, t } from "@/lib/club/i18n";
import { login } from "@/app/club/actions";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Вход", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const member = hasDb ? await currentMember() : null;
  if (member) redirect("/club/account");
  const lang = await clubLang(null);
  const reg = sp.mode === "register";
  const email = typeof sp.email === "string" ? sp.email.slice(0, 254) : "";
  const sent = sp.ok === "linkSent";
  return (
    <section className="club-section club-auth">
      <h1>{reg ? t(lang, "registerTitle") : t(lang, "loginTitle")}</h1>
      <p className="club-lead">{reg ? t(lang, "registerText") : t(lang, "loginText")}</p>
      <Flash lang={lang} sp={sp} />
      {!sent && (
        <form action={login} className="club-form">
          <input type="hidden" name="mode" value={reg ? "register" : "login"} />
          <label>
            {t(lang, "email")}
            <input type="email" name="email" required maxLength={254} autoComplete="email" defaultValue={email} />
          </label>
          {reg && (
            <>
              <label>
                {t(lang, "country")}
                <select name="country" required defaultValue={lang === "ru" ? "RU" : ""}>
                  <option value="" disabled>
                    —
                  </option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t(lang, "language")}
                <select name="lang" defaultValue={lang}>
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </label>
              <label className="club-check">
                <input type="checkbox" name="news" /> {t(lang, "news")}
              </label>
              <label className="club-check">
                <input type="checkbox" name="agree" required />{" "}
                <span>
                  {t(lang, "agree")} (<Link href="/club/license">{t(lang, "licenseTitle")}</Link>, <Link href="/legal/privacy">privacy</Link>)
                </span>
              </label>
            </>
          )}
          <button className="club-btn">{reg ? t(lang, "register") : t(lang, "sendLink")}</button>
        </form>
      )}
      <p>
        <Link href={reg ? "/club/login" : "/club/login?mode=register"} className="club-link">
          {reg ? t(lang, "haveAccount") : t(lang, "noAccount")}
        </Link>
      </p>
    </section>
  );
}
