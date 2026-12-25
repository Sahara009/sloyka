"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ProductVisual } from "@/components/art/ProductArt";
import { useCart } from "@/components/cart/CartProvider";
import { Photo, isRealPhoto } from "@/components/ui/Photo";
import { Shape } from "@/components/ui/Shape";
import { Swatches } from "@/components/ui/Swatches";
import { allColors, colorById } from "@/data/palette";
import { categoriesOf, categoryTitle } from "@/data/categories";
import { effectivePrice, familyOf, hasPriceFrom, lineTitles, logoCost, productBySlug, promoActive, zonesOf, type ColorZone, type Product } from "@/data/products";
import { Tinted } from "@/components/ui/Tinted";
import { StandView } from "@/components/constructor/StandView";
import { HomeStack } from "@/components/constructor/HomeStack";
import { homeExtras, marketBases } from "@/data/parts";
import { slotsFromPicked } from "@/data/market-rules";
import { diademInserts, diademScene, podiumSoloScene, type DiademInsert } from "@/data/stand-renders";
import { formatPrice, site } from "@/lib/format";
import { dropEditParam, editKeyFromUrl, packState, urlState } from "@/lib/cart-share";
import { SetSlots } from "./SetSlots";

/**
 * Страница товара: фото + выбор размера / глазури / цвета + кнопка «В корзину».
 * Цена пересчитывается от выбранного размера и логотипа.
 */
export function ProductView({ product, children }: { product: Product; children?: ReactNode }) {
  const { add, items: cartItems, ready: cartReady } = useCart();
  const allowed = product.allowedColors;
  const pickStart = (c: string) => (allowed && !allowed.includes(c) ? allowed[0] : c);
  const initialColor = pickStart(product.art?.type === "table" ? product.art.podiumColor : "white");
  const initialLeg = pickStart(product.art?.type === "table" ? product.art.legColor : "white");
  const family = familyOf(product.slug);
  const addonsAll = family?.addons && !family.noAddonsFor?.includes(product.slug) ? family.addons.map((s) => productBySlug(s)).filter(Boolean) as Product[] : [];
  // Nuts и Honey у Fleur выбираются прямо на картинке (блок «Вкладыш»), допом остаётся только Flower
  const addons = addonsAll.filter((a) => !(product.art?.type === "table" && product.art.podium === "fleur" && (a.slug === "extra-nuts" || a.slug === "extra-honey")));
  const onPromo = promoActive(product);
  const [addedAddon, setAddedAddon] = useState<string | null>(null);

  const [optionId, setOptionId] = useState(product.options?.[0]?.id);
  const [insertPick, setInsertPick] = useState<"" | "nuts" | "honey">("");
  // ?size=24 — пришли с соседнего варианта семейства (Milano: подиум ↔ столик) с тем же размером
  useEffect(() => {
    const size = new URLSearchParams(window.location.search).get("size");
    if (size && product.options?.some((o) => o.id === size)) setOptionId(size);
  }, [product.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const [variantId, setVariantId] = useState(product.variants?.[0]?.id);
  const baseZones = zonesOf(product);
  // цвет по зонам: первая зона — столешница/подиум, вторая — ножка, остальные стартуют белыми
  const [zoneColors, setZoneColors] = useState<Record<string, string>>(() =>
    // ножки (leg, leg2…) — в цвет ножки из готовой сборки, остальное — в цвет подиума
    Object.fromEntries(baseZones.map((z, i) => [z.id, z.start ? pickStart(z.start) : z.id.startsWith("leg") || (i === 1 && !baseZones.some((x) => x.id.startsWith("leg"))) ? initialLeg : initialColor])),
  );
  // акция-набор (Па-Париж, Бон-Париж, Марсельеза): 2–3 цвета набора и раскладка их по деталям (заказчик, 09.12)
  const bundle = product.bundle;
  const [bundlePalette, setBundlePalette] = useState<string[]>(["marzipan", "flamingo"]);
  const [bundleMap, setBundleMap] = useState<Record<string, number>>({ legs: 1, p1: 0, p2: 0, p3: 0, logo: 1, "t-podium": 0, "t-leg": 1, "t-balls1": 0, "t-balls2": 1 });
  const bundleIdx = (id: string) => Math.min(bundleMap[id] ?? 0, bundlePalette.length - 1);
  const colorOf = (id: string) => (bundle ? bundlePalette[bundleIdx(id)] : zoneColors[id] ?? pickStart("white"));
  const [withLogo, setWithLogo] = useState(false);
  // наборы-ассорти Minies: форма каждого подиума
  const [forms, setForms] = useState<Record<string, string>>({});
  // ножки Париж: логотип в подарок, можно отказаться (останется вырез под наклейку)
  const [giftLogo, setGiftLogo] = useState(true);
  // готовая стойка с диадемой: вставки слева и справа — для пусетов или для цепочек (заказчик, 04.11)
  const [inserts, setInserts] = useState<{ l: DiademInsert; r: DiademInsert }>({ l: "pusety", r: "chains" });
  const preset = product.marketPreset;
  // подиум Диадема отдельным товаром: те же вставки и раздельные цвета, что в готовых стойках
  const diademSolo = product.slug === "podium-diadem";
  const hasDiadem = !!preset?.podiums.includes("diadem") || diademSolo;
  // остальные одиночные подиумы Market — деталь из рендеров стоек в выбранном цвете (заказчик, 29.11)
  const soloPodium = !diademSolo && product.line === "market" && !!podiumSoloScene(product.slug, "white");
  // ножки Market отдельно (25.12: у Флоренции была старая картинка без перекраски) — рисуем из рендеров стоек, как в конструкторе
  const soloBase = product.line === "market" && product.kind === "base" ? (product.slug.replace(/^base-/, "") as "florence" | "paris" | "babylon") : null;
  const insertName = (id: DiademInsert) => diademInserts.find((x) => x.id === id)!.name;
  // набор «собери сам» (шкатулки Cachette): по позиции на шкатулку; по умолчанию — все модели по кругу в Pastel
  const asm = product.assortment;
  const [picks, setPicks] = useState<string[]>(() => {
    if (!asm) return [];
    const start = asm.items.filter((x) => x.id.endsWith(".pastel"));
    const pool = start.length ? start : asm.items;
    return Array.from({ length: asm.count }, (_, i) => pool[i % pool.length].id);
  });
  const asmItem = (id: string) => asm?.items.find((x) => x.id === id);
  const formOf = (id: string) => forms[id] ?? product.formPick?.[0] ?? "";
  const [qty, setQty] = useState(1);
  // много зон (стойки с короной) — раскрываем палитру по одной зоне; undefined = первая зона
  const [openZone, setOpenZone] = useState<string | null | undefined>(undefined);
  const [added, setAdded] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  // выбрали цвет — сразу показываем рендер в цветах, даже если открыто фото (заказчик, 28.11: Muffin L/XL)
  const pickColor = (zone: string, c: string) => {
    setZoneColors((prev) => ({ ...prev, [zone]: c }));
    setShot(null);
  };
  // «Изменить» из корзины: ?s=… — настройки позиции, ?edit=… — какую позицию заменить (заказчик, 11.12)
  const [editKey, setEditKey] = useState<string | null>(null);
  useEffect(() => {
    const st = urlState();
    if (!st) return;
    const isColor = (v: unknown): v is string => typeof v === "string" && allColors.some((c) => c.id === v);
    if (typeof st.o === "string" && product.options?.some((o) => o.id === st.o)) setOptionId(st.o);
    if (typeof st.v === "string" && product.variants?.some((v) => v.id === st.v)) setVariantId(st.v);
    if (st.z && typeof st.z === "object") {
      const z = st.z as Record<string, unknown>;
      // зоны бывают и у размеров (наборы Minies: p1…p12), поэтому берём любые разумные ключи
      const picked = Object.entries(z).filter(([k, v]) => /^[\w-]{1,30}$/.test(k) && isColor(v)).slice(0, 40) as [string, string][];
      setZoneColors((prev) => ({ ...prev, ...Object.fromEntries(picked) }));
    }
    if (Array.isArray(st.bp) && st.bp.length >= 2 && st.bp.length <= 3 && st.bp.every(isColor)) setBundlePalette(st.bp as string[]);
    if (st.bm && typeof st.bm === "object") {
      const bm = st.bm as Record<string, unknown>;
      setBundleMap((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(prev).filter((k) => typeof bm[k] === "number" && (bm[k] as number) >= 0 && (bm[k] as number) <= 2).map((k) => [k, bm[k] as number])) }));
    }
    if (st.f && typeof st.f === "object" && product.formPick) {
      const f = st.f as Record<string, unknown>;
      setForms(Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === "string" && product.formPick!.includes(v)) as [string, string][]));
    }
    if (typeof st.g === "boolean") setGiftLogo(st.g);
    if (st.x === "nuts" || st.x === "honey") setInsertPick(st.x);
    if (typeof st.wl === "boolean") setWithLogo(st.wl);
    const ins = st.in as { l?: unknown; r?: unknown } | undefined;
    const okIns = (v: unknown): v is DiademInsert => diademInserts.some((x) => x.id === v);
    if (ins && okIns(ins.l) && okIns(ins.r)) setInserts({ l: ins.l, r: ins.r });
    if (asm && Array.isArray(st.pk) && st.pk.length === asm.count && st.pk.every((id) => asm.items.some((x) => x.id === id))) setPicks(st.pk as string[]);
    setEditKey(editKeyFromUrl());
  }, [product.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  // количество — как сейчас в корзине у этой позиции
  useEffect(() => {
    if (!editKey || !cartReady) return;
    const it = cartItems.find((i) => i.key === editKey);
    if (it) setQty(it.qty);
    else setEditKey(null); // позицию уже удалили — просто добавим новую
  }, [editKey, cartReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // телефон: когда главная картинка ушла за экран, показываем её маленькую копию внизу
  const mediaRef = useRef<HTMLDivElement>(null);
  const [mediaOut, setMediaOut] = useState(false);
  useEffect(() => {
    const el = mediaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setMediaOut(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const option = product.options?.find((o) => o.id === optionId);
  const variant = product.variants?.find((v) => v.id === variantId);
  const optionTitle = product.options?.some((o) => o.id === "podium") ? "Вариант сборки" : product.slug === "bonbon-balls" || product.slug === "keychain-macaron" ? "Количество" : product.slug === "halloween-toppers" ? "Состав" : "Размер";
  const logoOffer = logoCost(product, option);
  const logo = withLogo && logoOffer !== null ? logoOffer : 0;
  // Fleur без вкладыша в комплекте (подиум, Stand, Bon, Pumpkin): вкладыш выбираем прямо здесь —
  // он рисуется на картинке и идёт одной позицией со столиком (заказчик, 12.12). Flower — пока допом: нет слоя под фото
  const fleurInsert = product.art?.type === "table" && product.art.podium === "fleur" && !product.art.extra;
  const insertOpt = fleurInsert ? homeExtras.find((x) => x.id === insertPick) : undefined;
  // у варианта могут быть свои зоны (наборы Minies: 3, 6 или 12 подиумов — у каждого свой цвет)
  const optZones = (option?.zones ?? baseZones)
    .filter((z) => !(product.logoGift && !giftLogo && z.id === "logo"))
    .filter((z) => !(fleurInsert && z.id === "insert" && !insertOpt))
    .map((z) => (fleurInsert && z.id === "insert" && insertOpt ? { ...z, label: `Вкладыш ${insertOpt.name.replace("Вкладыш ", "")}` } : z));
  // цвета логотипа не выбираем — согласуем в личке по макету (заказчик, 11.11)
  const allZones: ColorZone[] = optZones;
  // зоны со sameAs (впадина под логотип у Leon) — без своего выбора цвета, красятся как ножки
  // готовая расцветка с фото (колесо, шкатулки) — свои цвета не выбираются; «Свои цвета» — раскраска по деталям
  const zones = variant?.image ? [] : allZones.filter((z) => !z.sameAs);
  // логотип уже в комплекте (Leon, Podium I, Penny с логотипом, Па-Париж) — тоже подсказываем, куда прислать файл
  const logoIncluded = /логотип/i.test(`${product.name} ${product.short} ${(product.specs ?? []).join(" ")}`) && !product.logoAddon;
  // много зон — компактный выбор списком, чтобы страница не растягивалась на несколько экранов
  const compactZones = zones.length > 6 || !!product.formPick;
  const color = zones[0] ? colorOf(zones[0].id) : initialColor;
  const baseColors = soloBase
    ? { legs: color, slots: [] as string[], logo: soloBase === "paris" && giftLogo ? (allZones.some((z) => z.id === "logo") ? colorOf("logo") : color) : null }
    : null;
  const color2 = zones[1] ? colorOf(zones[1].id) : initialLeg;
  // ограничение палитры по числу цветов (Па-Париж: до 3, логотип не считается)
  const usedColors = new Set(zones.filter((z) => !z.id.startsWith("logo")).map((z) => colorOf(z.id))).size;
  const tooManyColors = !!product.maxColors && usedColors > product.maxColors;
  const insertColor = zones.some((z) => z.id === "insert") ? colorOf("insert") : null;
  const base = effectivePrice(product);
  const unit = base === null ? null : (option?.price ?? base) + logo + (insertOpt?.price ?? 0);

  const mainImage = shot ?? variant?.image ?? option?.image ?? product.image;
  // RENDER — первая миниатюра «рендер в выбранных цветах», когда своей картинки у товара нет
  const RENDER = "__render";
  // слои деталей (если есть у всех зон): складываем и красим каждый отдельно
  const layerSrc = (z: (typeof zones)[number]) => option?.layers?.[z.id] ?? z.layer;
  // зоны без своего слоя (логотип, «вкладыш, если добавите») не мешают — их просто не рисуем
  const canSkip = (z: ColorZone) => z.id.startsWith("logo") || z.id === "insert";
  const layerZones = allZones.filter((z) => layerSrc(z)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  // слой вкладыша — тот же кадр, что у столешницы (подогнан под каждую сборку Fleur)
  const insertSrc = insertOpt ? `/products/layers/${product.slug}/insert-${insertOpt.id}.webp` : null;
  const layered = !shot && !variant?.image && layerZones.length > 0 && zones.every((z) => layerSrc(z) || canSkip(z));
  const thumbs = useMemo(() => {
    const list = [product.image ?? (product.cover || product.gallery?.length ? RENDER : undefined), product.cover, ...(product.gallery ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
    return list.length > 1 ? list : [];
  }, [product]);

  const isPhoto = isRealPhoto(mainImage);
  // готовая стойка: слоты сверху вниз ← подиумы сборки снизу вверх (зоны p1…pN) и цвета деталей
  const presetLevels = preset ? marketBases.find((b) => b.id === preset.base)!.levels : 0;
  const presetSlots = preset ? slotsFromPicked(preset.podiums, presetLevels) : null;
  const standColors = preset
    ? {
        legs: colorOf("legs"),
        slots: slotsFromPicked(preset.podiums.map((_, i) => `p${i + 1}`), presetLevels).map((z) => (z ? colorOf(z) : colorOf("legs"))),
        // Париж: подложка — только если выбран логотип, цвет зоны «логотип» (или ножек)
        logo: preset.base === "paris" && (!product.logoGift || giftLogo) ? colorOf(zones.some((z) => z.id === "logo") ? "logo" : "legs") : null,
        diadem: hasDiadem ? { l: colorOf("diadem-l"), r: colorOf("diadem-r") } : null,
        crown: preset.crown ? { post: colorOf("crown"), cap1: colorOf("crown-cap1"), cap2: colorOf("crown-cap2") } : null,
      }
    : null;
  // акция-набор: стойка Париж с тремя маркизами-21 и столик BonBon на Souffle в цветах раскладки
  const parisLevels = marketBases.find((b) => b.id === "paris")?.levels ?? 3;
  const bundleSlots = bundle ? slotsFromPicked(["marquise-21", "marquise-21", "marquise-21"], parisLevels) : null;
  const bundleStandColors = bundle
    ? {
        legs: colorOf("legs"),
        slots: slotsFromPicked(["p1", "p2", "p3"], parisLevels).map((z) => (z ? colorOf(z) : colorOf("legs"))),
        logo: !product.logoGift || giftLogo ? colorOf("logo") : null,
        diadem: null,
        crown: null,
      }
    : null;
  const optionGroups = Array.from(new Set(product.options?.map((o) => o.group ?? "") ?? []));

  const onAdd = () => {
    if (unit === null || tooManyColors) return;
    const details: string[] = [];
    if (option) details.push(`${optionTitle}: ${option.group ? `${option.group}, ` : ""}${option.label}`);
    if (variant) details.push(`${product.variantLabel ?? "Глазурь"}: ${variant.name}`);
    for (const z of zones)
      details.push(
        `${zones.length === 1 && z.id === "main" ? "Цвет" : z.label}: ${product.formPick && /^p\d+$/.test(z.id) ? `${formOf(z.id)}, ` : ""}${colorById(colorOf(z.id)).name}`,
      );
    if (insertOpt) details.push(`${insertOpt.name}: +${formatPrice(insertOpt.price)}`);
    if (logo) details.push(`Логотип: +${formatPrice(logo)}`);
    if (asm) picks.forEach((id, i) => details.push(`${asm.unit} ${i + 1}: ${asmItem(id)?.name ?? id}`));
    if (hasDiadem) details.push(`Вставки диадемы: слева ${insertName(inserts.l)}, справа ${insertName(inserts.r)}`);
    if (bundle) details.unshift(`Цвета набора: ${bundlePalette.map((c, i) => `${i + 1} — ${colorById(c).name}`).join(", ")}`);
    if (product.logoGift) details.push(giftLogo ? "Логотип на ножках — в подарок, макет согласуем" : "Без логотипа — пустой вырез под наклейку");
    add(
      {
        key: [product.slug, optionId, variantId, product.logoGift && !giftLogo ? "nologo" : "", hasDiadem ? `${inserts.l}.${inserts.r}` : "", insertOpt ? `ins-${insertOpt.id}` : "", asm ? picks.join("+") : "", ...zones.map((z) => colorOf(z.id) + (product.formPick && /^p\d+$/.test(z.id) ? formOf(z.id) : "")), logo].filter(Boolean).join(":"),
        slug: product.slug,
        name: product.name,
        price: unit,
        details,
        image: variant?.image ?? option?.image ?? product.image,
        // в корзине — та же картинка в выбранных цветах (заказчик, 07.12)
        view: bundle
          ? { kind: "market", base: "paris", inserts, slots: bundleSlots!, colors: bundleStandColors! }
          : preset
          ? { kind: "market", base: preset.base, inserts, slots: presetSlots!, colors: standColors! }
          : soloBase
          ? // ножки Market — в корзине тоже в выбранном цвете (25.12: там была старая серая картинка)
            { kind: "market", base: soloBase, slots: [null, null, null, null], colors: baseColors! }
          : !variant?.image && layerZones.length > 0 && zones.every((z) => layerSrc(z) || canSkip(z))
            ? { kind: "layers", layers: [...layerZones.map((z) => ({ src: layerSrc(z)!, color: colorOf(z.sameAs ?? z.id) })), ...(insertSrc ? [{ src: insertSrc, color: colorOf("insert") }] : [])] }
            : undefined,
        ref: { kind: "product", slug: product.slug, option: optionId, logo: logo > 0, ...(insertOpt ? { extra: insertOpt.id } : {}) },
        art: product.art?.type === "table" ? { ...product.art, podiumColor: color, legColor: color2 } : product.art,
        // цвета (без логотипа) и вариант — для автоакций в корзине
        attrs: { colors: [...new Set(zones.filter((z) => !z.id.startsWith("logo")).map((z) => colorOf(z.id)))], ...(variantId ? { variant: variantId } : {}) },
        // для «Изменить» в корзине — эта страница с теми же настройками
        edit: `/catalog/${product.slug}?s=${packState({ o: optionId, v: variantId, z: zoneColors, bp: bundle ? bundlePalette : undefined, bm: bundle ? bundleMap : undefined, f: product.formPick ? forms : undefined, g: giftLogo, wl: withLogo, x: insertPick || undefined, in: hasDiadem ? inserts : undefined, pk: asm ? picks : undefined })}`,
      },
      qty,
      editKey,
    );
    if (editKey) {
      dropEditParam();
      setEditKey(null);
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  // главная картинка; на телефоне её уменьшенная копия висит внизу, пока выбираешь цвета (заказчик, 27.11)
  const media = (
    <Shape shape={isPhoto ? "arch" : "arch-scallop"} outline="var(--blue-400)" bg="var(--blue-100)" stroke={6} ratio="4 / 5" className={isPhoto ? "" : "bg-stripes-blue"}>
      {bundle && !shot ? (
        <span className="bundle-view" role="img" aria-label={product.name}>
          {(bundle.table
            ? bundle.stands > 1
              ? ["stand", "table", "stand"]
              : ["stand", "table"]
            : Array.from({ length: bundle.stands }, () => "stand")
          ).map((kind, i) =>
            kind === "stand" ? (
              <span key={i} className="bundle-view__item" style={{ flex: "21.5 1 0" }}>
                <StandView base="paris" inserts={inserts} slots={bundleSlots!} colors={bundleStandColors!} />
              </span>
            ) : (
              <span key={i} className="bundle-view__item" style={{ flex: "24 1 0" }}>
                <HomeStack podium="bonbon" leg="souffle" colors={{ podium: colorOf("t-podium"), leg: colorOf("t-leg"), balls1: colorOf("t-balls1"), balls2: colorOf("t-balls2") }} />
              </span>
            ),
          )}
        </span>
      ) : preset && !shot ? (
        <StandView
          label={product.name}
          className="product__stand"
          base={preset.base}
          inserts={inserts}
          slots={presetSlots!}
          colors={standColors!}
        />
      ) : soloBase && !shot ? (
        <StandView label={product.name} className="product__stand" base={soloBase} slots={[null, null, null, null]} colors={baseColors!} />
      ) : (diademSolo || soloPodium) && !shot ? (
        (() => {
          const { layers, box } = diademSolo
            ? diademScene({ podium: colorOf("top"), l: colorOf("diadem-l"), r: colorOf("diadem-r") }, inserts)
            : podiumSoloScene(product.slug, colorOf(zones[0]?.id ?? "main"))!;
          return (
            <span className="stand-view product__stand" style={{ aspectRatio: `${box.w} / ${box.h}`, ["--a" as string]: (box.w / box.h).toFixed(3) }} role="img" aria-label={product.name}>
              {layers.map((l) => (
                <Tinted
                  key={l.key}
                  base={l.src}
                  color={colorById(l.color).hex}
                  className="stand-view__part"
                  style={{ left: `${((l.x - box.x) / box.w) * 100}%`, top: `${((l.y - box.y) / box.h) * 100}%`, width: `${(l.w / box.w) * 100}%` }}
                />
              ))}
            </span>
          );
        })()
      ) : layered ? (
        <span className="layered" role="img" aria-label={product.name}>
          {layerZones.map((z, i) => (
            <Tinted key={z.id} base={layerSrc(z)!} color={colorById(colorOf(z.sameAs ?? z.id)).hex} className={i ? "layered__top" : ""} />
          ))}
          {insertSrc && <Tinted key="insert" base={insertSrc} color={colorById(colorOf("insert")).hex} className="layered__top" />}
        </span>
      ) : (
        <ProductVisual
          key={mainImage}
          product={product}
          image={mainImage}
          eager
          className={`product__img ${isPhoto ? "is-photo" : ""}`}
        />
      )}
    </Shape>
  );

  return (
    <div className="product">
      <div className="product__media" ref={mediaRef}>
        {media}
        {thumbs.length > 0 && (
          <div className="thumbs" role="list" aria-label="Фото товара">
            {thumbs.map((src) => (
              <button
                key={src}
                type="button"
                role="listitem"
                className={`thumbs__item ${(shot ?? product.image ?? RENDER) === src && !variant?.image ? "is-active" : ""}`}
                onClick={() => setShot(src === product.image || src === RENDER ? null : src)}
                aria-label={src === RENDER ? "Показать сборку в выбранных цветах" : "Показать фото"}
              >
                {/* миниатюра рендера — тоже в выбранных цветах, а не серая (28.11) */}
                {soloBase && src === product.image ? (
                  <span className="thumbs__art thumbs__art--stand" aria-hidden>
                    <StandView label="" base={soloBase} slots={[null, null, null, null]} colors={baseColors!} />
                  </span>
                ) : (src === RENDER || src === product.image) && layerZones.length > 0 && zones.every((z) => layerSrc(z) || canSkip(z)) ? (
                  <span className="layered thumbs__art" aria-hidden>
                    {layerZones.map((z, i) => (
                      <Tinted key={z.id} base={layerSrc(z)!} color={colorById(colorOf(z.sameAs ?? z.id)).hex} className={i ? "layered__top" : ""} />
                    ))}
                  </span>
                ) : src === RENDER ? (
                  <ProductVisual product={product} className="thumbs__art" />
                ) : (
                  <Photo src={src} alt="" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {mediaOut && (layered || !isPhoto) && zones.length > 0 && (
        <button
          type="button"
          className="product__peek"
          aria-label="Показать картинку товара наверху"
          onClick={() => mediaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          {media}
        </button>
      )}

      <div className="product__info">
        <p className="eyebrow">
          {lineTitles[product.line]}
          {categoriesOf(product)[0] ? ` · ${categoryTitle(product.line, categoriesOf(product)[0])}` : ""}
        </p>
        <h1 className="product__title">{product.name}</h1>
        {product.multi && <p className="small muted">{product.multi}: {product.short.toLowerCase()}</p>}
        <p className="product__price">
          {unit === null ? "Цена по запросу" : `${product.priceFrom ? "от " : ""}${formatPrice(unit * qty)}`}
          {onPromo && !option && <s className="product__old">{formatPrice(product.oldPrice! * qty)}</s>}
          {qty > 1 && unit !== null && <small> · {formatPrice(unit)} за шт.</small>}
        </p>
        {onPromo && (
          <p className="promo-note">
            <b>{product.promo!.label}</b>
            {product.promo!.text ? ` · ${product.promo!.text}` : ""}
            {product.promo!.ends ? ` · до ${new Date(product.promo!.ends).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}` : ""}
          </p>
        )}

        {family && (
          <div className="family" role="group" aria-label={`Варианты ${family.title}`}>
            <p className="buy__label">{family.title}: {family.caption ?? (family.members.length > 2 ? "подиум, столик или сборка" : "подиум или столик")}</p>
            <div className="family__list">
              {family.members.map((m) => {
                const mp = productBySlug(m.slug);
                if (!mp || (mp.hidden && m.slug !== product.slug)) return null;
                // цена того же размера, что выбран сейчас (16 / 24 см), иначе базовая
                const same = optionId ? mp.options?.find((o) => o.id === optionId) : undefined;
                const price = same ? same.price : effectivePrice(mp);
                return (
                  <Link key={m.slug} href={`/catalog/${m.slug}${same ? `?size=${same.id}` : ""}`} className={`size ${m.slug === product.slug ? "is-active" : ""}`} aria-current={m.slug === product.slug ? "page" : undefined} scroll={false}>
                    {m.label}
                    {price !== null && <small>{formatPrice(price)}</small>}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
        <p>{product.description}</p>

        {product.orderVia === "direct" ? (
          <div className="buy">
            <p className="muted">Этот товар делаем по вашему макету: размер, цвета и логотип согласуем в личных сообщениях.</p>
            <a className="btn" href={site.telegram} target="_blank" rel="noreferrer">
              Обсудить заказ в Telegram
            </a>
          </div>
        ) : unit === null ? (
          <a className="btn" href="/business#request">
            Оставить заявку
          </a>
        ) : (
          <div className="buy">
            {product.options && (
              <div className="buy__block">
                <p className="buy__label">{optionTitle}</p>
                {optionGroups.map((g) => (
                  <div key={g} className="sizes">
                    {g && <span className="sizes__group">{g}</span>}
                    {product.options!
                      .filter((o) => (o.group ?? "") === g)
                      .map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          className={`size ${o.id === optionId ? "is-active" : ""}`}
                          aria-pressed={o.id === optionId}
                          onClick={() => {
                            setOptionId(o.id);
                            // если у размера есть рендер в цветах — остаёмся на нём (выбранные цвета не пропадают, заказчик 07.12);
                            // фото размера — только у тех, где рендера нет
                            setShot((o.zones ?? baseZones).some((z) => o.layers?.[z.id] ?? z.layer) ? null : (o.photo ?? null));
                          }}
                        >
                          {o.label}
                          <small>{formatPrice(o.price)}</small>
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            )}

            {product.variants && (
              <div className="buy__block">
                <p className="buy__label">
                  {product.variantLabel ?? "Глазурь"}: {variant?.name}
                </p>
                {product.variantLabel ? (
                  // стиль — кнопки с названием и фото (шкатулки Cachette)
                  <div className="sizes" role="radiogroup" aria-label={product.variantLabel}>
                    {product.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={v.id === variantId}
                        className={`size ${v.id === variantId ? "is-active" : ""}`}
                        onClick={() => {
                          setVariantId(v.id);
                          setShot(null);
                        }}
                      >
                        {v.name.split(" — ")[0]}
                      </button>
                    ))}
                  </div>
                ) : (
                <div className="glazes">
                  {product.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`glaze ${v.id === variantId ? "is-active" : ""}`}
                      style={{ ["--glaze" as string]: v.swatch }}
                      aria-pressed={v.id === variantId}
                      aria-label={v.name}
                      title={v.name}
                      onClick={() => {
                        setVariantId(v.id);
                        setShot(null);
                      }}
                    />
                  ))}
                </div>
                )}
              </div>
            )}

            {asm && (
              <SetSlots
                title={`Соберите набор: ${asm.count} шт.`}
                slots={picks.map((id, i) => ({
                  key: `a${i}`,
                  title: `${asm.unit} ${i + 1}`,
                  value: id,
                  name: asmItem(id)?.name ?? id,
                  // eslint-disable-next-line @next/next/no-img-element
                  thumb: <img src={asmItem(id)?.image} alt="" />,
                }))}
                options={asm.items.map((x) => ({
                  id: x.id,
                  name: x.name.split(" — ")[0],
                  // eslint-disable-next-line @next/next/no-img-element
                  thumb: <img src={x.image} alt="" loading="lazy" />,
                }))}
                onPick={(i, id) => setPicks((prev) => prev.map((v, k) => (k === i ? id : v)))}
              />
            )}

            {bundle ? (
              <div className="buy__block bundle-pick">
                {bundlePalette.map((c, i) => (
                  <Swatches
                    key={i}
                    only={allowed}
                    value={c}
                    onChange={(v) => {
                      setBundlePalette((prev) => prev.map((x, k) => (k === i ? v : x)));
                      setShot(null);
                    }}
                    label={`Цвет ${i + 1}: ${colorById(c).name}`}
                  />
                ))}
                <button type="button" className="bundle-pick__more" onClick={() => setBundlePalette((prev) => (prev.length < 3 ? [...prev, "ice"] : prev.slice(0, 2)))}>
                  {bundlePalette.length < 3 ? "+ Добавить третий цвет" : "Убрать третий цвет"}
                </button>
                <p className="buy__label">Что каким цветом</p>
                {zones.map((z) => (
                  <div key={z.id} className="bundle-row">
                    <span>{z.label}</span>
                    <span className="bundle-row__opts" role="radiogroup" aria-label={z.label}>
                      {bundlePalette.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          role="radio"
                          aria-checked={bundleIdx(z.id) === i}
                          className={`bundle-dot ${bundleIdx(z.id) === i ? "is-on" : ""}`}
                          style={{ ["--c" as string]: colorById(c).hex }}
                          title={`Цвет ${i + 1}: ${colorById(c).name}`}
                          onClick={() => {
                            setBundleMap((prev) => ({ ...prev, [z.id]: i }));
                            setShot(null);
                          }}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            ) : product.formPick ? (
              <SetSlots
                title="Соберите набор: форма и цвета каждого подиума"
                slots={zones
                  .filter((z) => /^p\d+$/.test(z.id))
                  .map((z) => {
                    const b = z.id.replace("p", "b");
                    return {
                      key: z.id,
                      title: z.label,
                      value: formOf(z.id),
                      name: formOf(z.id),
                      thumb: <MiniThumb form={formOf(z.id)} top={colorOf(z.id)} balls={colorOf(b)} />,
                      extra: (
                        <span className="set-slot__colors">
                          {[
                            [z.id, "Подставка"],
                            [b, "Шарики"],
                          ].map(([id, label]) => (
                            <select key={id} value={colorOf(id)} onChange={(e) => pickColor(id, e.target.value)} aria-label={`${label}: ${z.label}`}>
                              {allColors
                                .filter((c) => !allowed || allowed.includes(c.id))
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {label}: {c.name}
                                  </option>
                                ))}
                            </select>
                          ))}
                        </span>
                      ),
                    };
                  })}
                options={(i) => {
                  const z = zones.filter((x) => /^p\d+$/.test(x.id))[i];
                  return product.formPick!.map((f) => ({ id: f, name: f, thumb: <MiniThumb form={f} top={colorOf(z.id)} balls={colorOf(z.id.replace("p", "b"))} /> }));
                }}
                onPick={(i, f) => {
                  const z = zones.filter((x) => /^p\d+$/.test(x.id))[i];
                  setForms((prev) => ({ ...prev, [z.id]: f }));
                }}
              />
            ) : compactZones ? (
              <div className="buy__block zone-list">
                <p className="buy__label">Цвета</p>
                {zones.map((z, i) => {
                  const open = openZone === undefined ? i === 0 : openZone === z.id;
                  const c = colorById(colorOf(z.id));
                  return (
                    <div key={z.id} className={`zone-acc ${open ? "is-open" : ""}`}>
                      <button type="button" className="zone-row" aria-expanded={open} onClick={() => setOpenZone(open ? null : z.id)}>
                        <i style={{ background: c.hex }} aria-hidden="true" />
                        <span>{z.label}</span>
                        <span className="zone-row__name">{c.name}</span>
                        <span className="zone-row__chev" aria-hidden="true">
                          ▾
                        </span>
                      </button>
                      {open && <Swatches only={allowed} value={colorOf(z.id)} onChange={(id) => pickColor(z.id, id)} label={`${z.label}: ${c.name}`} />}
                    </div>
                  );
                })}
              </div>
            ) : (
              zones.map((z) => (
                <Swatches
                  key={z.id}
                  only={allowed}
                  value={colorOf(z.id)}
                  onChange={(c) => pickColor(z.id, c)}
                  label={`${zones.length === 1 && z.id === "main" ? "Цвет" : z.label}: ${colorById(colorOf(z.id)).name}`}
                />
              ))
            )}

            {logoOffer !== null && (
              <label className="check">
                <input type="checkbox" checked={withLogo} onChange={(e) => setWithLogo(e.target.checked)} />
                <span>
                  Добавить ваш логотип{product.logoFlat ? (product.slug.includes("classic") ? " (на торце)" : " (врезной)") : ""} · +{formatPrice(logoOffer)}
                  {!product.logoFlat && <small className="muted"> (Лого PRO — от 600 ₽, по запросу)</small>}
                </span>
              </label>
            )}
            {product.logoGift && (
              <label className="check">
                <input type="checkbox" checked={giftLogo} onChange={(e) => setGiftLogo(e.target.checked)} />
                <span>
                  Ваш логотип на ножках — в подарок
                  <small className="muted"> (без него останется пустой вырез, например под наклейку; цена та же)</small>
                </span>
              </label>
            )}
            {(logo > 0 || (product.logoGift && giftLogo) || logoIncluded) && (
              <p className="muted small logo-note">
                Файл логотипа пришлите после оформления в{" "}
                <a href={site.telegram} target="_blank" rel="noreferrer">Telegram</a> или{" "}
                <a href={site.instagram} target="_blank" rel="noreferrer">Instagram</a> с номером заказа. Перед изготовлением согласуем макет. <Link href="/logo">Памятка по логотипу</Link>
              </p>
            )}
            {hasDiadem && (
              <div className="diadem-pick">
                <p className="buy__label">Вставки диадемы — можно две одинаковые или разные</p>
                {(["l", "r"] as const).map((side) => (
                  <div key={side} className="diadem-pick__row" role="radiogroup" aria-label={side === "l" ? "Левая вставка" : "Правая вставка"}>
                    <span className="muted small">{side === "l" ? "Слева" : "Справа"}</span>
                    {diademInserts.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={inserts[side] === x.id} className={`size ${inserts[side] === x.id ? "is-active" : ""}`} onClick={() => setInserts((prev) => ({ ...prev, [side]: x.id }))}>
                        {x.name}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {product.logoAddon && option?.noLogo && <p className="muted small">На размере {option.label} логотип не делаем.</p>}
            {product.maxColors && (
              <p className={`small ${tooManyColors ? "error" : "muted"}`}>
                До {product.maxColors} разных цветов на набор (логотип — отдельно){tooManyColors ? `: сейчас ${usedColors}` : ""}.
              </p>
            )}

            <div className="buy__row">
              <div className="qty">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Меньше">
                  −
                </button>
                <span>{qty}</span>
                <button type="button" onClick={() => setQty((q) => q + 1)} aria-label="Больше">
                  +
                </button>
              </div>
              <button type="button" className="btn" onClick={onAdd} disabled={tooManyColors}>
                {added ? "Готово ✓" : `${editKey ? "Сохранить изменения" : "В корзину"} · ${formatPrice(unit * qty)}`}
              </button>
            </div>
            {hasPriceFrom(product) && <p className="muted small">Цвета могут незначительно отличаться из-за настроек экрана и партии пластика.</p>}
          </div>
        )}

        {fleurInsert && unit !== null && (
          <div className="buy__block">
            <p className="buy__label">Вкладыш</p>
            <div className="sizes" role="radiogroup" aria-label="Вкладыш">
              {(["", "nuts", "honey"] as const).map((id) => {
                const x = homeExtras.find((e) => e.id === id);
                return (
                  <button key={id || "none"} type="button" role="radio" aria-checked={insertPick === id} className={`size ${insertPick === id ? "is-active" : ""}`} onClick={() => setInsertPick(id)}>
                    {x ? `${x.name.replace("Вкладыш ", "")} · +${formatPrice(x.price)}` : "Без вкладыша"}
                  </button>
                );
              })}
            </div>
            {insertOpt && <p className="muted small">{insertOpt.note}. Цвет вкладыша выбирается выше, вместе с цветами столика.</p>}
          </div>
        )}

        {addons.length > 0 && unit !== null && (
          <div className="addons">
            <p className="buy__label">Добавить к заказу</p>
            {addons.map((a) => (
              <div key={a.slug} className="addons__row">
                <Link href={`/catalog/${a.slug}`}>
                  <b>{a.name}</b>
                  <small className="muted"> · {a.options?.length ? `от ${formatPrice(a.options[0].price)}` : formatPrice(a.price)}</small>
                </Link>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    // доп в цвет столешницы (вкладыш — в выбранный цвет вкладыша); другой цвет или количество — на странице допа
                    const opt = a.options?.[0];
                    const addColor = a.slug.startsWith("extra-") && insertColor ? insertColor : color;
                    add(
                      {
                        key: [a.slug, opt?.id, addColor].filter(Boolean).join(":"),
                        slug: a.slug,
                        name: a.name,
                        price: opt?.price ?? a.price ?? 0,
                        details: [...(opt ? [opt.label] : []), `Цвет: ${colorById(addColor).name}${addColor === insertColor ? "" : " (как столешница)"}`],
                        image: a.image,
                        ref: { kind: "product", slug: a.slug, option: opt?.id, logo: false },
                        art: a.art,
                      },
                      1,
                    );
                    setAddedAddon(a.slug);
                    setTimeout(() => setAddedAddon(null), 1600);
                  }}
                >
                  {addedAddon === a.slug ? "Добавлено ✓" : "+ В корзину"}
                </button>
              </div>
            ))}
          </div>
        )}

        {product.marketPreset && !onPromo && (
          <Link href={`/constructor?line=market&preset=${product.slug}`} className="more">
            Изменить сборку в конструкторе →
          </Link>
        )}

        {product.constructorPreset && (
          <Link href={`/constructor?preset=${product.slug}`} className="more">
            Изменить сборку в конструкторе →
          </Link>
        )}

        {children}
      </div>
    </div>
  );
}

/** Миниатюра Minies: шарики под подиумом, оба слоя перекрашены (рендеры заказчика) */
function MiniThumb({ form, top, balls }: { form: string; top: string; balls: string }) {
  const dir = `/products/layers/minies-${form.toLowerCase()}`;
  return (
    <span className="stack">
      <Tinted base={`${dir}/balls.webp`} color={colorById(balls).hex} />
      <Tinted base={`${dir}/top.webp`} color={colorById(top).hex} />
    </span>
  );
}
