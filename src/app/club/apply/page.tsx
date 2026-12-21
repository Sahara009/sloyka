import type { Metadata } from "next";
import { clubLang, currentMember } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";
import { countriesFor, t } from "@/lib/club/i18n";
import { applyExclusive } from "@/app/club/actions";
import { Flash } from "@/components/club/Flash";

export const metadata: Metadata = { title: "Заявка на VIP-подписку" };

export default async function Apply({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const member = hasDb ? await currentMember() : null;
  const lang = await clubLang(member);
  return (
    <section className="club-section club-auth">
      <h1>{t(lang, "applyTitle")}</h1>
      <p className="club-lead">{t(lang, "applyText")}</p>
      <Flash lang={lang} sp={sp} />
      {sp.ok !== "applyDone" && (
        <form action={applyExclusive} className="club-form">
          <label>
            {t(lang, "applyName")}
            <input name="name" required maxLength={120} />
          </label>
          <label>
            {t(lang, "applyContact")}
            <input name="contact" required maxLength={160} defaultValue={member?.email ?? ""} />
          </label>
          <label>
            {t(lang, "country")}
            <select name="country" defaultValue={member?.country ?? (lang === "ru" ? "RU" : "")}>
              {countriesFor(lang).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t(lang, "applyCity")}
            <input name="city" maxLength={120} />
          </label>
          <label>
            {t(lang, "applyEquipment")}
            <textarea name="equipment" rows={3} maxLength={1000} placeholder={t(lang, "applyEquipmentHint")} />
          </label>
          <label>
            {t(lang, "applyExperience")}
            <textarea name="experience" rows={3} maxLength={1000} placeholder={t(lang, "applyExperienceHint")} />
          </label>
          <label>
            {t(lang, "applyShops")}
            <textarea name="shops" rows={4} maxLength={1000} />
          </label>
          <button className="club-btn">{t(lang, "applySend")}</button>
        </form>
      )}
    </section>
  );
}
