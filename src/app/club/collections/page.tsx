import type { Metadata } from "next";
import { clubLang, currentMember, listModels, memberState } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { CATEGORIES } from "@/lib/club/rules";
import { t } from "@/lib/club/i18n";
import { ModelCard } from "@/components/club/ModelCard";

export const metadata: Metadata = { title: "Коллекции" };

/** Коллекции («Одиссея» и др.) — отдельный раздел на уровне «Моделей» (Сергей, 20.12). Продаются целиком, не по подписке. */
export default async function Collections() {
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  const ids = new Set(CATEGORIES.filter((c) => c.collection).map((c) => c.id as string));
  const list = (hasDb ? await listModels() : []).filter((m) => ids.has(m.category));
  const st = await memberState(member);
  return (
    <section className="club-section">
      <h1>{t(lang, "collections")}</h1>
      <p className="club-lead">{t(lang, "collectionsText")}</p>
      {list.length ? (
        <div className="club-grid club-grid--wide">
          {list.map((m) => (
            <ModelCard key={m.id} m={m} lang={lang} got={st.downloaded.has(m.id)} />
          ))}
        </div>
      ) : (
        <p className="club-muted">{t(lang, "categoryEmpty")}</p>
      )}
    </section>
  );
}
