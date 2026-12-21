import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import { redirect } from "next/navigation";
import { clubLang, currentMember } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { countriesFor, t } from "@/lib/club/i18n";
import { login, loginCode } from "@/app/club/actions";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Вход", robots: { index: false } };

/*
 * Вход и регистрация (18.12): на почту приходит 6-значный код + кнопка-ссылка.
 * Код вводится здесь же — работает на любом устройстве и в любом браузере.
 * Страна выбирается один раз при регистрации и фиксирует валюту: Россия — рубли, остальные — доллары (19.12).
 * Язык интерфейса — отдельно, на экране выбора языка.
 * Защита от ботов: невидимое поле-ловушка, лимиты по почте и IP, при наличии ключей — Cloudflare Turnstile.
 */
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const member = hasDb ? await currentMember() : null;
  if (member) redirect("/club/account");
  const lang = await clubLang(null);
  const reg = sp.mode === "register";
  const email = typeof sp.email === "string" ? sp.email.slice(0, 254) : "";
  const sent = (sp.ok === "codeSent" || sp.ok === "linkSent") && !!email;
  const turnstile = process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : null;
  return (
    <section className="club-section club-auth">
      <h1>{reg && !sent ? t(lang, "registerTitle") : t(lang, "loginTitle")}</h1>
      {!sent && <p className="club-lead">{reg ? t(lang, "registerText") : t(lang, "loginText")}</p>}
      <Flash lang={lang} sp={sp} />
      {sent ? (
        <>
          <form action={loginCode} className="club-form">
            <input type="hidden" name="email" value={email} />
            <label>
              {t(lang, "codeLabel")}
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]{6,7}"
                maxLength={7}
                placeholder="000000"
                className="club-code"
                autoFocus
              />
            </label>
            <button className="club-btn">{t(lang, "codeButton")}</button>
          </form>
          <p>
            <Link href={`/club/login?email=${encodeURIComponent(email)}`} className="club-link">
              {t(lang, "codeResend")}
            </Link>
          </p>
        </>
      ) : (
        <form action={login} className="club-form">
          <input type="hidden" name="mode" value={reg ? "register" : "login"} />
          {/* ловушка для ботов — человек это поле не видит */}
          <div className="club-hp" aria-hidden="true">
            <label>
              Website <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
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
                    {t(lang, "chooseCountry")}
                  </option>
                  {countriesFor(lang).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <small className="club-muted">{t(lang, "countryNote")}</small>
              </label>
              <label className="club-check">
                <input type="checkbox" name="news" /> {t(lang, "news")}
              </label>
              <label className="club-check">
                <input type="checkbox" name="agree" required />{" "}
                <span>
                  {t(lang, "agree")} (<Link href="/club/license">{t(lang, "licenseTitle")}</Link>, <Link href="/legal/privacy">{t(lang, "privacy")}</Link>)
                </span>
              </label>
            </>
          )}
          {turnstile && (
            <>
              <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
              <div className="cf-turnstile" data-sitekey={turnstile} data-theme="dark" data-language={lang} />
            </>
          )}
          <button className="club-btn">{reg ? t(lang, "register") : t(lang, "sendLink")}</button>
        </form>
      )}
      {!sent && (
        <p>
          <Link href={reg ? "/club/login" : "/club/login?mode=register"} className="club-link">
            {reg ? t(lang, "haveAccount") : t(lang, "noAccount")}
          </Link>
        </p>
      )}
    </section>
  );
}
