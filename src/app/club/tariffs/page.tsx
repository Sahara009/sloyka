import type { Metadata } from "next";
import { clubLang, currentMember, memberState } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { t } from "@/lib/club/i18n";
import { TariffCards } from "@/components/club/TariffCards";
import { ClubAd } from "@/components/club/ClubAd";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Тарифы" };

export default async function Tariffs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const st = await memberState(member);
  return (
    <section className="club-section">
      <h1>{t(lang, "tariffs")}</h1>
      <Flash lang={lang} sp={await searchParams} />
      <TariffCards lang={lang} rub={member ? member.country === "RU" : lang === "ru"} current={st.quota.tier} loggedIn={!!member} />
      <ClubAd lang={lang} />
    </section>
  );
}
