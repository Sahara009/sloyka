"use client";

import { useMemo } from "react";
import { Tinted } from "@/components/ui/Tinted";
import { colorById } from "@/data/palette";
import { standScene, type StandSceneInput } from "@/data/stand-renders";

/** Метка на детали (шаг «Цвета»): нажал — выбрал, что красим (заказчик, 07.12) */
export type StandPin = {
  id: string;
  /** слой сборки (key из standScene), к которому привязана метка */
  layer: string;
  /** точка внутри слоя, доли ширины/высоты */
  at: [number, number];
  label: string;
  color: string;
  active: boolean;
};

/** Стойка Sloyka Market из отдельных рендеров деталей: каждая деталь на своём месте и в своём цвете */
export function StandView({
  className,
  label,
  pins,
  onPin,
  ...input
}: StandSceneInput & { className?: string; label?: string; pins?: StandPin[]; onPin?: (id: string) => void }) {
  const key = JSON.stringify(input);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { layers, box } = useMemo(() => standScene(input), [key]);
  return (
    <span className={`stand-view ${className ?? ""}`} style={{ aspectRatio: `${box.w} / ${box.h}`, ["--a" as string]: (box.w / box.h).toFixed(3) }} role={label && !pins ? "img" : undefined} aria-label={label}>
      {layers.map((l) => (
        <Tinted
          key={l.key}
          base={l.src}
          color={colorById(l.color).hex}
          className="stand-view__part"
          style={{ left: `${((l.x - box.x) / box.w) * 100}%`, top: `${((l.y - box.y) / box.h) * 100}%`, width: `${(l.w / box.w) * 100}%` }}
        />
      ))}
      {pins?.map((p) => {
        const l = layers.find((x) => x.key === p.layer);
        if (!l) return null;
        const left = ((l.x + l.w * p.at[0] - box.x) / box.w) * 100;
        const top = ((l.y + l.h * p.at[1] - box.y) / box.h) * 100;
        return (
          <button
            key={p.id}
            type="button"
            className={`stand-pin ${p.active ? "is-active" : ""}`}
            style={{ left: `${left}%`, top: `${top}%`, ["--c" as string]: colorById(p.color).hex }}
            aria-label={`Красить: ${p.label}`}
            aria-pressed={p.active}
            title={p.label}
            onClick={() => onPin?.(p.id)}
          >
          </button>
        );
      })}
    </span>
  );
}
