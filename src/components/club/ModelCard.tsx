import Link from "next/link";
import { t, type Lang } from "@/lib/club/i18n";
import { BadgeStrip } from "./Badges";

type M = { slug: string; title: string; titleEn: string | null; images: string[]; badges: string[]; free: boolean; exclusive: boolean };

/** Карточка модели в каталоге клуба */
export function ModelCard({ m, lang, got, locked }: { m: M; lang: Lang; got: boolean; locked?: string }) {
  const title = (lang !== "ru" && m.titleEn) || m.title;
  return (
    <Link href={`/club/models/${m.slug}`} className={`club-card${m.exclusive ? " is-exclusive" : ""}`}>
      <span className="club-card__img">
        {m.images[0] ? <img src={m.images[0]} alt={title} loading="lazy" /> : <span className="club-card__ph">SLOYKA</span>}
        {m.images[0]?.endsWith("#set") && <span className="club-setnote">{t(lang, "setPhoto")}</span>}
        <BadgeStrip badges={m.badges} lang={lang} />
        {m.free && <span className="club-tag is-free">{t(lang, "free")}</span>}
        {m.exclusive && <span className="club-tag is-ex">{t(lang, "exclusive")}</span>}
      </span>
      <span className="club-card__title">{title}</span>
      {got ? <span className="club-card__state is-got">✓ {t(lang, "received")}</span> : locked ? <span className="club-card__state">🔒 {locked}</span> : null}
    </Link>
  );
}
