"use client";

import { colorById } from "@/data/palette";
import { imageSizes } from "@/data/images";
import { Photo } from "@/components/ui/Photo";
import { Tinted } from "@/components/ui/Tinted";
import { ProductArt } from "@/components/art/ProductArt";
import { StandView } from "@/components/constructor/StandView";
import { HomeStack } from "@/components/constructor/HomeStack";
import type { CartItem } from "./CartProvider";

/** Миниатюра позиции корзины: сборка в выбранных цветах, иначе фото товара, иначе рисунок */
export function ItemArt({ item }: { item: CartItem }) {
  const v = item.view;
  try {
    if (v?.kind === "market") {
      const { kind: _k, ...input } = v;
      return <StandView {...input} className="item-art__stand" label={item.name} />;
    }
    if (v?.kind === "home") {
      const { kind: _k, ...home } = v;
      return (
        <span className="item-art__home" role="img" aria-label={item.name}>
          <HomeStack {...home} className="item-art__stack" />
        </span>
      );
    }
    if (v?.kind === "layers" && v.layers.length) {
      const [w, h] = imageSizes[v.layers[0].src] ?? [1, 1];
      return (
        <span className="layered item-art__layers" role="img" aria-label={item.name} style={{ aspectRatio: `${w} / ${h}` }}>
          {v.layers.map((l, i) => (
            <Tinted key={l.src} base={l.src} color={colorById(l.color).hex} className={i ? "layered__top" : ""} />
          ))}
        </span>
      );
    }
  } catch {
    /* старая корзина или устаревшая сборка — покажем фото */
  }
  return item.image ? <Photo src={item.image} alt={item.name} /> : item.art ? <ProductArt art={item.art} /> : null;
}
