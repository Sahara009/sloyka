import type { Metadata } from "next";
import { clubLang, currentMember } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { t } from "@/lib/club/i18n";
import { TARIFFS } from "@/lib/club/tariffs";
import { ClubAd } from "@/components/club/ClubAd";

export const metadata: Metadata = { title: "Лицензии" };

/** Тексты лицензий — после юриста заменить на полные (заказчик пришлёт) */
export default async function License() {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  return (
    <section className="club-section club-doc">
      <h1>{t(lang, "licenseTitle")}</h1>
      <p className="club-lead">{t(lang, "licenseSoon")}</p>
      {TARIFFS.map((tr) => (
        <div key={tr.id} className="club-block">
          <h2>{tr.name[lang]}</h2>
          <ul>
            {tr.points[lang]
              .filter((p) => /лиценз|license|запрещ|prohibit|разреш|may use/i.test(p))
              .map((p) => (
                <li key={p}>{p}</li>
              ))}
          </ul>
        </div>
      ))}
      <ClubAd lang={lang} />
    </section>
  );
}
