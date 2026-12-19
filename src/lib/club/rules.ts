/*
 * SLOYKA CLUB — правила доступа к моделям (заказчик, 16.12). Чистые функции: работают и на сервере, и в тестах.
 *
 *  • Личная подписка: 5 моделей в месяц подписки + докупка до 5 штук в том же месяце.
 *  • Коммерческая (январь): 10 + до 10. VIP (январь): без лимита.
 *  • MINIES (free) — сразу и вне лимита.
 *  • Эксклюзив категории открывается, когда получены все остальные модели этой категории (18.12: стоит 1 билет,
 *    бесплатные модели вроде MINIES засчитываются сразу). Все эксклюзивы клуба → золотой билет.
 *  • Уже полученную модель можно прислать на почту ещё раз — лимит не тратится.
 */

export const CATEGORIES = [
  // порядок — как у заказчика (18.12)
  { id: "podiums", ru: "Подиумы", en: "Podiums", collection: false },
  { id: "cakes", ru: "Столики для тортов", en: "Cake stands", collection: false },
  { id: "modular", ru: "Модульные столики", en: "Modular tables", collection: false },
  { id: "stands", ru: "Модульные стойки", en: "Modular stands", collection: false },
  { id: "artdecor", ru: "Арт-декор", en: "Art decor", collection: false },
  { id: "organizers", ru: "Органайзеры", en: "Organizers", collection: false },
  // коллекции (капсулы: «Одиссея» и др.) — не по подписке, покупаются отдельно; продажа — следующим этапом
  { id: "collections", ru: "Коллекции", en: "Collections", collection: true },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const isCategory = (v: unknown): v is CategoryId => CATEGORIES.some((c) => c.id === v);
export const isCollection = (category: string) => CATEGORIES.some((c) => c.id === category && c.collection);

export type TierId = "personal" | "commercial" | "exclusive";
export const TIERS: Record<TierId, { limit: number; extraMax: number; open: boolean }> = {
  personal: { limit: 5, extraMax: 5, open: true },
  commercial: { limit: 10, extraMax: 10, open: false }, // в январе
  exclusive: { limit: Infinity, extraMax: 0, open: false }, // в январе, пока через заявку
};

/** Метки моделей: значок на фото + строка в описании */
export const BADGES = {
  glue: { ru: "Клей", en: "Glue", hint: { ru: "Модель требует склейки", en: "The model needs gluing" } },
  lsize: { ru: "L-size", en: "L-size", hint: { ru: "Печать на большой области 32×33 см — не подойдёт для маленьких принтеров", en: "Needs a large 32×33 cm build plate — not for small printers" } },
  wrench: {
    ru: "Тест соединения",
    en: "Fit test",
    hint: {
      ru: "Несколько профилей соединения: перед печатью распечатайте тестовый образец на своём принтере и пластике и выберите подходящий профиль",
      en: "Several joint profiles: print the test piece on your printer and filament first and pick the profile that fits",
    },
  },
  xycore: { ru: "CoreXY", en: "CoreXY", hint: { ru: "Для лучшего качества рекомендуем принтеры CoreXY (не «дрыгостолы»)", en: "Best printed on CoreXY printers (not bed-slingers)" } },
  noams: { ru: "Без AMS", en: "No AMS", hint: { ru: "Модель разделена на цветные детали — можно печатать без AMS, по отдельности", en: "Split into colour parts — print them separately, no AMS needed" } },
  ams: { ru: "AMS", en: "AMS", hint: { ru: "Печать в двух и более цветах со сменой филамента (AMS)", en: "Multi-colour print with filament changes (AMS)" } },
} as const;
export type BadgeId = keyof typeof BADGES;
export const isBadge = (v: unknown): v is BadgeId => typeof v === "string" && v in BADGES;

const DAY = 24 * 3600 * 1000;
/** Длина месяца подписки — как продлевает Lava (31 день с запасом на задержку списания) */
/** (устар.) примерная длина месяца — только для подсказок; сам период — календарный, см. addMonth */
export const PERIOD_DAYS = 31;

/*
 * Период подписки (оферта п. 3.3, 19.12): первый месяц — с оплаты до того же времени того же числа
 * следующего месяца; нет такого числа — последний день месяца; при продлении — от исходного числа.
 * Границы — по московскому времени (UTC+3, без перехода на летнее).
 */
const MSK = 3 * 3600e3;
/** число месяца по Москве */
export const mskDay = (d: Date) => new Date(d.getTime() + MSK).getUTCDate();
/** +n календарных месяцев по Москве; день — anchorDay (число первой оплаты), не больше последнего дня месяца */
export function addMonth(d: Date, anchorDay?: number | null, n = 1): Date {
  const m = new Date(d.getTime() + MSK);
  const y = m.getUTCFullYear();
  const mon = m.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, mon + 1, 0)).getUTCDate();
  const day = Math.min(anchorDay ?? m.getUTCDate(), last);
  return new Date(Date.UTC(y, mon, day, m.getUTCHours(), m.getUTCMinutes(), m.getUTCSeconds(), m.getUTCMilliseconds()) - MSK);
}

type MemberLike = { tier: string | null; paidUntil: Date | null; extraSlots: number; extraPeriod: string | null; anchorDay?: number | null };
type ModelLike = { id: string; category: string; exclusive: boolean; free: boolean; active: boolean };

export const isTier = (v: unknown): v is TierId => v === "personal" || v === "commercial" || v === "exclusive";
export function activeTier(m: MemberLike, now = new Date()): TierId | null {
  return isTier(m.tier) && m.paidUntil && m.paidUntil.getTime() > now.getTime() ? m.tier : null;
}

/** Месяц подписки, в котором мы сейчас: ключ — дата его начала (YYYY-MM-DD) */
export function periodKey(m: MemberLike, now = new Date()): string | null {
  if (!activeTier(m, now) || !m.paidUntil) return null;
  const anchor = m.anchorDay ?? mskDay(m.paidUntil);
  let start = addMonth(m.paidUntil, anchor, -1);
  // оплачено вперёд на несколько месяцев — считаем текущий
  for (let k = 2; start.getTime() > now.getTime() && k < 60; k++) start = addMonth(m.paidUntil, anchor, -k);
  return new Date(start.getTime() + MSK).toISOString().slice(0, 10);
}

/** Сколько скачиваний ещё доступно в этом месяце: по тарифу и докупленные */
export function quota(m: MemberLike, usedThisPeriod: number, now = new Date()) {
  const tier = activeTier(m, now);
  if (!tier) return { tier: null, limit: 0, extra: 0, used: usedThisPeriod, left: 0, canBuyExtra: 0 };
  const t = TIERS[tier];
  const period = periodKey(m, now);
  const extra = m.extraPeriod === period ? m.extraSlots : 0;
  const left = Math.max(0, t.limit + extra - usedThisPeriod);
  return { tier, limit: t.limit, extra, used: usedThisPeriod, left, canBuyExtra: Math.max(0, t.extraMax - extra) };
}

export type Decision =
  | { ok: true; via: "resend" | "free" | "exclusive" | "limit" | "extra"; costs: boolean }
  | { ok: false; reason: "inactive" | "login" | "subscribe" | "locked" | "limit" | "collection" };

/**
 * Можно ли выдать модель.
 * downloaded — id уже полученных моделей; used — сколько скачиваний по лимиту в этом месяце;
 * categoryModels — все активные модели той же категории (для эксклюзива).
 */
export function decide(
  member: MemberLike | null,
  model: ModelLike,
  ctx: { downloaded: Set<string>; used: number; categoryModels: ModelLike[]; now?: Date },
): Decision {
  const now = ctx.now ?? new Date();
  if (!model.active) return { ok: false, reason: "inactive" };
  if (!member) return { ok: false, reason: "login" };
  // повторная выдача — только пока действует подписка (оферта п. 3.5, 8.3: права прекращаются вместе с подпиской)
  if (ctx.downloaded.has(model.id) && (model.free || activeTier(member, now))) return { ok: true, via: "resend", costs: false };
  if (model.free) return { ok: true, via: "free", costs: false };
  if (isCollection(model.category)) return { ok: false, reason: "collection" };
  const tier = activeTier(member, now);
  if (!tier) return { ok: false, reason: "subscribe" };
  if (model.exclusive) {
    const p = exclusiveProgress(model.category, ctx.categoryModels, ctx.downloaded);
    if (!p.open) return { ok: false, reason: "locked" };
  }
  const q = quota(member, ctx.used, now);
  if (q.left <= 0) return { ok: false, reason: "limit" };
  if (model.exclusive) return { ok: true, via: "exclusive", costs: true }; // эксклюзив тоже стоит 1 билет
  return { ok: true, via: ctx.used >= q.limit ? "extra" : "limit", costs: true };
}

/** Прогресс до эксклюзива категории: бесплатные модели (MINIES) засчитываются сразу, left — что ещё получить */
export function exclusiveProgress<T extends ModelLike>(category: string, models: T[], downloaded: Set<string>) {
  const rest = models.filter((x) => x.category === category && !x.exclusive && x.active);
  const isDone = (x: T) => x.free || downloaded.has(x.id);
  const done = rest.filter(isDone).length;
  // в категории пока только эксклюзив (Арт-декор, 19.12) — открыт сразу, стоит 1 билет
  return { total: rest.length, done, open: done === rest.length, left: rest.filter((x) => !isDone(x)) };
}

/** Золотой билет — получены все эксклюзивы клуба (во всех категориях, где они есть) */
export function goldenTicket(models: ModelLike[], downloaded: Set<string>) {
  const ex = models.filter((x) => x.exclusive && x.active && !isCollection(x.category));
  const got = ex.filter((x) => downloaded.has(x.id)).length;
  return { total: ex.length, got, earned: ex.length > 0 && got === ex.length };
}

/** Номер лицензии участника: SC-XXXXXX (без похожих букв) */
export function newLicenseNo(rand: () => number = Math.random): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[Math.floor(rand() * abc.length)];
  return `SC-${s}`;
}

export const normEmail = (e: string) => e.trim().toLowerCase();
export const okEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(e) && e.length <= 254;

/**
 * Уведомление о продлении подписки (юрист, 18.12): по закону о защите прав потребителей — не позже чем
 * за 3 дня до автосписания. Проверка идёт раз в день; пишем, когда до продления 4 дня или меньше
 * (так между письмом и списанием всегда ≥ 3 дней). Один раз на каждый оплаченный период.
 * Без договора (contractId) автопродления нет — отменено или не было — письмо не нужно.
 */
export const RENEW_NOTICE_DAYS = 3;
export function needsRenewalNotice(
  m: { tier: string | null; paidUntil: Date | null; contractId: string | null; renewNoticeFor?: Date | null },
  now = new Date(),
): boolean {
  if (!m.tier || !m.contractId || !m.paidUntil) return false;
  const left = m.paidUntil.getTime() - now.getTime();
  if (left <= 0 || left > (RENEW_NOTICE_DAYS + 1) * 864e5) return false;
  return m.renewNoticeFor?.getTime() !== m.paidUntil.getTime();
}
