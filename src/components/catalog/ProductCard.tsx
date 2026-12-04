import Link from "next/link";
import { effectivePrice, hasPriceFrom, promoActive, type Product } from "@/data/products";
import { ProductVisual } from "@/components/art/ProductArt";
import { Shape, type ShapeName } from "@/components/ui/Shape";
import { formatPrice } from "@/lib/format";
import { CropPhoto } from "@/components/ui/CropPhoto";
import { isRealPhoto } from "@/components/ui/Photo";

const shapes: ShapeName[] = ["quatrefoil", "arch-scallop", "clover", "scallop"];
const tones = [
  { bg: "var(--blue-100)", outline: "var(--blue-400)" },
  { bg: "var(--cream)", outline: "var(--caramel)" },
  { bg: "var(--sage-100)", outline: "var(--sage-400)" },
  { bg: "var(--blush-100)", outline: "var(--bordeaux-300)" },
];

/** Карточка товара: на главной — в фигурной маске, в каталоге (simple) — спокойная плитка.
 * Фигурная маска — формы и цвета чередуются, как в референсе ilovepink */
export function ProductCard({ product, index = 0, simple }: { product: Product; index?: number; simple?: boolean }) {
  const tone = tones[index % tones.length];
  const from = hasPriceFrom(product);
  // фото с фоном — в спокойную арку, чтобы узорная маска его не съедала; кадр тот же, что в каталоге (правится в админке «Фото»)
  const pic = product.cover ?? product.image;
  const isPhoto = isRealPhoto(pic);
  return (
    <Link href={`/catalog/${product.slug}`} className={`pcard ${simple ? "pcard--simple" : ""}`}>
      {simple ? (
        <span className={`pcard__box ${isPhoto ? "pcard__box--photo" : ""}`}>
          {isPhoto && pic ? (
            <CropPhoto src={pic} alt={product.name} className="pcard__photo" />
          ) : (
            <ProductVisual product={product} image={pic} className="pcard__art" />
          )}
        </span>
      ) : (
      <Shape shape={isPhoto ? "arch" : shapes[index % shapes.length]} outline={tone.outline} bg={tone.bg} stroke={4}>
        {isPhoto && pic ? (
          <CropPhoto src={pic} alt={product.name} className="pcard__photo" />
        ) : (
          <ProductVisual product={product} image={pic} className="pcard__art" />
        )}
      </Shape>
      )}
      {promoActive(product) ? (
        <span className="pcard__tag pcard__tag--promo">{product.promo!.label}</span>
      ) : (
        (product.badge || product.hit || product.isNew) && <span className="pcard__tag">{product.badge ?? (product.isNew ? "new" : "хит")}</span>
      )}
      {product.multi && <span className="pcard__multi">{product.multi}</span>}
      <span className="pcard__name">{product.name}</span>
      <span className="pcard__meta">{product.short}</span>
      <span className="pcard__price">
        {from && "от "}
        {formatPrice(effectivePrice(product))}
        {promoActive(product) && <s className="pcard__old"> {formatPrice(product.oldPrice!)}</s>}
      </span>
    </Link>
  );
}
