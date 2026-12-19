import Link from "next/link";
import { buy } from "@/app/club/actions";
import { TARIFFS } from "@/lib/club/tariffs";
import { t, type Lang } from "@/lib/club/i18n";
import { addMonth, mskDay } from "@/lib/club/rules";
import { CONSENT_TEXT, CONSENT_VERSION } from "@/lib/club/offer";

/** Карточки тарифов. Россия — цены в рублях (где есть), остальные — в долларах */
export function TariffCards({ lang, rub, current, loggedIn }: { lang: Lang; rub: boolean; current: string | null; loggedIn: boolean }) {
  // оферта п. 7.1–7.2: у кнопки — условия списаний (сумма, валюта, дата первого автоплатежа) и текст согласия
  const now = new Date();
  const firstAuto = addMonth(now, mskDay(now)).toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" });
  return (
    <div className="club-tariffs">
      {TARIFFS.filter((tr) => !(rub && tr.id === "commercial")).map((tr) => {
        const price = (rub && tr.price.rub) || tr.price.usd || tr.price.rub;
        const extra = tr.extra && ((rub && tr.extra.rub) || tr.extra.usd);
        return (
          <section key={tr.id} className={`club-tariff${tr.status === "open" ? " is-open" : ""}`}>
            <h3>{tr.name[lang]}</h3>
            <p className="club-tariff__for">{tr.for[lang]}</p>
            <p className={`club-tariff__price${(price ?? "").length > 12 ? " is-long" : ""}`}>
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
                <form action={buy} className="club-consent">
                  <input type="hidden" name="kind" value="personal" />
                  <input type="hidden" name="consent" value={CONSENT_VERSION} />
                  <button className="club-btn">{t(lang, "payAuto")}</button>
                  <p className="club-muted small">{t(lang, "autoTerms", { tariff: tr.name[lang], price: price ?? "", date: firstAuto })}</p>
                  <p className="club-muted small">
                    {t(lang, "consentLead")} <Link href="/club/license#s7">{lang === "ru" ? "п. 7" : "section 7"}</Link>
                  </p>
                  <p className="club-consent__text small">«{CONSENT_TEXT[lang]}»</p>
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
