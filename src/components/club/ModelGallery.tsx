"use client";

import { useState, type ReactNode } from "react";

/** Галерея модели клуба: большое фото + миниатюры, по клику миниатюра становится большой */
/** Фото с пометкой #set — комбинация с другими моделями (подпись по просьбе Сергея, 19.12) */
export const isSetPhoto = (src: string) => src.endsWith("#set");

export function ModelGallery({ images, title, setLabel, children }: { images: string[]; title: string; setLabel: string; children?: ReactNode }) {
  const [i, setI] = useState(0);
  const main = images[i] ?? images[0];
  return (
    <div className="club-model__gallery">
      <div className="club-model__main">
        {main ? <img src={main} alt={title} /> : <span className="club-card__ph">SLOYKA</span>}
        {main && isSetPhoto(main) && <span className="club-setnote">{setLabel}</span>}
        {children}
      </div>
      {images.length > 1 && (
        <div className="club-model__thumbs">
          {images.map((src, n) => (
            <button key={src} type="button" className={[n === i ? "is-on" : "", isSetPhoto(src) ? "is-set" : ""].join(" ").trim() || undefined} onClick={() => setI(n)} aria-label={`${title} — фото ${n + 1}${isSetPhoto(src) ? ` (${setLabel})` : ""}`}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
