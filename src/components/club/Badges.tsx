import type { ReactNode } from "react";
import { BADGES, isBadge, type BadgeId } from "@/lib/club/rules";
import type { Lang } from "@/lib/club/i18n";

/** Значки меток моделей (клей, L-size, тест соединения, CoreXY, AMS / без AMS) */
const icons: Record<BadgeId, ReactNode> = {
  glue: <path d="M9 3h6v4l2 3v10a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V10l2-3z M9 7h6" />,
  lsize: <path d="M4 4h16v16H4z M4 9h5V4 M15 20v-5h5" />,
  wrench: <path d="M14.5 4a4.5 4.5 0 0 0-4.2 6.1L4 16.4 7.6 20l6.3-6.3A4.5 4.5 0 0 0 20 9.5l-2.7 2.7-3.5-3.5L16.5 6A4.5 4.5 0 0 0 14.5 4z" />,
  xycore: <path d="M4 12h16 M12 4v16 M4 12l3-3 M4 12l3 3 M20 12l-3-3 M20 12l-3 3 M12 4 9 7 M12 4l3 3 M12 20l-3-3 M12 20l3-3" />,
  noams: <path d="M6 6h5v12H6z M13 6h5v12h-5z" />,
  ams: <path d="M5 8h14v10H5z M8 8V5 M12 8V5 M16 8V5" />,
};

export function BadgeIcon({ id }: { id: BadgeId }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {icons[id]}
    </svg>
  );
}

/** Значки поверх главного фото */
export function BadgeStrip({ badges, lang }: { badges: string[]; lang: Lang }) {
  const list = badges.filter(isBadge);
  if (!list.length) return null;
  return (
    <div className="club-badges">
      {list.map((b) => (
        <span key={b} className="club-badge" title={BADGES[b].hint[lang]}>
          <BadgeIcon id={b} />
          {BADGES[b][lang]}
        </span>
      ))}
    </div>
  );
}

/** То же текстом — в описании модели */
export function BadgeList({ badges, lang }: { badges: string[]; lang: Lang }) {
  const list = badges.filter(isBadge);
  if (!list.length) return null;
  return (
    <ul className="club-badge-list">
      {list.map((b) => (
        <li key={b}>
          <BadgeIcon id={b} />
          <span>
            <b>{BADGES[b][lang]}</b> — {BADGES[b].hint[lang]}
          </span>
        </li>
      ))}
    </ul>
  );
}
