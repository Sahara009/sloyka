import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clubLang, currentMember, listModels, memberState } from "@/lib/club/server";
import { goldenTicket } from "@/lib/club/rules";
import { db, hasDb } from "@/lib/server/db";
import { countryName, currencyFor, locale, t } from "@/lib/club/i18n";
import { LangSwitch } from "@/components/club/LangChoice";
import { TARIFFS } from "@/lib/club/tariffs";
import { buy, cancelSubscription, getModel } from "@/app/club/actions";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Кабинет", robots: { index: false } };

export default async function Account({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!hasDb) redirect("/club");
  const member = await currentMember();
  if (!member) redirect("/club/login");
  const lang = await clubLang(member);
  const st = await memberState(member);
  const got = await db().clubDownload.findMany({ where: { memberId: member.id }, include: { model: true }, orderBy: { createdAt: "desc" } });
  const tariff = TARIFFS.find((x) => x.id === st.quota.tier);
  const golden = goldenTicket(await listModels(), st.downloaded);
  // границы периода — по Москве (оферта п. 3.3)
  const until = member.paidUntil
    ? `${member.paidUntil.toLocaleString(locale(lang), { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" })} ${t(lang, "msk")}`
    : undefined;
  return (
    <section className="club-section club-account">
      <h1>{t(lang, "account")}</h1>
      <Flash lang={lang} sp={await searchParams} email={member.email} />
      <div className="club-panels">
        <div className="club-panel">
          <p className="club-muted small">{t(lang, "yourLicense")}</p>
          <p className="club-license">{member.licenseNo}</p>
          <p className="club-muted small">{t(lang, "licenseHint")}</p>
          <p className="club-muted small">{member.email}</p>
          <p className="club-muted small">
            {t(lang, "country")}: {countryName(member.country, lang)} · {currencyFor(member.country) === "RUB" ? "₽" : "$"}
          </p>
          <div className="club-account-lang">
            <span className="club-muted small">{t(lang, "interfaceLang")}:</span> <LangSwitch lang={lang} />
          </div>
        </div>
        <div className="club-panel">
          <p className="club-muted small">{t(lang, "tier")}</p>
          {tariff ? (
            <>
              <p className="club-big">{tariff.name[lang]}</p>
              <p className="club-muted small">
                {t(lang, "activeUntil")} {until}
              </p>
              <p>
                {t(lang, "downloadsLeft")}: <b>{st.quota.left}</b> {t(lang, "of")} {st.quota.limit + st.quota.extra}
                {st.quota.extra > 0 && (
                  <span className="club-muted small">
                    {" "}
                    ({t(lang, "extraBought")}: {st.quota.extra})
                  </span>
                )}
              </p>
              <div className="club-row">
                {st.quota.canBuyExtra > 0 && (
                  <form action={buy}>
                    <input type="hidden" name="kind" value="extra" />
                    <button className="club-btn is-ghost">{t(lang, "buyExtra")}</button>
                  </form>
                )}
                {member.contractId && (
                  <form action={cancelSubscription}>
                    <button className="club-link">{t(lang, "cancelSub")}</button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="club-big">{t(lang, "noTier")}</p>
              <Link href="/club/tariffs" className="club-btn">
                {t(lang, "subscribe")}
              </Link>
            </>
          )}
        </div>
      </div>

      {golden.total > 0 && (
        <div className={`club-golden${golden.earned ? " is-earned" : ""}`}>
          <p className="club-big">🎫 {t(lang, "goldenTitle")}</p>
          <p className="club-muted small">{golden.earned ? t(lang, "goldenEarned") : t(lang, "goldenProgress", { got: golden.got, total: golden.total })}</p>
        </div>
      )}

      <h2>{t(lang, "yourModels")}</h2>
      {got.length ? (
        <ul className="club-got">
          {got.map((g) => (
            <li key={g.id}>
              <Link href={`/club/models/${g.model.slug}`}>{(lang !== "ru" && g.model.titleEn) || g.model.title}</Link>
              <span className="club-muted small">{(g.sentAt ?? g.createdAt).toLocaleDateString(locale(lang))}</span>
              <form action={getModel}>
                <input type="hidden" name="model" value={g.modelId} />
                <input type="hidden" name="from" value="/club/account" />
                <button className="club-link">{t(lang, "resend")}</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="club-muted">{t(lang, "noModels")}</p>
      )}
    </section>
  );
}
