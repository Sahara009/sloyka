import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clubLang, currentMember, filesOf, listModels, memberState, modelBySlug } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { CATEGORIES, decide, exclusiveProgress } from "@/lib/club/rules";
import { t } from "@/lib/club/i18n";
import { buy, getModel } from "@/app/club/actions";
import { BadgeList, BadgeStrip } from "@/components/club/Badges";
import { Flash } from "@/components/club/Flash";
import { ModelGallery } from "@/components/club/ModelGallery";

const mb = (n: number, lang: string) =>
  n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} ${lang === "ru" ? "КБ" : "KB"}`
    : `${(n / 1024 / 1024).toFixed(1).replace(".", lang === "ru" ? "," : ".")} ${lang === "ru" ? "МБ" : "MB"}`;

type P = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  if (!hasDb) return {};
  const m = await modelBySlug((await params).slug);
  return m ? { title: m.title, description: m.description?.slice(0, 160) } : {};
}

export default async function ModelPage({ params, searchParams }: P) {
  if (!hasDb) notFound();
  const { slug } = await params;
  const model = await modelBySlug(slug);
  if (!model || !model.active) notFound();
  const member = await currentMember();
  const lang = await clubLang(member);
  const st = await memberState(member);
  const all = await listModels(model.category);
  const d = decide(member, model, { downloaded: st.downloaded, used: st.used, categoryModels: all });
  const title = (lang !== "ru" && model.titleEn) || model.title;
  const text = (lang !== "ru" && model.descriptionEn) || model.description || "";
  const cat = CATEGORIES.find((c) => c.id === model.category);
  const prog = exclusiveProgress<(typeof all)[number]>(model.category, all, st.downloaded);
  const from = `/club/models/${model.slug}`;
  const kit = filesOf(model.files);

  let action: ReactNode;
  if (d.ok) {
    action = (
      <form action={getModel}>
        <input type="hidden" name="model" value={model.id} />
        <input type="hidden" name="from" value={from} />
        <button className="club-btn">{d.via === "resend" ? t(lang, "resend") : t(lang, "getByMail")}</button>
        {d.via === "exclusive" && <p className="club-muted small">{t(lang, "exclusiveCost")}</p>}
        {d.via !== "resend" && d.costs && st.quota.tier && (
          <p className="club-muted small">
            {t(lang, "downloadsLeft")}: {st.quota.left} {t(lang, "of")} {st.quota.limit + st.quota.extra}
          </p>
        )}
      </form>
    );
  } else if (d.reason === "login") {
    action = (
      <Link href="/club/login?mode=register" className="club-btn">
        {t(lang, "needLogin")}
      </Link>
    );
  } else if (d.reason === "subscribe") {
    action = (
      <Link href="/club/tariffs" className="club-btn">
        {t(lang, "needSub")}
      </Link>
    );
  } else if (d.reason === "collection") {
    action = <p className="club-note">{t(lang, "collectionSoon")}</p>;
  } else if (d.reason === "locked") {
    action = (
      <div className="club-note">
        <p>🔒 {t(lang, "exclusiveLocked", { done: prog.done, total: prog.total })}</p>
        <p className="small">
          {t(lang, "exclusiveLeft")}{" "}
          {prog.left.map((x, i) => (
            <span key={x.id}>
              {i > 0 && ", "}
              <Link href={`/club/models/${x.slug}`}>{(lang !== "ru" && x.titleEn) || x.title}</Link>
            </span>
          ))}
        </p>
        <p className="small">{t(lang, "exclusiveCost")}</p>
      </div>
    );
  } else if (d.reason === "limit") {
    action = (
      <div>
        <p className="club-note">{t(lang, "limitOver")}</p>
        {st.quota.canBuyExtra > 0 && (
          <form action={buy}>
            <input type="hidden" name="kind" value="extra" />
            <button className="club-btn">{t(lang, "buyExtra")}</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <article className="club-model">
      <ModelGallery images={model.images} title={title} setLabel={t(lang, "setPhoto")}>
        <BadgeStrip badges={model.badges} lang={lang} />
      </ModelGallery>
      <div className="club-model__info">
        <Link href={cat?.collection ? "/club/collections" : `/club/models?c=${model.category}`} className="club-kicker">
          {cat?.[lang]}
        </Link>
        <h1>
          {title}
          {model.free && <span className="club-tag is-free">{t(lang, "free")}</span>}
          {model.exclusive && <span className="club-tag is-ex">{t(lang, "exclusive")}</span>}
        </h1>
        <Flash lang={lang} sp={await searchParams} email={member?.email} />
        {text && (
          <div className="club-text">
            {text.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
        {model.badges.length > 0 && (
          <>
            <h2 className="club-h3">{t(lang, "printNotes")}</h2>
            <BadgeList badges={model.badges} lang={lang} />
          </>
        )}
        {kit.length > 0 && (
          <>
            <h2 className="club-h3">{t(lang, "kit")}</h2>
            <ul className="club-kit">
              {kit.map((f) => (
                <li key={f.path}>
                  {f.name} <span className="club-muted">· {mb(f.size, lang)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="club-h3">{t(lang, "modelLicenseTitle")}</h2>
        <p className="club-muted small">
          {t(lang, "licenseShort")}{" "}
          <Link href="/club/license">{t(lang, "licenseMore")}</Link>
        </p>
        <div className="club-model__action">
          {action}
          <p className="club-muted small">{t(lang, "filesByMail")}</p>
        </div>
      </div>
    </article>
  );
}
