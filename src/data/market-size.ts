/*
 * Общие габариты стенда Sloyka Market (заказчик, 20.12: «добавь расчёт общих габаритов»).
 * Числа — из файлов моделей (STL) и технических данных Сергея, в миллиметрах. Если что-то уточнится — правим здесь.
 *
 *  • Ножки — две боковины толщиной 5 мм; подиумы встают между ними: ширина = длина подиума + 2 × 5 мм.
 *    Высота и глубина ножек: Флоренция 149 × 140, Париж 169 × 210, Вавилон 219 × 210.
 *    Уровни (низ подиума): Флоренция 75 / 145, Париж 55 / 110 / 165, Вавилон 75 / 145 / 215.
 *  • Подиум на уровне: верх = уровень + высота подиума. Вынос (0,5–1 см) выступает вперёд за ножки.
 *  • Приставной подиум стоит на столе перед ножками — добавляет свою глубину.
 *  • Диадема: 15 мм, со вставкой-крючками 175 мм, со вставкой для пусетов 135 мм.
 *  • Корона: переходник 9 мм + стойки 250 мм + шапка-навес 103 мм над ножками;
 *    навес шире стойки: с табличкой 290 мм, с крючками 265 мм.
 */
import { marketBases, marketPodiums } from "./parts";
import type { CrownKind, DiademInsert } from "./stand-renders";

const LEG = 5;
const LEGS: Record<string, { h: number; d: number; levels: number[] }> = {
  florence: { h: 149, d: 140, levels: [75, 145] },
  paris: { h: 169, d: 210, levels: [55, 110, 165] },
  babylon: { h: 219, d: 210, levels: [75, 145, 215] },
};
const CROWN_H = 9 + 250 + 103;
const CROWN_W = { plate: 290, hooks: 265 };
const DIADEM_H = { chains: 175, pusety: 135 };

/** Д × Г × В подиума из первой строки характеристик («25 × 8 × 3 см»), в мм; вынос — из «Вынос 1 см» */
function podiumSize(id: string) {
  const p = marketPodiums.find((x) => x.id === id);
  const m = p?.specs[0]?.match(/([\d,]+)\s*×\s*([\d,]+)\s*×\s*([\d,]+)\s*см/);
  const num = (s: string) => Number(s.replace(",", ".")) * 10;
  const out = p?.specs.join(" ").match(/[Вв]ынос\s*([\d,]+)\s*см/);
  return m ? { w: num(m[1]), d: num(m[2]), h: num(m[3]), out: out ? num(out[1]) : 0 } : { w: 250, d: 70, h: 0, out: 0 };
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
  const levels = marketBases.find((b) => b.id === base)?.levels ?? legs.levels.length;
  let width = 0, out = 0, height = legs.h, front = 0;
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
    const level = legs.levels[levels - 1 - k] ?? legs.h;
    const h = id === "diadem" && inserts ? Math.max(DIADEM_H[inserts.l], DIADEM_H[inserts.r]) : s.h;
    height = Math.max(height, level + h);
    out = Math.max(out, s.out);
  });
  // без подиумов ширину задаёт стандартный подиум 25 см
  let w = (width || 252) + 2 * LEG;
  if (crown) {
    height = Math.max(height, legs.h + CROWN_H);
    w = Math.max(w, crown === "hooks" ? CROWN_W.hooks : CROWN_W.plate);
  }
  return { w, d: legs.d + out + front, h: height };
}

/** «26,2 × 28 × 58,1 см» */
export const fmtSize = (s: { w: number; d: number; h: number }) =>
  [s.w, s.d, s.h].map((v) => (Math.round(v / 5) / 2).toString().replace(".", ",")).join(" × ") + " см";
