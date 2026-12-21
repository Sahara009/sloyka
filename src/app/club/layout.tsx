import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ClubHeader } from "@/components/club/ClubHeader";
import { CookieBanner } from "@/components/consent/CookieBanner";
import { clubLang, currentMember, needLangChoice } from "@/lib/club/server";
import { LangChooser, LangSwitch } from "@/components/club/LangChoice";
import { hasDb } from "@/lib/server/db";
import { t } from "@/lib/club/i18n";
import "@/styles/club.css";

export const metadata: Metadata = {
  title: { default: "SLOYKA CLUB — модели для 3D-печати", template: "%s · SLOYKA CLUB" },
  description: "Модели Sloyka для 3D-печати: столики для тортов, модульные столики и подиумы. Файлы STL и 3MF по подписке с лицензией.",
};
export const dynamic = "force-dynamic";

/** SLOYKA CLUB — отдельный интерфейс: своя шапка и подвал, без корзины магазина */
export default async function ClubLayout({ children }: { children: ReactNode }) {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const chooseLang = hasDb ? await needLangChoice(member) : false;
  return (
    <div className="club" lang={lang}>
      <ClubHeader lang={lang} loggedIn={!!member} />
      <main className="club-main">{children}</main>
      <footer className="club-foot">
        <span>SLOYKA CLUB · {new Date().getFullYear()}</span>
        <Link href="/club/license">{t(lang, "licenseTitle")}</Link>
        <Link href="/legal/privacy">{t(lang, "privacy")}</Link>
        <Link href="/">{t(lang, "toShop")} →</Link>
        <LangSwitch lang={lang} />
      </footer>
      {chooseLang && <LangChooser lang={lang} />}
      <CookieBanner />
    </div>
  );
}
