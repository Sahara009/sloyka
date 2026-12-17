import { clubAd } from "@/data/club-ad";
import type { Lang } from "@/lib/club/i18n";

/**
 * Рекламный блок партнёра (заказчик, 11.12): место заложено, по умолчанию выключен.
 * Включается в src/data/club-ad.ts. Показываем только по-русски — партнёр российский.
 */
export function ClubAd({ lang }: { lang: Lang }) {
  if (!clubAd.enabled || lang !== "ru") return null;
  return (
    <a className="club-ad" href={clubAd.href} target="_blank" rel="noopener sponsored">
      <span className="club-ad__label">Партнёр</span>
      {clubAd.image && <img src={clubAd.image} alt="" loading="lazy" />}
      <span className="club-ad__text">
        <b>{clubAd.title}</b>
        {clubAd.text}
      </span>
    </a>
  );
}
