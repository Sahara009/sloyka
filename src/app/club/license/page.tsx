import type { Metadata } from "next";
import { clubLang, currentMember } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { OFFER, OFFER_VERSION } from "@/lib/club/offer";
import { ClubAd } from "@/components/club/ClubAd";
import { locale, pick } from "@/lib/club/i18n";

export const metadata: Metadata = { title: "Лицензионный договор — SLOYKA CLUB" };

/** Публичная оферта (лицензионный договор) — текст юриста 19.12; на английском — перевод для удобства */
export default async function License() {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const doc = pick(OFFER, lang);
  const date = new Date(`${OFFER_VERSION}T12:00:00Z`).toLocaleDateString(locale(lang), { day: "numeric", month: "long", year: "numeric" });
  return (
    <section className="club-section club-doc">
      <h1>{doc.title}</h1>
      <p className="club-lead">
        {doc.subtitle} · {lang === "ru" ? "редакция от" : "version of"} {date}
      </p>
      {lang !== "ru" && (
        <p className="club-muted small">This English text is a translation for convenience. In case of any discrepancy, the Russian version prevails.</p>
      )}
      {doc.sections.map((s, i) => (
        <div key={s.h} className="club-block" id={`s${i + 1}`}>
          <h2>{s.h}</h2>
          {s.p.map((p) => (
            <p key={p.slice(0, 40)}>{p}</p>
          ))}
        </div>
      ))}
      <ClubAd lang={lang} />
    </section>
  );
}
