import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clubLang, currentMember, listModels, memberState } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { CATEGORIES, exclusiveProgress, isCategory } from "@/lib/club/rules";
import { t } from "@/lib/club/i18n";
import { ModelCard } from "@/components/club/ModelCard";
import { ExclusiveCard } from "@/components/club/ExclusiveCard";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Модели" };

export default async function Models({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const cat = isCategory(sp.c) ? sp.c : null;
  // коллекции живут в своём разделе (20.12)
  if (cat && CATEGORIES.find((c) => c.id === cat)?.collection) redirect("/club/collections");
  const cats = CATEGORIES.filter((c) => !c.collection);
  const all = hasDb ? await listModels() : [];
  const st = await memberState(member);
  const shown = cats.filter((c) => !cat || c.id === cat);
  return (
    <section className="club-section">
      <h1>{t(lang, "models")}</h1>
      <Flash lang={lang} sp={sp} />
      <nav className="club-tabs">
        <Link href="/club/models" className={!cat ? "is-on" : ""}>
          {t(lang, "allModels")}
        </Link>
        {cats.map((c) => (
          <Link key={c.id} href={`/club/models?c=${c.id}`} className={cat === c.id ? "is-on" : ""}>
            {c[lang]}
          </Link>
        ))}
      </nav>
      {shown.map((c) => {
        const list = all.filter((m) => m.category === c.id);
        const prog = exclusiveProgress<(typeof all)[number]>(c.id, all, st.downloaded);
        const ex = list.filter((m) => m.exclusive);
        const rest = list.filter((m) => !m.exclusive);
        return (
          <div key={c.id} className="club-block">
            <h2>{c[lang]}</h2>
            {list.length ? (
              <>
                {ex.map((m) => (
                  <ExclusiveCard key={m.id} m={m} lang={lang} got={st.downloaded.has(m.id)} done={prog.done} total={prog.total} left={prog.left} />
                ))}
                <div className="club-grid">
                  {rest.map((m) => (
                    <ModelCard key={m.id} m={m} lang={lang} got={st.downloaded.has(m.id)} />
                  ))}
                </div>
              </>
            ) : (
              <p className="club-muted">{t(lang, "categoryEmpty")}</p>
            )}
          </div>
        );
      })}
    </section>
  );
}
