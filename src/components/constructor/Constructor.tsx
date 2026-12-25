"use client";

import Link from "next/link";
import { gapIn, pickedFromSlots, pruneBelow, slotReason, slotsFromPicked, validateStand } from "@/data/market-rules";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { allColors, colorById, palette } from "@/data/palette";
import {
  crown,
  homeExtras,
  legs,
  marketBases,
  marketPodiums,
  podiums,
  stackableLegs,
  type HomeExtraId,
  type LegId,
  type PodiumId,
} from "@/data/parts";
import { productBySlug } from "@/data/products";
import { legVisuals, podiumVisuals } from "@/data/visuals";
import { crownKinds, diademInserts, srSrc, type CrownKind, type DiademInsert } from "@/data/stand-renders";
import { StandView, type StandPin } from "./StandView";
import { Fullscreen } from "./Fullscreen";
import { fmtSize, standSize } from "@/data/market-size";
import { HomeStack } from "./HomeStack";
import { useCart } from "@/components/cart/CartProvider";
import { dropEditParam, editKeyFromUrl } from "@/lib/cart-share";
import { Photo } from "@/components/ui/Photo";
import { Tinted } from "@/components/ui/Tinted";
import { formatPrice, site } from "@/lib/format";
import { imageSizes } from "@/data/images";

/*
 * Конструктор в духе Printesso: слева большое живое превью, справа шаги вкладками.
 * Превью собирается из фото деталей и перекрашивается в цвета палитры (см. components/ui/Tinted).
 * Внизу — цена, «код сборки» (можно скопировать и отправить в директ) и кнопка в корзину.
 */

type Mode = "home" | "market";

export function Constructor() {
  const [mode, setMode] = useState<Mode>("home");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("line") === "market" || q.get("b")?.startsWith("M") || sharedState()?.m === "m") setMode("market");
  }, []);

  return (
    <div className="cfg">
      <div className="cfg__modes" role="tablist" aria-label="Что собираем">
        <button role="tab" aria-selected={mode === "home"} className={mode === "home" ? "is-active" : ""} onClick={() => setMode("home")}>
          Десертный столик <small>Sloyka Podium</small>
        </button>
        <button role="tab" aria-selected={mode === "market"} className={mode === "market" ? "is-active" : ""} onClick={() => setMode("market")}>
          Стенд для маркета <small>Sloyka Market</small>
        </button>
      </div>
      {mode === "home" ? <HomeBuilder /> : <MarketBuilder />}
    </div>
  );
}

/* ---------------- общие кусочки ---------------- */

/** Сборка в ссылке: /constructor?s=… — открывает ровно то, что собрали (все детали и цвета) */
const packState = (o: unknown) =>
  btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function sharedState(): Record<string, unknown> | null {
  const s = new URLSearchParams(window.location.search).get("s");
  if (!s) return null;
  try {
    const v = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}
/** Правка позиции из корзины (?edit=ключ) — только если ссылка открыла сборку этого же конструктора */
function useEditKey(m: "h" | "m") {
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    if (sharedState()?.m === m) setKey(editKeyFromUrl());
  }, [m]);
  const done = () => {
    if (!key) return;
    dropEditParam();
    setKey(null);
  };
  return [key, done] as const;
}
const okColor = (v: unknown, d: string) => (typeof v === "string" && allColors.some((c) => c.id === v) ? v : d);

function Steps({ steps, active, onChange, onReset }: { steps: { id: string; title: string; value?: string }[]; active: string; onChange: (id: string) => void; onReset?: () => void }) {
  return (
    <>
    <ol className="cfg__steps">
      {steps.map((s, i) => (
        <li key={s.id}>
          <button type="button" className={active === s.id ? "is-active" : ""} onClick={() => onChange(s.id)} aria-current={active === s.id ? "step" : undefined}>
            <span className="cfg__n">{i + 1}</span>
            <span>
              {s.title}
              {s.value && <small>{s.value}</small>}
            </span>
          </button>
        </li>
      ))}
    </ol>
    {onReset && (
      // сброс сборки к «нулевой» (заказчик, 30.11)
      <button type="button" className="cfg__reset" onClick={onReset}>
        ↺ Сбросить сборку
      </button>
    )}
    </>
  );
}

function Card({
  active,
  disabled,
  onClick,
  title,
  sub,
  price,
  art,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  sub?: string;
  price?: number;
  art?: ReactNode;
}) {
  return (
    <button type="button" className={`cfg-card ${active ? "is-active" : ""}`} disabled={disabled} onClick={onClick} aria-pressed={active}>
      {art && <span className="cfg-card__art">{art}</span>}
      <span className="cfg-card__title">{title}</span>
      {sub && <span className="cfg-card__sub">{sub}</span>}
      {price !== undefined && <span className="cfg-card__price">{price === 0 ? "—" : `+${formatPrice(price)}`}</span>}
    </button>
  );
}

/** Миниатюра детали на карточке выбора: рендер в выбранном цвете (слои — снизу вверх) */
function Thumb({ layers }: { layers: { src: string; color: string }[] }) {
  const [w, h] = imageSizes[layers[0].src] ?? [1, 1];
  return (
    <span className="cfg-thumb" style={{ width: `min(100%, ${Math.round((92 * w) / h)}px)` }}>
      {layers.map((l, i) => (
        <Tinted key={l.src} base={l.src} color={colorById(l.color).hex} className={i ? "cfg-thumb__over" : ""} />
      ))}
    </span>
  );
}

/** Сетка 25 цветов — крупные плашки, название выбранного рядом */
function ColorGrid({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="cfg-colors">
      {palette.map((g) => (
        <div key={g.id} className="cfg-colors__group">
          <span className="cfg-colors__title">{g.title}</span>
          <div className="cfg-colors__row">
            {g.colors.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cfg-swatch ${value === c.id ? "is-active" : ""}`}
                style={{ background: c.hex }}
                aria-label={c.name}
                title={c.name}
                aria-pressed={value === c.id}
                onClick={() => onChange(c.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Bar({ total, code, share, lines, onAdd, nextLabel, onNext, blocked, editing }: { total: number; code: string; /** сборка для ссылки (packState) */ share: string; lines: [string, number][]; onAdd: () => void; nextLabel?: string; onNext?: () => void; /** причина, почему сборку нельзя положить в корзину */ blocked?: string | null; /** пришли из корзины по «Изменить» — кнопка сохраняет правку позиции */ editing?: boolean }) {
  const [added, setAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const copy = async () => {
    // только ссылка: её можно вставить в браузер или отправить нам — откроется эта же сборка
    const url = `${window.location.origin}/constructor?s=${share}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Ссылка на сборку", url);
    }
  };

  return (
    <div className="cfg-bar">
      <button type="button" className="cfg-bar__sum" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="muted small">
          Ваша сборка {open ? "▴" : "▾"}
          <br />
          код <code className="cfg-bar__code">{code}</code>
        </span>
        <strong>{formatPrice(total)}</strong>
      </button>
      {open && (
        <ul className="cfg-bar__lines">
          {lines.map(([n, p], i) => (
            <li key={i}>
              <span>{n}</span>
              <span>{formatPrice(p)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="cfg-bar__actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={copy} title="Ссылка на эту сборку — откроется со всеми деталями и цветами. Можно отправить нам в директ">
          {copied ? "Ссылка скопирована ✓" : "Поделиться сборкой"}
        </button>
        {onNext && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onNext}>
            {nextLabel} →
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={!!blocked}
          title={blocked ?? undefined}
          onClick={() => {
            if (blocked) return;
            onAdd();
            setAdded(true);
            setTimeout(() => setAdded(false), 1800);
          }}
        >
          {added ? "В корзине ✓" : editing ? "Сохранить изменения" : "В корзину"}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Sloyka Podium: модульные столики ---------------- */

type Part = "podium" | "leg" | "top" | "insert" | "balls1" | "balls2" | "spare";

const codeColor = (id: string) => allColors.findIndex((c) => c.id === id).toString(36);
const colorFromCode = (s: string) => allColors[parseInt(s, 36)]?.id;

function HomeBuilder() {
  const { add } = useCart();
  const [editKey, editDone] = useEditKey("h");
  const [step, setStep] = useState("podium");
  // «нулевая» сборка при входе (заказчик, 30.11): BonBon + Souffle, без второго яруса
  const [podium, setPodium] = useState<PodiumId>("bonbon");
  const [mainLeg, setMainLeg] = useState<LegId>("souffle");
  const [topLeg, setTopLeg] = useState<LegId | null>(null);
  const [extra, setExtra] = useState<HomeExtraId | null>(null);
  // логотип на столешнице (Classic, Cappottina) — заказчик, 28.11
  const [homeLogo, setHomeLogo] = useState(false);
  const HOME_COLORS: Record<Part, string> = { podium: "white", leg: "cherry", top: "pumpkin-spice", insert: "white", balls1: "white", balls2: "cherry", spare: "cherry" };
  const [colors, setColors] = useState<Record<Part, string>>(HOME_COLORS);
  const [paint, setPaint] = useState<Part>("podium");
  // доп. шарики BonBon (заказчик, 17.11): отдельным набором одного цвета, 6 или 12 шт.
  const [spare, setSpare] = useState<"6" | "12" | null>(null);
  const spareProduct = productBySlug("bonbon-balls");
  const spareOpt = spare && podium === "bonbon" ? spareProduct?.options?.find((o) => o.id === spare) : undefined;

  // ?preset=slug — готовая сборка из каталога; ?b=код — сборка по коду
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const sh = sharedState();
    if (sh?.m === "h") {
      const pod = podiums.find((x) => x.id === sh.p);
      const leg = legs.find((x) => x.id === sh.l);
      if (pod) setPodium(pod.id);
      if (leg) setMainLeg(leg.id);
      setTopLeg(legs.find((x) => x.id === sh.t)?.id ?? null);
      setExtra(homeExtras.find((x) => x.id === sh.e)?.id ?? null);
      const c = (sh.c ?? {}) as Record<string, unknown>;
      setColors(Object.fromEntries(Object.entries(HOME_COLORS).map(([k, d]) => [k, okColor(c[k], d)])) as Record<Part, string>);
      setHomeLogo(sh.g === true);
      setSpare(sh.x === "6" || sh.x === "12" ? sh.x : null);
      return;
    }
    const code = q.get("b");
    if (code?.startsWith("H-")) {
      const [, p, l, t, e, c] = code.split("-");
      const pod = podiums.find((x) => x.id.startsWith(p.toLowerCase()));
      const leg = legs.find((x) => x.id.startsWith(l.toLowerCase()));
      const top = legs.find((x) => x.id.startsWith(t.toLowerCase()));
      const ex = homeExtras.find((x) => x.id.startsWith(e.toLowerCase()));
      if (pod) setPodium(pod.id);
      if (leg) setMainLeg(leg.id);
      setTopLeg(t === "0" ? null : (top?.id ?? null));
      setExtra(e === "0" ? null : (ex?.id ?? null));
      if (c && c.length >= 3) {
        const at = (i: number, d: string) => (c[i] ? (colorFromCode(c[i]) ?? d) : d);
        setColors({ podium: at(0, "white"), leg: at(1, "white"), top: at(2, "white"), insert: at(3, at(0, "white")), balls1: at(4, "white"), balls2: at(5, "white"), spare: at(4, "white") });
      }
      return;
    }
    const p = productBySlug(q.get("preset") ?? "");
    const art = p?.art;
    if (p?.constructorPreset && art?.type === "table") {
      setPodium(p.constructorPreset.podium);
      setMainLeg(p.constructorPreset.legs[0]);
      setTopLeg(p.constructorPreset.legs[1] ?? null);
      setExtra(p.constructorPreset.extra ?? null);
      setColors({ podium: art.podiumColor, leg: art.legColor, top: art.legColor, insert: art.podiumColor, balls1: "white", balls2: art.legColor, spare: art.legColor });
    }
  }, []);

  // правила совместимости
  useEffect(() => {
    if (!extra) return;
    const e = homeExtras.find((x) => x.id === extra)!;
    if (e.forPodium !== podium || (e.requiresLeg && e.requiresLeg !== mainLeg)) setExtra(null);
  }, [podium, mainLeg, extra]);

  const P = podiums.find((x) => x.id === podium)!;
  const L = legs.find((x) => x.id === mainLeg)!;
  const T = topLeg ? legs.find((x) => x.id === topLeg)! : null;
  const E = extra ? homeExtras.find((x) => x.id === extra)! : null;
  const availableExtras = homeExtras.filter((e) => e.forPodium === podium && !e.hidden);

  const withLogo = homeLogo && !!P.logo;
  const lines: [string, number][] = [
    [`Подиум ${P.name} · ${colorById(colors.podium).name}`, P.price],
    ...(withLogo ? [[`Логотип на столешнице${P.id === "cappottina" ? " (врезной)" : ""} · макет согласуем`, P.logo!] as [string, number]] : []),
    ...(T ? [[`Ярус ${T.name} · ${colorById(colors.top).name}`, T.price] as [string, number]] : []),
    [`Ножка ${L.name} · ${colorById(colors.leg).name}`, L.price],
    ...(E ? [[`${E.name} · ${colorById(colors.insert).name}`, E.price] as [string, number]] : []),
    ...(P.id === "bonbon" ? [[`Шарики · ${colorById(colors.balls1).name} / ${colorById(colors.balls2).name}`, 0] as [string, number]] : []),
    ...(spareOpt ? [[`Доп. шарики ${spareOpt.id} шт · ${colorById(colors.spare).name}`, spareOpt.price] as [string, number]] : []),
  ];
  const total = lines.reduce((s, [, p]) => s + p, 0);
  const height = L.height + (T?.height ?? 0);
  const name = [P.name, T?.name, L.name].filter(Boolean).join(" + ");
  const share = packState({ m: "h", p: podium, l: mainLeg, t: topLeg, e: extra, c: colors, g: homeLogo, x: spare });
  const code = ["H", P.id.slice(0, 3).toUpperCase(), L.id.slice(0, 3).toUpperCase(), T ? T.id.slice(0, 3).toUpperCase() : "0", E ? E.id.slice(0, 3).toUpperCase() : "0", [colors.podium, colors.leg, colors.top, colors.insert, colors.balls1, colors.balls2].map(codeColor).join("")].join("-");

  const steps = [
    { id: "podium", title: "Подиум", value: P.name },
    { id: "leg", title: "Ножка", value: `${L.name}, ${L.height} см` },
    { id: "top", title: "Второй ярус", value: T ? T.name : "нет" },
    { id: "extra", title: "Детали", value: [E ? E.name : spareOpt ? `шарики ×${spareOpt.id}` : "", withLogo ? "логотип" : ""].filter(Boolean).join(", ") || "нет" },
    { id: "colors", title: "Цвета", value: [colors.podium, colors.leg].map((c) => colorById(c).name).join(" / ") },
  ];
  const order = steps.map((s) => s.id);
  const next = order[order.indexOf(step) + 1];

  const paintable: { id: Part; label: string }[] = [
    { id: "podium", label: `Подиум ${P.name}` },
    ...(T ? [{ id: "top" as Part, label: `Ярус ${T.name}` }] : []),
    { id: "leg", label: `Ножка ${L.name}` },
    ...(E && E.id !== "attico" ? [{ id: "insert" as Part, label: E.name }] : []),
    ...(P.id === "bonbon" ? [{ id: "balls1" as Part, label: "Шарики ½ №1" }, { id: "balls2" as Part, label: "Шарики ½ №2" }] : []),
    ...(spareOpt ? [{ id: "spare" as Part, label: "Доп. шарики" }] : []),
  ];

  return (
    <div className="cfg__layout">
      <div className="cfg__stage-wrap">
        <div className="cfg__stage bg-stripes-blue" aria-label={`Превью: ${name}`}>
          <HomeStack key={`${podium}-${mainLeg}-${topLeg}-${extra}`} podium={podium} leg={mainLeg} top={topLeg} extra={extra} colors={colors} />

          <span className="cfg__height">{P.diameter ? `⌀ ${P.diameter} см · ` : ""}↕ {height} см</span>
          <Fullscreen bg="bg-stripes-blue" caption={`${name} · ${P.diameter ? `⌀ ${P.diameter} см · ` : ""}↕ ${height} см`}>
            <HomeStack className="cfg-full__home" podium={podium} leg={mainLeg} top={topLeg} extra={extra} colors={colors} />
          </Fullscreen>
        </div>
        <p className="cfg__name">{name}</p>
        <p className="muted small center">Превью собрано из фото деталей. Оттенок на экране может немного отличаться от пластика.</p>
      </div>

      <div className="cfg__panel">
        <Steps
          steps={steps}
          active={step}
          onChange={setStep}
          onReset={() => {
            setPodium("bonbon");
            setMainLeg("souffle");
            setTopLeg(null);
            setExtra(null);
            setHomeLogo(false);
            setSpare(null);
            setColors(HOME_COLORS);
            setPaint("podium");
            setStep("podium");
            window.history.replaceState(null, "", window.location.pathname);
          }}
        />

        <div className="cfg__body">
          {step === "podium" && (
            <div className="cfg-grid">
              {podiums.map((p) => (
                <Card key={p.id} active={podium === p.id} onClick={() => setPodium(p.id)} title={p.name} sub={p.diameter ? `⌀ ${p.diameter} см · ${p.note}` : p.note} price={p.price} art={
                    <Thumb
                      layers={[
                        ...Object.entries(podiumVisuals[p.id].overlays ?? {})
                          .filter(([id]) => id.startsWith("balls"))
                          .map(([id, src]) => ({ src, color: id === "balls1" ? colors.balls1 : colors.balls2 })),
                        { src: podiumVisuals[p.id].base, color: colors.podium },
                      ]}
                    />
                  }
                />
              ))}
            </div>
          )}

          {step === "leg" && (
            <div className="cfg-grid cfg-grid--5">
              {legs.map((l) => (
                <Card key={l.id} active={mainLeg === l.id} onClick={() => setMainLeg(l.id)} title={l.name} sub={`${l.height} см`} price={l.price} art={<Thumb layers={[{ src: legVisuals[l.id].base, color: colors.leg }]} />} />
              ))}
            </div>
          )}

          {step === "top" && (
            <>
              <p className="muted small">Piccola и Pumpkin с двусторонним креплением ставятся над основной ножкой — столик становится выше.</p>
              <div className="cfg-grid">
                <Card active={topLeg === null} onClick={() => setTopLeg(null)} title="Без яруса" price={0} />
                {legs
                  .filter((l) => stackableLegs.includes(l.id))
                  .map((l) => (
                    <Card key={l.id} active={topLeg === l.id} onClick={() => setTopLeg(l.id)} title={l.name} sub={`+${l.height} см`} price={l.price} art={<Thumb layers={[{ src: legVisuals[l.id].base, color: colors.top }]} />} />
                  ))}
              </div>
            </>
          )}

          {step === "extra" && P.logo && (
            <div className="cfg-logo">
              <label className="check">
                <input type="checkbox" checked={homeLogo} onChange={(e) => setHomeLogo(e.target.checked)} />
                <span>
                  Логотип на столешнице{P.id === "cappottina" ? " (врезной)" : ""} — +{formatPrice(P.logo)}
                </span>
              </label>
              {homeLogo && (
                <p className="muted small logo-note">
                  Файл логотипа пришлите после оформления в{" "}
                  <a href={site.telegram} target="_blank" rel="noreferrer">Telegram</a> или{" "}
                  <a href={site.instagram} target="_blank" rel="noreferrer">Instagram</a> с номером заказа. Перед изготовлением согласуем макет. <Link href="/logo">Памятка по логотипу</Link>
                </p>
              )}
            </div>
          )}
          {step === "extra" &&
            (podium === "bonbon" ? (
              <>
                <p className="muted small">Запасной набор шариков одного цвета — чтобы менять цвет столика или заменить потерянные. Цвет выберете на шаге «Цвета».</p>
                <div className="cfg-grid">
                  <Card active={spare === null} onClick={() => setSpare(null)} title="Без доп. шариков" price={0} />
                  {(spareProduct?.options ?? []).map((o) => (
                    <Card
                      key={o.id}
                      active={spare === o.id}
                      onClick={() => setSpare(o.id as "6" | "12")}
                      title={`Доп. шарики · ${o.id} шт`}
                      sub="один цвет"
                      price={o.price}
                      art={<Thumb layers={[{ src: podiumVisuals.bonbon.overlays!.balls2, color: colors.spare }]} />}
                    />
                  ))}
                </div>
              </>
            ) : availableExtras.length === 0 ? (
              <p className="muted">Для подиума {P.name} дополнительных деталей нет{P.logo ? "" : " — переходите к цветам"}.</p>
            ) : (
              <div className="cfg-grid">
                <Card active={extra === null} onClick={() => setExtra(null)} title="Без деталей" price={0} />
                {availableExtras.map((e) => {
                  const blocked = !!e.requiresLeg && e.requiresLeg !== mainLeg;
                  return (
                    <Card
                      key={e.id}
                      active={extra === e.id}
                      disabled={blocked}
                      onClick={() => setExtra(e.id)}
                      title={e.name}
                      sub={blocked ? "Только с ножкой Grande" : e.note}
                      price={e.price}
                      art={e.id === "attico" ? <Photo src="/products/attico.webp" alt="" /> : <Thumb layers={[{ src: `/products/layers/extra-${e.id}/main.webp`, color: colors.insert }]} />}
                    />
                  );
                })}
              </div>
            ))}

          {step === "colors" && (
            <>
              <div className="cfg-parts" role="tablist" aria-label="Что красим">
                {paintable.map((p) => (
                  <button key={p.id} type="button" role="tab" aria-selected={paint === p.id} className={paint === p.id ? "is-active" : ""} onClick={() => setPaint(p.id)}>
                    <i style={{ background: colorById(colors[p.id]).hex }} />
                    {p.label}
                    <small>{colorById(colors[p.id]).name}</small>
                  </button>
                ))}
              </div>
              <ColorGrid value={colors[paint]} onChange={(c) => setColors((prev) => ({ ...prev, [paint]: c }))} />
              <button type="button" className="link-btn" onClick={() => setColors((p) => ({ ...p, leg: p.podium, top: p.podium, insert: p.podium, balls1: p.podium, balls2: p.podium, spare: p.podium }))}>
                Сделать всё в цвет подиума
              </button>
            </>
          )}
        </div>

        <Bar
          editing={!!editKey}
          total={total}
          code={code}
          share={share}
          lines={lines}
          nextLabel={next ? steps.find((s) => s.id === next)!.title : undefined}
          onNext={next ? () => setStep(next) : undefined}
          onAdd={() => {
            const main = spareOpt ? lines.slice(0, -1) : lines;
            add({
              key: `home:${code}${withLogo ? ":logo" : ""}`,
              name: `Сборка ${name}`,
              price: total - (spareOpt?.price ?? 0),
              details: [...main.map(([n]) => n), `Код сборки: ${code}`],
              image: `/products/podium-${podium}.webp`,
              view: { kind: "home", podium, leg: mainLeg, top: topLeg, extra, colors },
              art: { type: "table", podium, legs: T ? [mainLeg, T.id] : [mainLeg], podiumColor: colors.podium, legColor: colors.leg, extra: extra ?? undefined },
              ref: { kind: "home", podium, legs: T ? [mainLeg, T.id] : [mainLeg], extra, ...(withLogo ? { logo: true } : {}) },
              edit: `/constructor?s=${share}`,
              // цвета только тех деталей, что есть в сборке — для автоакций
              attrs: { colors: [...new Set([colors.podium, colors.leg, topLeg ? colors.top : "", extra ? colors.insert : "", podium === "bonbon" ? colors.balls1 : "", podium === "bonbon" ? colors.balls2 : ""].filter(Boolean))] },
            }, undefined, editKey);
            editDone();
            // доп. шарики — отдельной позицией каталога (цену проверяет сервер)
            if (spareOpt && spareProduct)
              add({
                key: ["bonbon-balls", spareOpt.id, colors.spare].join(":"),
                slug: "bonbon-balls",
                name: spareProduct.name,
                price: spareOpt.price,
                details: [`Размер: ${spareOpt.label}`, `Цвет: ${colorById(colors.spare).name}`],
                image: spareProduct.image,
                art: spareProduct.art?.type === "table" ? { ...spareProduct.art, podiumColor: colors.spare, legColor: colors.spare } : spareProduct.art,
                ref: { kind: "product", slug: "bonbon-balls", option: spareOpt.id },
              });
          }}
        />
      </div>
    </div>
  );
}

/* ---------------- Sloyka Market ---------------- */

function MarketBuilder() {
  const { add } = useCart();
  const [editKey, editDone] = useEditKey("m");
  const [step, setStep] = useState("base");
  const [baseId, setBaseId] = useState(marketBases[0].id);
  // ярусы сверху вниз (заказчик, 04.11): [верхний ярус, …, ярус 1, приставной]; null — пусто
  // «нулевая» сборка при входе (заказчик, 30.11): только ножки, без подиумов
  const [slots, setSlots] = useState<(string | null)[]>(() => Array(marketBases[0].levels + 1).fill(null));
  const [slotColors, setSlotColors] = useState<string[]>(() => Array(4).fill("raspberry-yogurt"));
  const [active, setActive] = useState(0);
  // верх стойки: корона или диадема — либо одно, либо другое
  const [top, setTop] = useState<"none" | "crown" | "diadem">("none");
  const withCrown = top === "crown";
  // цвета (заказчик, 03.11): каждый подиум отдельно + ножки, логотип (Париж), корона
  const [color, setColor] = useState("raspberry-yogurt"); // ножки
  // корона: стойки с переходником — один цвет, шапка — 50/50 два цвета (заказчик, 03.11)
  // + табличка или крючки (deco) и рамка таблички (frame) — заказчик, 06.12
  const [extraColors, setExtraColors] = useState<Record<"logo" | "crown" | "cap1" | "cap2" | "deco" | "frame", string>>({ logo: "white", crown: "raspberry-yogurt", cap1: "raspberry-yogurt", cap2: "white", deco: "white", frame: "raspberry-yogurt" });
  // корона: табличка под логотип (3 вида) или 4 крючка
  const [crownKind, setCrownKind] = useState<CrownKind>("plate-1");
  const crownKindNow = crownKinds.find((k) => k.id === crownKind)!;
  const [paint, setPaint] = useState("legs");
  // метки деталей на картинке: включаются кнопкой, выключаются — чистый предпросмотр (заказчик, 07.12)
  const [showPins, setShowPins] = useState(false);
  // ножки Париж: логотип в подарок, можно без него — останется вырез под наклейку (заказчик, 03.11)
  const [giftLogo, setGiftLogo] = useState(true);
  // диадема: две вставки — слева и справа, каждая для пусетов или для цепочек (заказчик, 04.11)
  const [inserts, setInserts] = useState<{ l: DiademInsert; r: DiademInsert }>({ l: "pusety", r: "chains" });
  // цвет вставок диадемы — отдельно от подиума; null — как подиум (заказчик, 11.11)
  const [insColors, setInsColors] = useState<{ l: string | null; r: string | null }>({ l: null, r: null });
  const insertName = (id: DiademInsert) => diademInserts.find((x) => x.id === id)!.name;
  const insColor = (side: "l" | "r") => insColors[side] ?? slotColors[0] ?? color;

  const base = marketBases.find((b) => b.id === baseId)!;
  const levels = base.levels;
  const podiumNames = useMemo(() => Object.fromEntries(marketPodiums.map((p) => [p.id, p.name])), []);

  // смена ножек: оставляем верхние ярусы, лишнее убираем, несовместимое «слетает»
  const changeBase = (id: string) => {
    const lv = marketBases.find((b) => b.id === id)!.levels;
    let next: (string | null)[] = Array(lv + 1).fill(null);
    slots.slice(0, Math.min(lv, levels)).forEach((x, k) => (next[k] = x));
    next = next.map((x, k) => (x && slotReason(id, podiumNames, next, k, x) ? null : x));
    setBaseId(id);
    setSlots(next);
    setActive(0);
  };

  // ?s=… — сборка по ссылке «Поделиться»; ?preset=slug готовой стойки из каталога — открываем её в конструкторе
  useEffect(() => {
    const sh = sharedState();
    if (sh?.m === "m") {
      const b = marketBases.find((x) => x.id === sh.b);
      if (!b) return;
      const raw = Array.isArray(sh.s) ? sh.s : [];
      const sl = Array.from({ length: b.levels + 1 }, (_, k) => (typeof raw[k] === "string" && marketPodiums.some((p) => p.id === raw[k]) ? (raw[k] as string) : null));
      setBaseId(b.id);
      setSlots(sl);
      const sc = Array.isArray(sh.sc) ? sh.sc : [];
      setSlotColors(Array.from({ length: 4 }, (_, k) => okColor(sc[k], "raspberry-yogurt")));
      setTop(sh.tp === "crown" || sh.tp === "diadem" ? sh.tp : "none");
      setColor(okColor(sh.c, "raspberry-yogurt"));
      const ec = (sh.ec ?? {}) as Record<string, unknown>;
      setExtraColors({ logo: okColor(ec.logo, "white"), crown: okColor(ec.crown, "raspberry-yogurt"), cap1: okColor(ec.cap1, "raspberry-yogurt"), cap2: okColor(ec.cap2, "white"), deco: okColor(ec.deco, "white"), frame: okColor(ec.frame, "raspberry-yogurt") });
      if (crownKinds.some((k) => k.id === sh.ck)) setCrownKind(sh.ck as CrownKind);
      setGiftLogo(sh.gl !== false);
      const ins = (sh.in ?? {}) as Record<string, unknown>;
      const okIns = (v: unknown, d: DiademInsert) => (diademInserts.some((x) => x.id === v) ? (v as DiademInsert) : d);
      setInserts({ l: okIns(ins.l, "pusety"), r: okIns(ins.r, "chains") });
      const ic = (sh.ic ?? {}) as Record<string, unknown>;
      setInsColors({ l: ic.l ? okColor(ic.l, "white") : null, r: ic.r ? okColor(ic.r, "white") : null });
      setStep("podiums");
      return;
    }
    const p = productBySlug(new URLSearchParams(window.location.search).get("preset") ?? "");
    if (!p?.marketPreset) return;
    const b = marketBases.find((x) => x.id === p.marketPreset!.base)!;
    const sl = slotsFromPicked(p.marketPreset.podiums, b.levels);
    setBaseId(b.id);
    setSlots(sl);
    setTop(p.marketPreset.crown ? "crown" : sl[0] === "diadem" ? "diadem" : "none");
    setStep("podiums");
  }, []);

  const pick = (i: number, id: string | null) => {
    let next = [...slots];
    next[i] = id;
    if (id) next = pruneBelow(baseId, podiumNames, next, i);
    setSlots(next);
    // дальше — следующий пустой ярус ниже (в том числе тот, что только что «слетел»)
    const after = next.findIndex((x, k) => k > i && !x);
    if (id && after >= 0) setActive(after);
  };
  const chooseTop = (t: "none" | "crown" | "diadem") => {
    setTop(t);
    if (t === "diadem") pick(0, "diadem");
    else if (slots[0] === "diadem") pick(0, null);
  };

  const picked = pickedFromSlots(slots);
  // индекс в picked (снизу вверх) ↔ слот: для подписей и цветов
  const filled = slots.map((x, k) => (x ? k : -1)).filter((k) => k >= 0); // сверху вниз
  const slotLabel = (k: number) => (k === levels ? "Приставной" : `Ярус ${levels - k}${k === 0 ? " · верх" : ""}`);
  const gap = gapIn(slots);
  const problem =
    picked.length === 0
      ? "Выберите хотя бы один подиум"
      : gap >= 0
        ? `${slotLabel(gap)} пустой — выберите подиум или уберите те, что ниже`
        : validateStand(baseId, podiumNames, picked, withCrown);

  const lines: [string, number][] = useMemo(
    () => [
      [
        `Ножки ${base.name} · ${colorById(color).name}${base.id === "paris" && giftLogo ? `, подложка ${colorById(extraColors.logo).name}` : ""}${base.id === "paris" ? (giftLogo ? " · логотип в подарок (макет согласуем)" : " · без логотипа (вырез под наклейку)") : ""}`,
        base.price,
      ],
      ...(withCrown
        ? [
            [
              `${crown.name} · ${crownKindNow.name.toLowerCase()} (${colorById(extraColors.deco).name}${crownKindNow.frame ? `, рамка ${colorById(extraColors.frame).name}` : ""}) · стойки ${colorById(extraColors.crown).name}, навес ${colorById(extraColors.cap1).name} / ${colorById(extraColors.cap2).name}`,
              crown.price,
            ] as [string, number],
          ]
        : []),
      ...filled.map((k) => {
        const p = marketPodiums.find((x) => x.id === slots[k])!;
        const ins = p.id === "diadem" ? ` · вставки: слева ${insertName(inserts.l)} (${colorById(insColor("l")).name}), справа ${insertName(inserts.r)} (${colorById(insColor("r")).name})` : "";
        return [`${slotLabel(k)}: ${p.name} · ${colorById(slotColors[k] ?? color).name}${ins}`, p.price] as [string, number];
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, slots, withCrown, color, slotColors, extraColors, giftLogo, inserts, insColors, crownKind],
  );
  // что красим — по группам (заказчик, 07.12: в «полном фарше» длинный список путал покупателей)
  type Paint = { id: string; label: string; group: "Ножки" | "Ярусы" | "Корона" | "Диадема"; short: string; sub?: string; value: string };
  const paintable: Paint[] = [
    { id: "legs", label: `Ножки ${base.name}`, group: "Ножки", short: base.name, value: color },
    // Париж: подложка под логотип на наружной стороне передней ножки — только если выбран логотип
    ...(base.id === "paris" && giftLogo ? [{ id: "logo", label: "Ножки Париж: подложка", group: "Ножки" as const, short: "Подложка логотипа", value: extraColors.logo }] : []),
    // «все ярусы сразу» — одним нажатием, если ярусов больше одного
    ...(filled.length > 1 ? [{ id: "tiers", label: "Все ярусы сразу", group: "Ярусы" as const, short: "Все сразу", value: slotColors[filled[0]] ?? color }] : []),
    ...filled.map((k) => ({ id: `s${k}`, label: `${slotLabel(k)} — ${podiumNames[slots[k]!]}`, group: "Ярусы" as const, short: slotLabel(k), sub: podiumNames[slots[k]!], value: slotColors[k] ?? color })),
    ...(withCrown
      ? [
          { id: "crown", label: "Корона: стойки", group: "Корона" as const, short: "Стойки", value: extraColors.crown },
          { id: "cap1", label: "Корона: навес, ½ №1", group: "Корона" as const, short: "Навес, полоса 1", value: extraColors.cap1 },
          { id: "cap2", label: "Корона: навес, ½ №2", group: "Корона" as const, short: "Навес, полоса 2", value: extraColors.cap2 },
          { id: "deco", label: crownKind === "hooks" ? "Корона: крючки" : "Корона: табличка", group: "Корона" as const, short: crownKind === "hooks" ? "Крючки" : "Табличка", value: extraColors.deco },
          ...(crownKindNow.frame ? [{ id: "frame", label: "Корона: рамка таблички", group: "Корона" as const, short: "Рамка таблички", value: extraColors.frame }] : []),
        ]
      : []),
    ...(slots[0] === "diadem"
      ? [
          { id: "il", label: "Диадема: вставка слева", group: "Диадема" as const, short: "Вставка слева", value: insColor("l") },
          { id: "ir", label: "Диадема: вставка справа", group: "Диадема" as const, short: "Вставка справа", value: insColor("r") },
        ]
      : []),
  ];
  // метки прямо на картинке: нажал на деталь — выбрал её (шаг «Цвета», заказчик 07.12)
  const pinAt: Record<string, { layer: string; at: [number, number] }> = {
    legs: { layer: "legs-r", at: [0.78, 0.8] },
    logo: { layer: "logo-r", at: [0.5, 0.5] },
    // метки короны разнесены, чтобы не слипались: навес — по краям, стойка — внизу, рамка — на левом краю таблички
    crown: { layer: "crown-r", at: [0.5, 0.78] },
    cap1: { layer: "cap1", at: [0.4, 0.3] },
    cap2: { layer: "cap6", at: [0.55, 0.3] },
    deco: { layer: crownKind === "hooks" ? "hooks" : "plate", at: [0.55, 0.55] },
    frame: { layer: "frame", at: [0.03, 0.75] },
    il: { layer: "s0-l", at: [0.5, 0.25] },
    ir: { layer: "s0-r", at: [0.5, 0.25] },
  };
  const pinsOf = (): StandPin[] => paintable
    .filter((p) => p.id !== "tiers")
    .map((p) => ({ id: p.id, ...(pinAt[p.id] ?? { layer: p.id, at: [0.14, 0.55] as [number, number] }), label: p.label, color: p.value, active: p.id === paintNow.id }));
  const paintGroups = (["Ножки", "Ярусы", "Корона", "Диадема"] as const).map((g) => ({ g, items: paintable.filter((p) => p.group === g) })).filter((x) => x.items.length);
  const paintNow = paintable.find((x) => x.id === paint) ?? paintable[0];
  const setPaintColor = (c: string) => {
    const id = paintNow.id;
    if (id === "legs") setColor(c);
    else if (id === "tiers") setSlotColors((prev) => prev.map((x, k) => (slots[k] ? c : x)));
    else if (id === "il" || id === "ir") setInsColors((prev) => ({ ...prev, [id === "il" ? "l" : "r"]: c }));
    else if (id === "logo" || id === "crown" || id === "cap1" || id === "cap2" || id === "deco" || id === "frame") setExtraColors((prev) => ({ ...prev, [id]: c }));
    else setSlotColors((prev) => prev.map((x, k) => (`s${k}` === id ? c : x)));
  };
  const total = lines.reduce((s, [, p]) => s + p, 0);
  const pickedColors = [...filled].reverse().map((k) => slotColors[k] ?? color); // снизу вверх, как picked
  const share = packState({ m: "m", b: baseId, s: slots, sc: slotColors, tp: top, ck: crownKind, c: color, ec: extraColors, gl: giftLogo, in: inserts, ic: insColors });
  const code = ["M", base.id.slice(0, 3).toUpperCase(), picked.length, withCrown ? "C" : "0", [color, ...pickedColors].map(codeColor).join("")].join("-");

  const steps = [
    { id: "base", title: "Ножки", value: base.name },
    { id: "podiums", title: "Подиумы", value: `${picked.length} из ${levels + 1}` },
    { id: "color", title: "Цвета", value: new Set([color, ...pickedColors]).size > 1 ? "разные" : colorById(color).name },
  ];
  const order = steps.map((s) => s.id);
  const next = order[order.indexOf(step) + 1];
  const groups = Array.from(new Set(marketPodiums.map((p) => p.group)));
  const activeSlot = Math.min(active, levels);

  // ярусы: в панели списком; на телефоне ещё и строкой под закреплённой картинкой (заказчик, 05.12) —
  // чтобы, листая подиумы вниз, переключать ярус не возвращаясь наверх
  const tierList = (cls: string, short = false) => (
    <ol className={cls} aria-label="Ярусы сверху вниз">
      {slots.map((id, k) => (
        <li key={k} className={`${activeSlot === k ? "is-active" : ""} ${gap === k ? "is-gap" : ""}`}>
          <button type="button" className="tier-list__pick" onClick={() => setActive(k)} disabled={k === 0 && top === "diadem"} aria-pressed={activeSlot === k}>
            <span className="muted small">{short ? (k === levels ? "Приставной" : `Ярус ${levels - k}`) : slotLabel(k)}</span>
            <b>{id ? podiumNames[id] : k === levels ? (short ? "—" : "не обязательно") : "выбрать"}</b>
          </button>
          {id && !(k === 0 && top === "diadem") && (
            <button type="button" className="link-btn" onClick={() => pick(k, null)} aria-label={`Убрать ${podiumNames[id]}`}>
              ✕
            </button>
          )}
        </li>
      ))}
    </ol>
  );

  const standProps = {
    base: baseId,
    slots,
    inserts,
    colors: {
      legs: color,
      slots: slots.map((_, k) => slotColors[k] ?? color),
      logo: baseId === "paris" && giftLogo ? extraColors.logo : null, // подложка Парижа — только с логотипом, свой цвет
      crown: withCrown ? { post: extraColors.crown, cap1: extraColors.cap1, cap2: extraColors.cap2, kind: crownKind, deco: extraColors.deco, frame: extraColors.frame } : null,
      diadem: slots[0] === "diadem" ? { l: insColor("l"), r: insColor("r") } : null,
    },
  };
  // общие габариты собранного стенда (заказчик, 20.12)
  const sizeText = fmtSize(standSize({ base: baseId, slots, crown: withCrown ? crownKind : null, inserts: slots[0] === "diadem" ? inserts : undefined }));

  return (
    <div className="cfg__layout">
      <div className={`cfg__stage-wrap ${step === "podiums" ? "has-tiers" : ""} ${step === "color" ? "is-paint" : ""}`}>
        <div className="cfg__stage bg-stripes-sage">
          <div className="cfg__stack cfg__stack--market" key={baseId}>
            <StandView
              label={`Стенд ${base.name}`}
              pins={step === "color" && showPins ? pinsOf() : undefined}
              onPin={(id) => setPaint(id)}
              {...standProps}
            />
          </div>
          <span className="cfg__height">{picked.length ? `${picked.length} ${picked.length === 1 ? "подиум" : picked.length < 5 ? "подиума" : "подиумов"}` : "без подиумов"}</span>
          {step !== "color" && (
            <Fullscreen bg="bg-stripes-sage" caption={`Стенд ${base.name} · ≈ ${sizeText}`}>
              <StandView label={`Стенд ${base.name}`} {...standProps} />
            </Fullscreen>
          )}
          {step === "color" && (
            <button type="button" className={`cfg__pins-toggle ${showPins ? "is-on" : ""}`} aria-pressed={showPins} onClick={() => setShowPins((v) => !v)}>
              {showPins ? "Готово" : "Красить по картинке"}
            </button>
          )}
        </div>
        <p className="cfg__name">Стенд {base.name}</p>
        <p className="cfg__size">
          Габариты (Ш × Г × В): <b>≈ {sizeText}</b>
        </p>
        {step === "podiums" && tierList("tier-strip", true)}
      </div>

      <div className="cfg__panel">
        <Steps
          steps={steps}
          active={step}
          onChange={setStep}
          onReset={() => {
            // ножки оставляем, всё остальное — с нуля
            setSlots(Array(levels + 1).fill(null));
            setTop("none");
            setActive(0);
            setSlotColors(Array(4).fill("raspberry-yogurt"));
            setColor("raspberry-yogurt");
            setExtraColors({ logo: "white", crown: "raspberry-yogurt", cap1: "raspberry-yogurt", cap2: "white", deco: "white", frame: "raspberry-yogurt" });
            setCrownKind("plate-1");
            setGiftLogo(true);
            setInserts({ l: "pusety", r: "chains" });
            setInsColors({ l: null, r: null });
            setPaint("legs");
            setStep("base");
            window.history.replaceState(null, "", window.location.pathname + "?line=market");
          }}
        />
        <div className="cfg__body">
          {step === "base" && (
            <>
              <div className="cfg-grid">
                {marketBases.map((b) => (
                  <Card key={b.id} active={baseId === b.id} onClick={() => changeBase(b.id)} title={b.name} sub={`${b.levels} уровня · ${b.specs.slice(0, 2).join(" · ")}`} price={b.price} art={<StandView base={b.id} slots={[]} colors={{ legs: color, slots: [], logo: b.id === "paris" ? color : null }} className="cfg-stand-thumb" />} />
                ))}
              </div>
              {baseId === "paris" && (
                <label className="check" style={{ marginTop: 14 }}>
                  <input type="checkbox" checked={giftLogo} onChange={(e) => setGiftLogo(e.target.checked)} />
                  <span>
                    Ваш логотип на ножках — в подарок <small className="muted">(без него останется вырез под наклейку, цена та же)</small>
                  </span>
                </label>
              )}
              {baseId === "paris" && giftLogo && (
                <p className="muted small logo-note">
                  Файл логотипа пришлите после оформления в{" "}
                  <a href={site.telegram} target="_blank" rel="noreferrer">Telegram</a> или{" "}
                  <a href={site.instagram} target="_blank" rel="noreferrer">Instagram</a> с номером заказа. Перед изготовлением согласуем макет. <Link href="/logo">Памятка по логотипу</Link>
                </p>
              )}
            </>
          )}

          {step === "podiums" && (
            <>
              <p className="muted small">Собираем сверху вниз: сначала верх стойки, потом ярусы. Несовместимые подиумы серые — рядом написано почему.</p>
              <div className="top-pick" role="radiogroup" aria-label="Верх стойки">
                {(
                  [
                    ["none", "Без короны", 0],
                    ["crown", "Корона", crown.price],
                    ["diadem", "Диадема", marketPodiums.find((p) => p.id === "diadem")!.price],
                  ] as const
                ).map(([id, title, price]) => (
                  <button key={id} type="button" role="radio" aria-checked={top === id} className={`size ${top === id ? "is-active" : ""}`} onClick={() => chooseTop(id)}>
                    {title}
                    <small>{price ? `+${formatPrice(price)}` : "—"}</small>
                  </button>
                ))}
              </div>

              {withCrown && (
                <div className="diadem-pick">
                  <p className="buy__label">Корона: под навесом табличка для логотипа или крючки</p>
                  <div className="diadem-pick__row" role="radiogroup" aria-label="Вид короны">
                    {crownKinds.map((k) => (
                      <button key={k.id} type="button" role="radio" aria-checked={crownKind === k.id} className={`size ${crownKind === k.id ? "is-active" : ""}`} onClick={() => setCrownKind(k.id)}>
                        {k.name}
                      </button>
                    ))}
                  </div>
                  {crownKind !== "hooks" && <p className="muted small">Логотип на табличку нанесём по вашему макету — пришлите его после оформления.</p>}
                </div>
              )}

              {tierList("tier-list tier-list--slots")}
              {problem && picked.length > 0 && <p className="error">{problem}</p>}
              {slots[0] === "diadem" && (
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

              {!(activeSlot === 0 && top === "diadem") && (
                <>
                  <p className="buy__label">{slotLabel(activeSlot)}: выберите подиум</p>
                  {groups
                    .filter((g) => g !== "Диадема")
                    .map((g) => (
                      <div key={g} className="podium-group">
                        <p className="podium-group__title">{g}</p>
                        <div className="cfg-grid">
                          {marketPodiums
                            .filter((p) => p.group === g)
                            .map((p) => {
                              const why = slotReason(baseId, podiumNames, slots, activeSlot, p.id);
                              return (
                                <Card
                                  key={p.id}
                                  active={slots[activeSlot] === p.id}
                                  disabled={!!why}
                                  onClick={() => pick(activeSlot, p.id)}
                                  title={p.name}
                                  sub={why ?? p.specs[0]}
                                  price={p.price}
                                  art={<Thumb layers={[{ src: srSrc(`podium-${p.id}`), color: slotColors[activeSlot] ?? color }]} />}
                                />
                              );
                            })}
                        </div>
                      </div>
                    ))}
                </>
              )}
            </>
          )}

          {step === "color" && (
            <>
              {paintGroups.map(({ g, items }) => (
                <div key={g} className="paint-group">
                  <p className="paint-group__title">{g}</p>
                  <div className="cfg-parts cfg-parts--row" role="tablist" aria-label={`Что красим: ${g.toLowerCase()}`}>
                    {items.map((p) => (
                      <button key={p.id} type="button" role="tab" aria-label={p.label} aria-selected={paintNow.id === p.id} className={paintNow.id === p.id ? "is-active" : ""} onClick={() => setPaint(p.id)}>
                        <i style={{ background: colorById(p.value).hex }} />
                        {p.short}
                        <small>{p.sub ? `${p.sub} · ` : ""}{colorById(p.value).name}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <p className="paint-now">
                Красим: <b>{paintNow.label}</b>
              </p>
              <ColorGrid value={paintNow.value} onChange={setPaintColor} />
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setSlotColors((prev) => prev.map(() => color));
                  setExtraColors((prev) => ({ ...prev, logo: color, crown: color, cap1: color, cap2: color, frame: color }));
                }}
              >
                Сделать подиумы и корону в цвет ножек
              </button>
            </>
          )}
        </div>

        <Bar
          editing={!!editKey}
          blocked={problem}
          total={total}
          code={code}
          share={share}
          lines={lines}
          nextLabel={next ? steps.find((s) => s.id === next)!.title : undefined}
          onNext={next ? () => setStep(next) : undefined}
          onAdd={() => {
            add({
              key: `market:${baseId}:${slots.map((id, k) => (id ? `${id}.${slotColors[k] ?? color}` : "_")).join("+")}:${slots[0] === "diadem" ? `${inserts.l}.${insColor("l")}.${inserts.r}.${insColor("r")}` : ""}:${withCrown ? crownKind : false}:${color}:${Object.values(extraColors).join(".")}:${baseId === "paris" && !giftLogo ? "nologo" : ""}`,
              name: `Стенд ${base.name}`,
              price: total,
              details: [...lines.map(([n]) => n), `Код сборки: ${code}`],
              image: `/products/base-${baseId}.webp`,
              view: {
                kind: "market",
                base: baseId,
                slots,
                inserts,
                colors: {
                  legs: color,
                  slots: slots.map((_, k) => slotColors[k] ?? color),
                  logo: baseId === "paris" && giftLogo ? extraColors.logo : null,
                  crown: withCrown ? { post: extraColors.crown, cap1: extraColors.cap1, cap2: extraColors.cap2, kind: crownKind, deco: extraColors.deco, frame: extraColors.frame } : null,
                  diadem: slots[0] === "diadem" ? { l: insColor("l"), r: insColor("r") } : null,
                },
              },
              art: { type: "stand", levels, colors: pickedColors.slice(-levels), crown: withCrown },
              ref: { kind: "market", base: baseId, podiums: picked, crown: withCrown },
              edit: `/constructor?s=${share}`,
            }, undefined, editKey);
            editDone();
          }}
        />
      </div>
    </div>
  );
}
