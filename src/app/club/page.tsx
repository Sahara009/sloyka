import Link from "next/link";
import { clubLang, currentMember, listModels, memberState } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { CATEGORIES } from "@/lib/club/rules";
import { t } from "@/lib/club/i18n";
import { TariffCards } from "@/components/club/TariffCards";
import { ModelCard } from "@/components/club/ModelCard";
import { ClubAd } from "@/components/club/ClubAd";

export default async function ClubHome() {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const models = hasDb ? await listModels() : [];
  const st = await memberState(member);
  const rub = member ? member.country === "RU" : lang === "ru";
  const free = models.filter((m) => m.free).slice(0, 4);
  return (
    <>
      <section className="club-hero">
        <p className="club-kicker">SLOYKA CLUB</p>
        <h1>{t(lang, "heroTitle")}</h1>
        <p className="club-lead">{t(lang, "heroText")}</p>
        <div className="club-row">
          <Link href="/club/models" className="club-btn">
            {t(lang, "heroCta")}
          </Link>
          <Link href="/club/tariffs" className="club-btn is-ghost">
            {t(lang, "heroCta2")}
          </Link>
        </div>
      </section>

      <section className="club-cats">
        {CATEGORIES.map((c) => {
          const list = models.filter((m) => m.category === c.id);
          const cover = list.find((m) => m.images[0])?.images[0];
          return (
            <Link key={c.id} href={`/club/models?c=${c.id}`} className="club-cat">
              <span className="club-cat__img">{cover ? <img src={cover} alt="" loading="lazy" /> : null}</span>
              <span className="club-cat__name">{c[lang]}</span>
              <span className="club-cat__count">{list.length || t(lang, "soon")}</span>
            </Link>
          );
        })}
      </section>

      {free.length > 0 && (
        <section className="club-section">
          <h2>MINIES · {t(lang, "free")}</h2>
          <div className="club-grid">
            {free.map((m) => (
              <ModelCard key={m.id} m={m} lang={lang} got={st.downloaded.has(m.id)} />
            ))}
          </div>
        </section>
      )}

      <section className="club-section" id="tariffs">
        <h2>{t(lang, "tariffs")}</h2>
        <TariffCards lang={lang} rub={rub} current={st.quota.tier} loggedIn={!!member} />
      </section>
      <ClubAd lang={lang} />
    </>
  );
}
