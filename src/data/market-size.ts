/*
 * Общие габариты стенда Sloyka Market (заказчик, 20.12; размеры уточнены Сергеем 25.12). Всё в миллиметрах.
 *
 *  • Ножки: глубина и высоты уровней (низ подиума):
 *      Флоренция — глубина 140, уровни 75 / 145
 *      Париж     — глубина 210, уровни 55 / 110 / 165
 *      Вавилон   — глубина 210, уровни 75 / 145 / 215
 *    Высота самих ножек — по верхнему уровню.
 *  • Ширина — по подиуму (25 см, 21-е серии — 21 см); с короной — ширина короны 28 см.
 *  • Подиум на уровне: верх = уровень + высота подиума. Вынос (0,5–1 см) выступает вперёд за ножки.
 *  • Приставной подиум стоит на столе перед ножками — добавляет свою глубину.
 *  • Диадема наверху: 15 мм, со вставкой-крючками 175 мм, со вставкой для пусетов 135 мм.
 *  • Корона: 285 мм вместе с переходником, ставится на ножки — высота = верх ножек + 285
 *    (верхний подиум под короной на высоту не влияет): Флоренция 43, Париж 45, Вавилон 50 см.
 */
import { marketPodiums } from "./parts";
import type { CrownKind, DiademInsert } from "./stand-renders";

const LEGS: Record<string, { d: number; levels: number[] }> = {
  florence: { d: 140, levels: [75, 145] },
  paris: { d: 210, levels: [55, 110, 165] },
  babylon: { d: 210, levels: [75, 145, 215] },
};
const CROWN = { w: 280, h: 285 };
const DIADEM_H = { chains: 175, pusety: 135 };
/** ширина подиума по умолчанию (без подиумов) */
const PODIUM_W = 250;

/** Д × Г × В подиума из первой строки характеристик («25 × 8 × 3 см»), в мм; вынос — из «Вынос 1 см» */
function podiumSize(id: string) {
  const p = marketPodiums.find((x) => x.id === id);
  const m = p?.specs[0]?.match(/([\d,]+)\s*×\s*([\d,]+)\s*×\s*([\d,]+)\s*см/);
  const num = (s: string) => Number(s.replace(",", ".")) * 10;
  const out = p?.specs.join(" ").match(/[Вв]ынос\s*([\d,]+)\s*см/);
  return m ? { w: num(m[1]), d: num(m[2]), h: num(m[3]), out: out ? num(out[1]) : 0 } : { w: PODIUM_W, d: 70, h: 0, out: 0 };
}

export type StandSizeInput = {
  base: string;
  /** ярусы сверху вниз + приставной последним (как в конструкторе); null — пусто */
  slots: (string | null)[];
  crown: CrownKind | null;
  inserts?: { l: DiademInsert; r: DiademInsert };
};

/** Габариты собранного стенда, мм: ширина × глубина × высота */
export function standSize({ base, slots, crown, inserts }: StandSizeInput) {
  const legs = LEGS[base];
  const levels = legs.levels.length;
  const legsTop = legs.levels[levels - 1];
  let width = 0, out = 0, front = 0, height = legsTop;
  slots.forEach((id, k) => {
    if (!id) return;
    const s = podiumSize(id);
    width = Math.max(width, s.w);
    if (k === levels) {
      // приставной: на столе перед ножками
      front = s.d;
      height = Math.max(height, s.h);
      return;
    }
    const level = legs.levels[levels - 1 - k];
    const h = id === "diadem" && inserts ? Math.max(DIADEM_H[inserts.l], DIADEM_H[inserts.r]) : s.h;
    height = Math.max(height, level + h);
    out = Math.max(out, s.out);
  });
  let w = width || PODIUM_W;
  if (crown) {
    // корона стоит на ножках: верхний подиум под ней на высоту не влияет
    height = Math.max(legsTop + CROWN.h, ...slots.slice(1).map((id, i) => (id && i + 1 < levels ? legs.levels[levels - 2 - i] + podiumSize(id).h : 0)));
    w = Math.max(w, CROWN.w);
  }
  return { w, d: legs.d + out + front, h: height };
}

/** «25 × 21 × 50 см» */
export const fmtSize = (s: { w: number; d: number; h: number }) =>
  [s.w, s.d, s.h].map((v) => (Math.round(v / 5) / 2).toString().replace(".", ",")).join(" × ") + " см";
