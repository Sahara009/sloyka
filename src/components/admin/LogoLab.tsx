"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { area, buildBodies, fieldFromRGBA, PLATES, to3MF, toSTL, traceLogo, type Field, type Loop, type Mode, type Source } from "@/lib/constructor/logo";

const PX = 1200; // ширина, до которой растягиваем картинку перед обводкой

/** Прототип конструктора логотипов: загрузка → размещение на табличке → STL / 3MF */
export function LogoLab() {
  const plate = PLATES[0];
  const [img, setImg] = useState<{ name: string; rgba: Uint8ClampedArray; w: number; h: number } | null>(null);
  const [source, setSource] = useState<Source>("dark");
  const [threshold, setThreshold] = useState(0.5);
  const [width, setWidth] = useState(80);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [rotate, setRotate] = useState(0);
  const [mode, setMode] = useState<"relief" | "inlay">("relief");
  const [height, setHeight] = useState(0.6);
  const [colors, setColors] = useState({ plate: "#E9DCC8", logo: "#3B2A20" });
  const [loops, setLoops] = useState<Loop[]>([]);
  const [ms, setMs] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const load = (file: File) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const w = PX, h = Math.max(1, Math.round((im.naturalHeight / im.naturalWidth) * PX)) || PX;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0, w, h);
      const data = g.getImageData(0, 0, w, h).data;
      // прозрачный фон → сразу «всё непрозрачное»
      let transparent = 0;
      for (let i = 3; i < data.length; i += 4 * 97) if (data[i] < 20) transparent++;
      setSource(transparent > data.length / (4 * 97) / 5 ? "alpha" : "dark");
      setImg({ name: file.name, rgba: data, w, h });
      URL.revokeObjectURL(url);
    };
    im.src = url;
  };

  const field: Field | null = useMemo(() => (img ? fieldFromRGBA(img.rgba, img.w, img.h, { source, threshold }) : null), [img, source, threshold]);

  // обводка с небольшой задержкой, чтобы ползунки не тормозили
  useEffect(() => {
    if (!field) return;
    const t = setTimeout(() => {
      const t0 = performance.now();
      setLoops(traceLogo(field, plate, { width, x: pos.x, y: pos.y, rotate }));
      setMs(Math.round(performance.now() - t0));
    }, 40);
    return () => clearTimeout(t);
  }, [field, width, pos, rotate, plate]);

  // предпросмотр сверху — ровно то, что будет напечатано
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const S = c.width, k = (S * 0.46) / plate.radius, g = c.getContext("2d")!;
    g.clearRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S / 2);
    g.scale(k, -k);
    g.beginPath();
    g.arc(0, 0, plate.radius, 0, Math.PI * 2);
    g.fillStyle = colors.plate;
    g.fill();
    g.lineWidth = 0.4;
    g.strokeStyle = "rgba(0,0,0,.25)";
    g.stroke();
    g.setLineDash([1.5, 1.5]);
    g.beginPath();
    g.arc(0, 0, plate.radius - 2, 0, Math.PI * 2);
    g.strokeStyle = "rgba(0,0,0,.18)";
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    for (const l of loops) {
      g.moveTo(l[0][0], l[0][1]);
      for (const [x, y] of l) g.lineTo(x, y);
      g.closePath();
    }
    g.fillStyle = colors.logo;
    g.fill("evenodd");
    g.restore();
  }, [loops, colors, plate]);

  const toMm = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect(), k = (r.width * 0.46) / plate.radius;
    return { x: (e.clientX - r.left - r.width / 2) / k, y: -(e.clientY - r.top - r.height / 2) / k };
  };

  const modeObj: Mode = mode === "relief" ? { kind: "relief", height } : { kind: "inlay", depth: height };
  const download = (kind: "3mf" | "stl") => {
    const bodies = buildBodies(plate, loops, modeObj, colors);
    const data = kind === "3mf" ? to3MF(bodies, { title: `Леон — табличка ${img?.name ?? ""}` }) : toSTL(bodies);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: kind === "3mf" ? "model/3mf" : "model/stl" }));
    a.download = `leon-logo-${mode}.${kind}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const logoArea = Math.abs(loops.reduce((s, l) => s + area(l), 0));

  return (
    <div className="logo-lab">
      <div className="logo-lab__stage">
        <canvas
          ref={canvas}
          width={900}
          height={900}
          className="logo-lab__canvas"
          onPointerDown={(e) => {
            const m = toMm(e);
            drag.current = { x: pos.x, y: pos.y, px: m.x, py: m.y };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const m = toMm(e), d = drag.current;
            setPos({ x: +(d.x + m.x - d.px).toFixed(1), y: +(d.y + m.y - d.py).toFixed(1) });
          }}
          onPointerUp={() => (drag.current = null)}
        />
        <p className="muted small">
          {img ? `Двигайте логотип пальцем или мышью. Пунктир — отступ 2 мм от края. Обводка: ${loops.length} контуров, ${ms} мс.` : "Загрузите логотип — он появится на табличке."}
        </p>
      </div>

      <div className="logo-lab__panel">
        <label className="logo-lab__file btn btn--sm">
          {img ? "Заменить логотип" : "Загрузить логотип"}
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        </label>
        {img && <p className="muted small">{img.name}</p>}

        <fieldset>
          <legend>Что считать логотипом</legend>
          {(
            [
              ["dark", "Тёмное на светлом фоне"],
              ["light", "Светлое на тёмном фоне"],
              ["alpha", "Всё, кроме прозрачного фона"],
            ] as const
          ).map(([v, t]) => (
            <label key={v} className="logo-lab__radio">
              <input type="radio" checked={source === v} onChange={() => setSource(v)} /> {t}
            </label>
          ))}
          {source !== "alpha" && <Range label="Порог" value={threshold} min={0.1} max={0.9} step={0.01} onChange={setThreshold} />}
        </fieldset>

        <fieldset>
          <legend>Размещение</legend>
          <Range label="Ширина, мм" value={width} min={10} max={110} step={0.5} onChange={setWidth} />
          <Range label="Поворот, °" value={rotate} min={-180} max={180} step={1} onChange={setRotate} />
          <div className="admin-inline">
            <span className="small">
              Сдвиг: {String(pos.x).replace(".", ",")} / {String(pos.y).replace(".", ",")} мм
            </span>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setPos({ x: 0, y: 0 })}>
              По центру
            </button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Печать</legend>
          <label className="logo-lab__radio">
            <input type="radio" checked={mode === "relief"} onChange={() => setMode("relief")} /> Выпуклый поверх таблички
          </label>
          <label className="logo-lab__radio">
            <input type="radio" checked={mode === "inlay"} onChange={() => setMode("inlay")} /> Вровень, другим цветом (AMS)
          </label>
          <Range label={mode === "relief" ? "Высота логотипа, мм" : "Глубина цвета, мм"} value={height} min={0.2} max={mode === "relief" ? 2 : 1.2} step={0.2} onChange={setHeight} />
          <div className="logo-lab__colors">
            <label>
              Табличка <input type="color" value={colors.plate} onChange={(e) => setColors({ ...colors, plate: e.target.value })} />
            </label>
            <label>
              Логотип <input type="color" value={colors.logo} onChange={(e) => setColors({ ...colors, logo: e.target.value })} />
            </label>
          </div>
        </fieldset>

        <div className="admin-inline">
          <button type="button" className="btn btn--sm" disabled={!loops.length} onClick={() => download("3mf")}>
            Скачать 3MF
          </button>
          <button type="button" className="btn btn--sm btn--ghost" disabled={!loops.length} onClick={() => download("stl")}>
            STL
          </button>
        </div>
        {loops.length > 0 && <p className="muted small">Площадь логотипа ≈ {Math.round(logoArea)} мм².</p>}
      </div>
    </div>
  );
}

function Range({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="logo-lab__range">
      <span>
        {label}: <b>{String(value).replace(".", ",")}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
