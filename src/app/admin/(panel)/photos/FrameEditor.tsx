"use client";

import { useRef, useState, type PointerEvent } from "react";
import { CropPhoto } from "@/components/ui/CropPhoto";
import { Shape } from "@/components/ui/Shape";
import { frameLayout, normalizeFrame, type Frame } from "@/lib/frame";
import { resetPhotoFrame, savePhotoFrame } from "../../photo-actions";

type Props = {
  src: string;
  size: [number, number];
  /** Соотношение сторон рамки на сайте: 1 — квадрат (каталог, арки карточек), 0.8 — арка 4:5 */
  aspect: number;
  initial: Frame;
  /** Кадр из файла сайта — «как было» */
  fileFrame: Frame;
  custom: boolean;
  canSave: boolean;
  lowRes: boolean;
};

const round = (f: Frame): Frame => f.map((v) => Math.round(v * 1000) / 1000) as Frame;

/**
 * Редактор кадра: рамку на фото двигают мышкой или пальцем, размер — ползунком.
 * Справа — как будет выглядеть в каталоге и в арке на главной.
 */
export function FrameEditor({ src, size, aspect, initial, fileFrame, custom, canSave, lowRes }: Props) {
  const [w, h] = size;
  const r = h / w;
  const norm = (f: Frame) => (aspect === 1 ? normalizeFrame(size, f) : f);
  const [f, setF] = useState<Frame>(norm(initial));
  const imgRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; f: Frame } | null>(null);

  const [l, t, s] = f;
  // окно рамки (в долях ширины фото) — для арки 4:5 оно уже квадрата
  const rh = aspect <= 1 ? s : s / aspect;
  const rw = rh * aspect;
  const cx = l + s / 2;
  const cy = t + s / 2;
  const sMin = 0.2 * Math.min(1, r);
  const sMax = Math.max(1, r) * 1.35;
  const zoomedOut = frameLayout(size, f, aspect).zoomedOut;

  const setCenter = (x: number, y: number, side = s) => {
    const nx = Math.min(Math.max(x, 0), 1);
    const ny = Math.min(Math.max(y, 0), r);
    setF(norm([nx - side / 2, ny - side / 2, side]));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, f };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const box = imgRef.current;
    if (!d || !box) return;
    const k = box.clientWidth;
    const [dl, dt, ds] = d.f;
    setCenter(dl + ds / 2 + (e.clientX - d.x) / k, dt + ds / 2 + (e.clientY - d.y) / k, ds);
  };
  const onUp = () => {
    drag.current = null;
  };

  const zoom = (side: number) => setCenter(cx, cy, Math.min(Math.max(side, sMin), sMax));

  return (
    <div className="frame-ed">
      <div className="frame-ed__left">
        <p className="muted small">Перетащите рамку. Ползунок — крупнее или мельче. Пунктир — граница арки на главной.</p>
        <div className="frame-ed__stage" style={{ maxWidth: `calc(62vh * ${(w / h) * 1.24})` }}>
          <div className="frame-ed__img" ref={imgRef}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" draggable={false} />
            <div
              className="frame-ed__frame"
              style={{
                left: `${(cx - rw / 2) * 100}%`,
                top: `${((cy - rh / 2) / r) * 100}%`,
                width: `${rw * 100}%`,
                height: `${(rh / r) * 100}%`,
              }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <span className="frame-ed__arch" style={{ borderRadius: `50% 50% 0 0 / ${(rw / rh) * 50}% ${(rw / rh) * 50}% 0 0` }} />
            </div>
          </div>
        </div>
        <div className="frame-ed__zoom">
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => zoom(s * 1.06)} aria-label="Мельче">
            −
          </button>
          <input
            type="range"
            min={sMin}
            max={sMax}
            step={0.002}
            value={sMax + sMin - s}
            onChange={(e) => zoom(sMax + sMin - Number(e.target.value))}
            aria-label="Масштаб"
          />
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => zoom(s / 1.06)} aria-label="Крупнее">
            +
          </button>
        </div>
        <div className="admin-inline">
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setF(norm([(1 - Math.min(1, r)) / 2, (r - Math.min(1, r)) / 2, Math.min(1, r)]))}>
            Заполнить рамку
          </button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setF([(1 - Math.max(1, r)) / 2, (r - Math.max(1, r)) / 2, Math.max(1, r)])}>
            Фото целиком
          </button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setF(norm(initial))}>
            Отменить изменения
          </button>
        </div>
      </div>

      <div className="frame-ed__right">
        <h2>Как будет на сайте</h2>
        <div className="frame-ed__previews">
          {aspect === 1 && (
            <figure>
              <span className="frame-ed__sq">
                <CropPhoto src={src} alt="" frame={f} />
              </span>
              <figcaption>Каталог</figcaption>
            </figure>
          )}
          <figure>
            <Shape shape="arch" outline="var(--blue-400)" bg="var(--blue-100)" stroke={4} ratio={aspect === 1 ? "1 / 1" : "4 / 5"}>
              <CropPhoto src={src} alt="" frame={f} aspect={aspect} />
            </Shape>
            <figcaption>Главная (арка)</figcaption>
          </figure>
        </div>
        {zoomedOut && (
          <p className="admin-note">
            Рамка больше фото — по краям будет размытый фон. Если заметно, лучше дорисовать фон на самой фотографии и прислать её.
          </p>
        )}
        {lowRes && <p className="admin-note">Фото маленькое ({w}×{h}) — на сайте может выглядеть мутно. Лучше заменить на фото крупнее.</p>}
        {canSave ? (
          <div className="admin-inline">
            <form action={savePhotoFrame}>
              <input type="hidden" name="src" value={src} />
              {round(f).map((v, i) => (
                <input key={i} type="hidden" name={["l", "t", "s"][i]} value={v} />
              ))}
              <button className="btn btn--sm">Сохранить</button>
            </form>
            {custom && (
              <form action={resetPhotoFrame}>
                <input type="hidden" name="src" value={src} />
                <button className="btn btn--sm btn--ghost" title={`Кадр из файла: ${round(fileFrame).join(", ")}`}>
                  Вернуть как было
                </button>
              </form>
            )}
          </div>
        ) : (
          <p className="admin-note">База не подключена — сохранить кадр нельзя.</p>
        )}
      </div>
    </div>
  );
}
