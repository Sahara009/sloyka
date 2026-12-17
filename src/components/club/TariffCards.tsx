import Link from "next/link";
import { buy } from "@/app/club/actions";
import { TARIFFS } from "@/lib/club/tariffs";
import { t, type Lang } from "@/lib/club/i18n";

/** Карточки тарифов. Россия — цены в рублях (где есть), остальные — в долларах */
export function TariffCards({ lang, rub, current, loggedIn }: { lang: Lang; rub: boolean; current: string | null; loggedIn: boolean }) {
  return (
    <div className="club-tariffs">
      {TARIFFS.map((tr) => {
        const price = (rub && tr.price.rub) || tr.price.usd || tr.price.rub;
        const extra = tr.extra && ((rub && tr.extra.rub) || tr.extra.usd);
        return (
          <section key={tr.id} className={`club-tariff${tr.status === "open" ? " is-open" : ""}`}>
            <h3>{tr.name[lang]}</h3>
            <p className="club-tariff__for">{tr.for[lang]}</p>
            <p className="club-tariff__price">
              {price}
              {tr.id !== "exclusive" && <small> / {t(lang, "perMonth")}</small>}
            </p>
            {extra && (
              <p className="club-tariff__extra">
                {t(lang, "extraModel")}: {extra} · {t(lang, "upTo", { n: tr.extra!.max })}
              </p>
            )}
            <ul>
              {tr.points[lang].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {current === tr.id ? (
              <span className="club-btn is-ghost is-static">{t(lang, "current")}</span>
            ) : tr.status === "open" ? (
              loggedIn ? (
                <form action={buy}>
                  <input type="hidden" name="kind" value="personal" />
                  <button className="club-btn">{t(lang, "subscribe")}</button>
                </form>
              ) : (
                <Link href="/club/login?mode=register" className="club-btn">
                  {t(lang, "subscribe")}
                </Link>
              )
            ) : tr.status === "apply" ? (
              <Link href="/club/apply" className="club-btn is-ghost">
                {t(lang, "applySend")}
              </Link>
            ) : (
              <span className="club-btn is-ghost is-static">{t(lang, "inJanuary")}</span>
            )}
          </section>
        );
      })}
    </div>
  );
}
