"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/*
 * Редактор фото модели клуба (20.12, Сергей: «обрезать и выравнивать»).
 * Фото на сайте показываются квадратом, поэтому и обрезка — квадрат:
 * поворот (выровнять горизонт), масштаб и сдвиг пальцем/мышью. Результат — новое фото 1400×1400,
 * оно встаёт на место старого (пометка «комбинация» сохраняется).
 */

const OUT = 1400;
const VIEW = 340;

type Props = { modelId: string; src: string };

export function ClubPhotoEditor({ modelId, src }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn--sm btn--ghost" onClick={() => setOpen(true)} title="Обрезать и выровнять">
        ✎
      </button>
      {open && <EditorDialog modelId={modelId} src={src} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditorDialog({ modelId, src, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.onerror = () => setErr("Не удалось открыть фото");
    i.src = src.split("#")[0];
  }, [src]);

  /** Нарисовать фото в квадрат size×size с текущими настройками */
  function draw(ctx: CanvasRenderingContext2D, size: number) {
    if (!img) return;
    const rad = (angle * Math.PI) / 180;
    // чтобы при повороте в углах не было пустоты, увеличиваем фото
    const cover = Math.max(size / img.width, size / img.height) * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)));
    const k = size / VIEW;
    ctx.fillStyle = "#efe7dc";
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2 + off.x * k, size / 2 + off.y * k);
    ctx.rotate(rad);
    ctx.scale(cover * zoom, cover * zoom);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    draw(ctx, VIEW * 2);
    // сетка 3×3 — по ней удобно выравнивать
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    for (const t of [1 / 3, 2 / 3]) {
      ctx.beginPath();
      ctx.moveTo(VIEW * 2 * t, 0);
      ctx.lineTo(VIEW * 2 * t, VIEW * 2);
      ctx.moveTo(0, VIEW * 2 * t);
      ctx.lineTo(VIEW * 2, VIEW * 2 * t);
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, angle, zoom, off]);

  async function save() {
    if (!img) return;
    setBusy(true);
    setErr("");
    try {
      const c = document.createElement("canvas");
      c.width = c.height = OUT;
      draw(c.getContext("2d")!, OUT);
      let blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.88));
      if (!blob || blob.type !== "image/webp") blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
      if (!blob) throw new Error("Не получилось сохранить картинку");
      const fd = new FormData();
      fd.set("kind", "club-edit");
      fd.set("target", modelId);
      fd.set("src", src);
      fd.set("w", String(OUT));
      fd.set("h", String(OUT));
      fd.set("file", blob, "photo");
      const res = await fetch("/api/admin/photos", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Ошибка ${res.status}`);
      onClose();
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Не сохранилось");
      setBusy(false);
    }
  }

  return (
    <div className="admin-photo-editor" role="dialog" aria-modal="true" aria-label="Обрезать и выровнять фото">
      <div className="admin-photo-editor__box">
        <p className="muted small">Перетащите фото, чтобы выбрать кадр. На сайте фото показывается квадратом.</p>
        <canvas
          ref={canvas}
          width={VIEW * 2}
          height={VIEW * 2}
          style={{ width: VIEW, height: VIEW, touchAction: "none", cursor: "grab", borderRadius: 12, maxWidth: "100%" }}
          onPointerDown={(e) => {
            (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) setOff({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y });
          }}
          onPointerUp={() => (drag.current = null)}
        />
        <label className="admin-photo-editor__row">
          Поворот: {angle.toFixed(1)}°
          <input type="range" min={-15} max={15} step={0.1} value={angle} onChange={(e) => setAngle(Number(e.target.value))} />
        </label>
        <label className="admin-photo-editor__row">
          Масштаб: {Math.round(zoom * 100)}%
          <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
        {err && <p className="admin-note">{err}</p>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn--sm" disabled={!img || busy} onClick={save}>
            {busy ? "Сохраняю…" : "Сохранить"}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            disabled={busy}
            onClick={() => {
              setAngle(0);
              setZoom(1);
              setOff({ x: 0, y: 0 });
            }}
          >
            Сбросить
          </button>
          <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
