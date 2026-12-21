"use client";

import { usePathname } from "next/navigation";
import { LANGS, type Lang } from "@/lib/club/i18n";

/*
 * Язык интерфейса клуба (19.12, Сергей): после заставки гость выбирает язык,
 * дальше его можно сменить в подвале (и в кабинете). Валюта от языка не зависит — она от страны.
 * 21.12: обычные ссылки на /club/lang, а не формы — работают и там, где скрипты сайта не запустились (старые iPhone).
 */
const href = (code: Lang, path: string) => `/club/lang?${new URLSearchParams({ l: code, from: path })}`;

/** «Выберите язык» на всех языках — гость может ещё не понимать язык браузера */
const TITLE: Record<Lang, string> = {
  pt: "Escolha um idioma",
  tr: "Dil seçin",
  ru: "Выберите язык",
  en: "Choose a language",
  es: "Elige un idioma",
  de: "Sprache wählen",
  fr: "Choisissez une langue",
  it: "Scegli una lingua",
};

/** Экран выбора языка — поверх страницы, виден, когда уходит заставка */
export function LangChooser({ lang }: { lang: Lang }) {
  const path = usePathname() || "/club";
  const others = LANGS.filter((l) => l.code !== lang).map((l) => TITLE[l.code]);
  return (
    <div className="club-langpick" role="dialog" aria-modal="true" aria-labelledby="club-langpick-title">
      <div className="club-langpick__box">
        <p className="club-langpick__logo">
          SLOYKA <span>CLUB</span>
        </p>
        <h2 id="club-langpick-title">{TITLE[lang]}</h2>
        <p className="club-langpick__also" aria-hidden="true">
          {others.join(" · ")}
        </p>
        <div className="club-langpick__list">
          {LANGS.map((l) => (
            <a key={l.code} href={href(l.code, path)} rel="nofollow" className={`club-langpick__btn${l.code === lang ? " is-guess" : ""}`} lang={l.code}>
              {l.name}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Переключатель языка в подвале */
export function LangSwitch({ lang }: { lang: Lang }) {
  const path = usePathname() || "/club";
  return (
    <nav className="club-langswitch" aria-label="Language">
      {LANGS.map((l) => (
        <a key={l.code} href={href(l.code, path)} rel="nofollow" className={l.code === lang ? "is-on" : undefined} title={l.name} lang={l.code} aria-current={l.code === lang || undefined}>
          {l.code.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
