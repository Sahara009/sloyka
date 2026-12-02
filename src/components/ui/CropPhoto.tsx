"use client";

import { imageSizes } from "@/data/images";
import { photoCrops } from "@/data/photo-crops";
import { frameLayout, type Frame } from "@/lib/frame";
import { useFrames } from "./FramesProvider";
import { Photo } from "./Photo";

/**
 * Фото в рамке с товаром по центру. Кадр: из админки («Фото») → из data/photo-crops.ts → обрезка по центру.
 * aspect — соотношение сторон рамки (1 — квадрат каталога и арки на главной, 0.8 — арка 4:5).
 * frame — показать конкретный кадр (предпросмотр в редакторе).
 */
export function CropPhoto({ src, alt, className, eager, aspect = 1, frame }: { src: string; alt: string; className?: string; eager?: boolean; aspect?: number; frame?: Frame }) {
  const frames = useFrames();
  const f = frame ?? frames[src] ?? photoCrops[src];
  const size = (imageSizes[src] ?? [600, 600]) as [number, number];
  const box = { aspectRatio: String(aspect) };
  if (!f) {
    return (
      <span className={`crop-photo ${className ?? ""}`} style={box}>
        <Photo src={src} alt={alt} eager={eager} className="crop-photo__img crop-photo__img--cover" />
      </span>
    );
  }
  const { style, zoomedOut } = frameLayout(size, f, aspect);
  return (
    <span className={`crop-photo ${className ?? ""}`} style={box}>
      {/* кадр больше фото — края заполняем размытым тем же фото */}
      {zoomedOut && <Photo src={src} alt="" eager={eager} className="crop-photo__bg" />}
      <Photo src={src} alt={alt} eager={eager} className="crop-photo__img" style={style} />
    </span>
  );
}
