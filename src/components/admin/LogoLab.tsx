"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { area, buildBodies, fieldFromRGBA, PLATES, to3MF, toSTL, traceLogoEx, type Field, type Loop, type Mode, type Source, type ThinMode, type TraceResult } from "@/lib/constructor/logo";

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
  const [thinMode, setThinMode] = useState<ThinMode>("show");
  const [thin, setThin] = useState<TraceResult["thin"] | null>(null);
  const [thinArea, setThinArea] = useState(0);
  const [ms, setMs] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  // жесты: один палец — двигать, два — масштаб и поворот (25.12: на телефоне ползунком масштабировать неудобно)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ pos: { x: number; y: number }; width: number; rotate: number; c: { x: number; y: number }; d: number; a: number } | null>(null);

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
      const r = traceLogoEx(field, plate, { width, x: pos.x, y: pos.y, rotate }, { thin: thinMode });
      setLoops(r.loops);
      setThin(r.thin);
      setThinArea(r.thinArea);
      setMs(Math.round(performance.now() - t0));
    }, 40);
    return () => clearTimeout(t);
  }, [field, width, pos, rotate, plate, thinMode]);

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
    // тонкие детали (тоньше 0,4 мм) — красным поверх: в режиме «подсветить» и «утолщить» видно, где проблема
    if (thin && thinMode !== "remove") {
      const { n, origin, step, mask } = thin;
      const off = document.createElement("canvas");
      off.width = n;
      off.height = n;
      const og = off.getContext("2d")!, im = og.createImageData(n, n);
      for (let c = 0; c < mask.length; c++)
        if (mask[c]) {
          im.data[c * 4] = 226;
          im.data[c * 4 + 1] = 40;
          im.data[c * 4 + 2] = 40;
          im.data[c * 4 + 3] = thinMode === "show" ? 230 : 120;
        }
      og.putImageData(im, 0, 0);
      g.imageSmoothingEnabled = false;
      // строка j маски — это Y = origin + j*step (вверх), как и всё остальное в этой системе координат
      g.drawImage(off, origin, origin, n * step, n * step);
    }
    g.restore();
  }, [loops, colors, plate, thin, thinMode]);

  const toMm = (p: { x: number; y: number }) => {
    const r = canvas.current!.getBoundingClientRect(), k = (r.width * 0.46) / plate.radius;
    return { x: (p.x - r.left - r.width / 2) / k, y: -(p.y - r.top - r.height / 2) / k };
  };
  const touchState = () => {
    const ps = [...pointers.current.values()].map(toMm);
    if (!ps.length) return null;
    const c = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length };
    const d = ps.length > 1 ? Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y) : 0;
    const a = ps.length > 1 ? Math.atan2(ps[1].y - ps[0].y, ps[1].x - ps[0].x) : 0;
    return { c, d, a };
  };
  const startGesture = () => {
    const t = touchState();
    gesture.current = t ? { pos, width, rotate, ...t } : null;
  };
  const moveGesture = () => {
    const g0 = gesture.current, t = touchState();
    if (!g0 || !t) return;
    setPos({ x: +(g0.pos.x + t.c.x - g0.c.x).toFixed(1), y: +(g0.pos.y + t.c.y - g0.c.y).toFixed(1) });
    if (g0.d > 0 && t.d > 0) {
      setWidth(Math.min(110, Math.max(5, Math.round(g0.width * (t.d / g0.d) * 2) / 2)));
      const deg = g0.rotate - ((t.a - g0.a) * 180) / Math.PI;
      setRotate(Math.round(((((deg + 180) % 360) + 360) % 360) - 180));
    }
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
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            startGesture();
          }}
          onPointerMove={(e) => {
            if (!pointers.current.has(e.pointerId)) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            moveGesture();
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
            startGesture();
          }}
          onPointerCancel={(e) => {
            pointers.current.delete(e.pointerId);
            startGesture();
          }}
        />
        <p className="muted small">
          {img ? `Один палец — двигать, два — увеличить и повернуть. Пунктир — отступ 2 мм от края. Обводка: ${loops.length} контуров, ${ms} мс.` : "Загрузите логотип — он появится на табличке."}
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
          <legend>Тонкие линии (тоньше 0,4 мм)</legend>
          {(
            [
              ["show", "Подсветить красным"],
              ["remove", "Убрать — не напечатаются"],
              ["thicken", "Утолщить до 0,4 мм"],
            ] as const
          ).map(([v, t]) => (
            <label key={v} className="logo-lab__radio">
              <input type="radio" checked={thinMode === v} onChange={() => setThinMode(v)} /> {t}
            </label>
          ))}
          <p className={`small ${thinArea > 0.5 ? "logo-lab__warn" : "muted"}`}>
            {thinArea > 0.5
              ? `Тонких деталей ≈ ${Math.round(thinArea)} мм² — сопло 0,4 их не пропечатает. Увеличьте логотип, утолщите или уберите их.`
              : "Тонких деталей нет — всё пропечатается."}
          </p>
        </fieldset>

        <fieldset>
          <legend>Размещение</legend>
          <div className="logo-lab__size">
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setWidth((w) => Math.max(5, w - 1))} aria-label="Меньше">
              −
            </button>
            <label>
              Ширина, мм
              <input type="number" inputMode="decimal" min={5} max={110} step={0.5} value={width} onChange={(e) => e.target.value && setWidth(Math.min(110, Math.max(5, Number(e.target.value))))} />
            </label>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setWidth((w) => Math.min(110, w + 1))} aria-label="Больше">
              +
            </button>
          </div>
          <Range label="Ширина, мм" value={width} min={5} max={110} step={0.5} onChange={setWidth} />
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
