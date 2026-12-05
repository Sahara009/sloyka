import Link from "next/link";
import { photoCrops } from "@/data/photo-crops";
import { lineTitles, type Line } from "@/data/products";
import { CropPhoto } from "@/components/ui/CropPhoto";
import { isRealPhoto, photoSize } from "@/components/ui/Photo";
import { getProducts } from "@/lib/server/catalog";
import { autoFrame, type Frame } from "@/lib/frame";
import { getPhotoFrames } from "@/lib/server/frames";
import { hasDb } from "@/lib/server/db";
import { FrameEditor } from "./FrameEditor";

type Item = { src: string; names: string[]; group: string; aspect: number };

/**
 * Фото, которые показываются в рамке: обложки товаров (каталог + арки на главной) и фото в блоке «Знакомьтесь».
 * Обложки — с учётом фото из админки (загруженная обложка, скрытые старые).
 */
async function photoItems(): Promise<Item[]> {
  const products = await getProducts({ includeHidden: true });
  const map = new Map<string, Item>();
  map.set("/photos/dei-dolci-white.webp", { src: "/photos/dei-dolci-white.webp", names: ["Главная — блок «Знакомьтесь, Sloyka»"], group: "Главная", aspect: 0.8 });
  for (const p of products) {
    const pic = p.cover ?? p.image;
    if (!pic || !isRealPhoto(pic)) continue;
    const it = map.get(pic) ?? { src: pic, names: [], group: lineTitles[p.line as Line] ?? p.line, aspect: 1 };
    if (!it.names.includes(p.name)) it.names.push(p.name);
    map.set(pic, it);
  }
  return [...map.values()];
}

const LOW_RES = 700;

type Props = { searchParams: Promise<{ src?: string; msg?: string }> };

export default async function AdminPhotos({ searchParams }: Props) {
  const { src, msg } = await searchParams;
  const items = await photoItems();
  const saved = await getPhotoFrames();
  const current = items.find((i) => i.src === src);

  if (current) {
    const size = photoSize(current.src);
    const fileFrame: Frame = photoCrops[current.src] ?? autoFrame(size);
    return (
      <>
        <p>
          <Link href="/admin/photos">← Все фото</Link>
        </p>
        <h1>{current.names.join(", ")}</h1>
        <FrameEditor
          src={current.src}
          size={size}
          aspect={current.aspect}
          initial={saved[current.src] ?? fileFrame}
          fileFrame={fileFrame}
          custom={Boolean(saved[current.src])}
          canSave={hasDb}
          lowRes={size[0] < LOW_RES}
        />
      </>
    );
  }

  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <>
      <h1>Фото</h1>
      {msg && <p className={msg.startsWith("Ошибка") ? "error" : "admin-ok"}>{msg}</p>}
      <p className="admin-note">
        Кадр — какая часть фото видна в карточке каталога и в арке на главной. Нажмите на фото, подвиньте рамку и сохраните.
        Если товар не помещается целиком — лучше дорисовать фон на самой фотографии и прислать её заново.
      </p>
      {groups.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <ul className="admin-photos">
            {items
              .filter((i) => i.group === g)
              .map((i) => {
                const w = photoSize(i.src)[0];
                return (
                  <li key={i.src}>
                    <Link href={`/admin/photos?src=${encodeURIComponent(i.src)}`}>
                      <CropPhoto src={i.src} alt="" aspect={i.aspect} />
                      <span className="admin-photos__name">{i.names.join(", ")}</span>
                      <span className="admin-photos__tags">
                        {saved[i.src] && <span className="pill pill--paid">кадр изменён</span>}
                        {w > 0 && w < LOW_RES && <span className="pill pill--cancelled">мелкое фото</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}
