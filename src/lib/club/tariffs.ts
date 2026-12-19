/* Тарифы SLOYKA CLUB — тексты и цены заказчика (16.12). Цены меняются здесь */
import type { Lang } from "./i18n";

export type Tariff = {
  id: "personal" | "commercial" | "exclusive";
  name: Record<Lang, string>;
  for: Record<Lang, string>;
  /** цена: рубли (для России) и доллары */
  price: { rub?: string; usd?: string };
  extra?: { rub?: string; usd?: string; max: number };
  points: Record<Lang, string[]>;
  /** личная — можно купить; коммерческая — в январе; VIP — заявка (юрист 19.12: «VIP» вместо «Эксклюзивная», в оферте так же) */
  status: "open" | "january" | "apply";
};

export const TARIFFS: Tariff[] = [
  {
    id: "personal",
    name: { ru: "Личная", en: "Personal" },
    for: { ru: "Для тех, кто печатает модели для себя и своей коллекции.", en: "For those who print models for themselves and their collection." },
    price: { rub: "1 200 ₽", usd: "$12" },
    extra: { rub: "500 ₽", usd: "$6", max: 5 },
    status: "open",
    points: {
      ru: [
        "5 билетов в месяц: 1 билет = 1 модель из базовой коллекции",
        "Можно докупить до 5 билетов в течение месяца",
        "Новинки — через 1 месяц после дропа",
        "Эксклюзивные коллекции («Одиссея» и др.) — к покупке через 2 месяца после дропа",
        "Бонус за всю базу: скидка 50 % на одну эксклюзивную коллекцию",
        "Лицензия: только личное некоммерческое использование — печать для себя, без права продажи",
      ],
      en: [
        "5 tickets a month: 1 ticket = 1 model from the base collection",
        "Buy up to 5 extra tickets during the month",
        "New releases — 1 month after the drop",
        "Exclusive collections (Odyssey and others) — available to buy 2 months after the drop",
        "Collect the whole base: 50% off one exclusive collection",
        "License: personal non-commercial use only — print for yourself, no right to sell",
      ],
    },
  },
  {
    id: "commercial",
    name: { ru: "Коммерческая", en: "Commercial" },
    for: { ru: "Для 3D-печатников, студий и продавцов физических изделий.", en: "For 3D-print makers, studios and sellers of physical products." },
    price: { usd: "$40" },
    extra: { usd: "$6", max: 10 },
    status: "january",
    points: {
      ru: [
        "10 билетов в месяц: 1 билет = 1 модель из базовой коллекции",
        "Можно докупить до 10 билетов в течение месяца",
        "Новинки — через 2 недели после дропа",
        "Эксклюзивные коллекции — к покупке через 1 месяц после дропа",
        "Бонус за всю базу: одна эксклюзивная коллекция бесплатно",
        "Онлайн-конструктор логотипов на весь срок подписки",
        "Лицензия: печать и продажа физических изделий только за пределами России, пока активна подписка (перепродажа файлов STL/3MF запрещена)",
        "Пакет на 12 месяцев — $440",
      ],
      en: [
        "10 tickets a month: 1 ticket = 1 model from the base collection",
        "Buy up to 10 extra tickets during the month",
        "New releases — 2 weeks after the drop",
        "Exclusive collections — available to buy 1 month after the drop",
        "Collect the whole base: one exclusive collection free",
        "Online logo constructor for the whole subscription",
        "License: print and sell physical products outside Russia only, while the subscription is active (reselling STL/3MF files is prohibited)",
        "12-month package — $440",
      ],
    },
  },
  {
    id: "exclusive",
    name: { ru: "VIP", en: "VIP" },
    for: { ru: "Максимальный доступ ко всему каталогу, инструментам и ранним релизам.", en: "Full access to the whole catalogue, tools and early releases." },
    price: { rub: "20 000 ₽ + 3 000 ₽/мес", usd: "$250 + from $33/mo" },
    status: "apply",
    points: {
      ru: [
        "Безлимитный доступ ко всей базовой коллекции",
        "Новинки — в день дропа",
        "Эксклюзивные коллекции — бесплатно через 2 недели после дропа",
        "Конструкторы логотипов и паттернов на весь срок подписки",
        "От 6 месяцев + единовременный паушальный взнос",
        "Лицензия: печать и продажа изделий в согласованных странах, пока активна подписка (по заявке)",
        "Можно использовать наши фото и Reels для своих соцсетей и витрин",
        "Статус официального партнёра: отметим вас как лицензированного продавца в наших соцсетях",
      ],
      en: [
        "Unlimited access to the whole base collection",
        "New releases on drop day",
        "Exclusive collections free 2 weeks after the drop",
        "Logo and pattern constructors for the whole subscription",
        "From 6 months + one-time entry fee: 6 months — $210 ($35/mo), 12 months — $400 ($33.3/mo), entry fee $250",
        "License: print and sell products in the agreed countries while the subscription is active (by application)",
        "You may use our photos and Reels for your own social media and storefronts",
        "Official partner status: we feature you as a licensed seller on our social media",
      ],
    },
  },
];
