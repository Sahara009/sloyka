import Link from "next/link";
import { t, type Lang } from "@/lib/club/i18n";

type M = { slug: string; title: string; titleEn: string | null; images: string[] };

/** Главная карточка категории — эксклюзив: счётчик, что осталось получить, затемнённое фото пока закрыт */
export function ExclusiveCard({
  m,
  lang,
  got,
  done,
  total,
  left,
}: {
  m: M;
  lang: Lang;
  got: boolean;
  done: number;
  total: number;
  left: M[];
}) {
  const name = (x: M) => (lang === "en" && x.titleEn) || x.title;
  const open = done >= total;
  const shown = left.slice(0, 8);
  return (
    <Link href={`/club/models/${m.slug}`} className={`club-excard${open || got ? "" : " is-locked"}`}>
      <span className="club-excard__img">
        {m.images[0] ? <img src={m.images[0]} alt={name(m)} loading="lazy" /> : <span className="club-card__ph">SLOYKA</span>}
        {!open && !got && <span className="club-excard__lock" aria-hidden="true">🔒</span>}
      </span>
      <span className="club-excard__body">
        <span className="club-tag is-ex">{t(lang, "exclusive")}</span>
        <span className="club-excard__title">{name(m)}</span>
        {total > 0 && (
          <span className="club-excard__count">
            {done}/{total}
          </span>
        )}
        <span className="club-muted small">{t(lang, "exclusiveCost")}</span>
        {got ? (
          <span className="club-card__state is-got">✓ {t(lang, "received")}</span>
        ) : open ? (
          <span className="club-card__state is-got">🎟 {t(lang, "exclusiveOpen")}</span>
        ) : (
          <span className="club-excard__left">
            <span className="small">{t(lang, "exclusiveLeft")}</span>{" "}
            {shown.map(name).join(", ")}
            {left.length > shown.length ? ` +${left.length - shown.length}` : ""}
          </span>
        )}
      </span>
    </Link>
  );
}
