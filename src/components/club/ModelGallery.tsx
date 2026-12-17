"use client";

import { useState, type ReactNode } from "react";

/** Галерея модели клуба: большое фото + миниатюры, по клику миниатюра становится большой */
export function ModelGallery({ images, title, children }: { images: string[]; title: string; children?: ReactNode }) {
  const [i, setI] = useState(0);
  const main = images[i] ?? images[0];
  return (
    <div className="club-model__gallery">
      <div className="club-model__main">
        {main ? <img src={main} alt={title} /> : <span className="club-card__ph">SLOYKA</span>}
        {children}
      </div>
      {images.length > 1 && (
        <div className="club-model__thumbs">
          {images.map((src, n) => (
            <button key={src} type="button" className={n === i ? "is-on" : undefined} onClick={() => setI(n)} aria-label={`${title} — фото ${n + 1}`}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
