"use client";

import type { CSSProperties } from "react";
import { colorById } from "@/data/palette";
import { homeExtras, legs, type HomeExtraId, type LegId, type PodiumId } from "@/data/parts";
import { STAGE_UNITS, extraVisuals, legVisuals, podiumVisuals, type PartVisual } from "@/data/visuals";
import { imageSizes } from "@/data/images";
import { Tinted } from "@/components/ui/Tinted";

/** Деталь на сцене: размер в процентах от ширины сцены, остальное — перекраска */
export function Piece({ v, color, className, style }: { v: PartVisual; color: string; className?: string; style?: CSSProperties }) {
  const hex = colorById(color).hex;
  return <Tinted base={v.base} color={hex} photo={v.photos?.[color]} className={className} style={{ width: `${(v.width / STAGE_UNITS) * 100}%`, ...style }} />;
}

/** Высота детали в единицах сцены (по пропорциям фото) */
export function unitsHeight(v: PartVisual) {
  const [w, h] = imageSizes[v.base] ?? [1, 1];
  return (h / w) * v.width;
}

/**
 * Раскладка столбика сверху вниз: детали стоят вплотную, как закрученные — стык не виден
 * (tuck верхней + head нижней). Отрицательный margin в % считается от ширины сцены —
 * поэтому всё в одних «единицах сцены».
 */
export function stackLayout<T extends { v: PartVisual }>(items: T[]) {
  return items.map((it, i) => {
    const prev = items[i - 1];
    // низ верхней детали ниже точки крепления + штырь этой детали над её верхней гранью
    const overlap = prev ? (prev.v.tuck * unitsHeight(prev.v) + (it.v.head ?? 0) * unitsHeight(it.v)) / STAGE_UNITS * 100 : 0;
    return { ...it, style: { marginTop: overlap ? `-${overlap}%` : undefined, zIndex: items.length - i } as CSSProperties };
  });
}

/**
 * Столик из деталей в выбранных цветах — превью в конструкторе и миниатюра в корзине (заказчик, 07.12).
 * Детали стоят столбиком вплотную (stackLayout), шарики BonBon — под подиумом, вкладыш — поверх.
 */
export type HomeView = { podium: PodiumId; leg: LegId; top?: LegId | null; extra?: HomeExtraId | null; colors: Record<string, string> };
export function HomeStack({ podium, leg, top, extra, colors, className }: HomeView & { className?: string }) {
  const L = legs.find((x) => x.id === leg);
  const T = top ? legs.find((x) => x.id === top) : null;
  const E = extra ? homeExtras.find((x) => x.id === extra) : null;
  if (!L || !podiumVisuals[podium]) return null;
  const c = (k: string) => colors[k] ?? "white";
  return (
    <div className={`cfg__stack ${className ?? ""}`}>
      {stackLayout([
        { v: podiumVisuals[podium], color: c("podium"), key: "p" },
        ...(T ? [{ v: legVisuals[T.id], color: c("top"), key: "t" }] : []),
        { v: legVisuals[L.id], color: c("leg"), key: "l" },
      ]).map(({ v, color, key, style }) => (
        <span key={key} className="cfg__slot" style={{ ...style, width: `${(v.width / STAGE_UNITS) * 100}%` }}>
          {/* шарики BonBon — под подиумом (в DOM раньше), вкладыш Fleur — поверх; это слои того же кадра, красятся отдельно */}
          {key === "p" &&
            Object.entries(v.overlays ?? {})
              .filter(([id]) => id.startsWith("balls"))
              .map(([id, src]) => <Piece key={id} v={{ base: src, width: STAGE_UNITS, tuck: 0 }} color={id === "balls1" ? c("balls1") : c("balls2")} className="cfg__overlay" />)}
          <Piece v={{ ...v, width: STAGE_UNITS }} color={color} className="cfg__piece" />
          {key === "p" && E && v.overlays?.[E.id] && <Piece v={{ base: v.overlays[E.id], width: STAGE_UNITS, tuck: 0 }} color={c("insert")} className="cfg__overlay" />}
        </span>
      ))}
      {E?.id === "attico" && (
        <Piece
          v={extraVisuals.attico}
          color={c("podium")}
          className="cfg__piece cfg__piece--attico"
          style={{ marginTop: `-${(unitsHeight(legVisuals[L.id]) * 0.62) / STAGE_UNITS * 100}%`, zIndex: 5 }}
        />
      )}
    </div>
  );
}

