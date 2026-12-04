import type { CSSProperties } from "react";
import { imageSizes } from "@/data/images";

/** Настоящее фото (с фоном), а не рендер детали без фона: из /public/photos или загруженное в админке */
export const isRealPhoto = (src?: string) => !!src && (src.startsWith("/photos/") || src.startsWith("/uploads/"));

/** Размер: из data/images.ts, у загруженных в админке — из имени файла (…-1600x1200.webp) */
export function photoSize(src: string): [number, number] {
  const known = imageSizes[src];
  if (known) return known;
  const m = src.match(/-(\d+)x(\d+)\.\w+$/);
  return m ? [Number(m[1]), Number(m[2])] : [600, 600];
}

type Props = {
  src: string;
  alt: string;
  className?: string;
  /** Для первого экрана — грузить сразу */
  eager?: boolean;
  style?: CSSProperties;
};

/**
 * Фото товара (WebP без фона из /public/products) или интерьерное фото из /public/photos.
 * Ширина и высота берутся из data/images.ts, чтобы вёрстка не прыгала при загрузке.
 */
export function Photo({ src, alt, className, eager, style }: Props) {
  const [w, h] = photoSize(src);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={w}
      height={h}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={className}
      draggable={false}
      style={style}
    />
  );
}
