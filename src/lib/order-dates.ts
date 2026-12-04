/**
 * Сроки заказа (заказчик, 04.12): в уведомлениях и в админке — дата оформления со временем и дата готовности.
 * Готовность — до 10 рабочих дней (оферта, п. 4.2–4.3): считаем с рабочего дня, следующего за днём оплаты.
 * Время — московское.
 */
export const PRODUCTION_WORK_DAYS = 10;

/*
 * Нерабочие праздничные дни (ГГГГ-ММ-ДД). Выходные (сб, вс) считаются сами.
 * TODO: в начале года сверять с производственным календарём (переносы выходных).
 */
const HOLIDAYS = new Set([
  "2026-12-31",
  "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08",
  "2027-02-23", "2027-03-08", "2027-05-03", "2027-05-10", "2027-06-14", "2027-11-04",
]);

const TZ = "Europe/Moscow";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

function isWorkday(d: Date) {
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d);
  return wd !== "Sat" && wd !== "Sun" && !HOLIDAYS.has(ymd(d));
}

/** Дата готовности: N-й рабочий день после дня оплаты */
export function readyBy(paidAt: Date, workDays = PRODUCTION_WORK_DAYS): Date {
  const d = new Date(paidAt);
  let left = workDays;
  while (left > 0) {
    d.setTime(d.getTime() + 24 * 3600 * 1000);
    if (isWorkday(d)) left--;
  }
  return d;
}

/** «04.12.2026, 11:02» по Москве */
export const fmtDateTime = (d: Date) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

/** «18.12.2026» по Москве */
export const fmtDate = (d: Date) => new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
