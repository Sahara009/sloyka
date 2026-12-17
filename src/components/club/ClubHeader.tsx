import Link from "next/link";
import { setLang, logout } from "@/app/club/actions";
import { t, type Lang } from "@/lib/club/i18n";

/** Шапка клуба — своя, отдельно от магазина */
export function ClubHeader({ lang, loggedIn }: { lang: Lang; loggedIn: boolean }) {
  return (
    <header className="club-head">
      <Link href="/club" className="club-head__logo" aria-label="SLOYKA CLUB">
        SLOYKA <span>CLUB</span>
      </Link>
      <nav className="club-head__nav">
        <Link href="/club/models">{t(lang, "models")}</Link>
        <Link href="/club/tariffs">{t(lang, "tariffs")}</Link>
        <Link href={loggedIn ? "/club/account" : "/club/login"}>{loggedIn ? t(lang, "account") : t(lang, "login")}</Link>
      </nav>
      <div className="club-head__side">
        <form action={setLang} className="club-lang">
          <button name="lang" value="ru" className={lang === "ru" ? "is-on" : ""} aria-pressed={lang === "ru"}>
            RU
          </button>
          <button name="lang" value="en" className={lang === "en" ? "is-on" : ""} aria-pressed={lang === "en"}>
            EN
          </button>
        </form>
        {loggedIn && (
          <form action={logout}>
            <button className="club-link">{t(lang, "logout")}</button>
          </form>
        )}
      </div>
    </header>
  );
}
