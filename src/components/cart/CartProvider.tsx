"use client";

import type { ItemAttrs } from "@/data/auto-promos";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Art } from "@/data/products";
import type { ItemRef } from "@/lib/pricing";
import type { StandSceneInput } from "@/data/stand-renders";
import type { HomeView } from "@/components/constructor/HomeStack";

/** Как нарисовать позицию в корзине в выбранных цветах (заказчик, 07.12): сборка стойки, столик или слои товара */
export type CartView =
  | ({ kind: "market" } & StandSceneInput)
  | ({ kind: "home" } & HomeView)
  | { kind: "layers"; layers: { src: string; color: string }[] };

export type CartItem = {
  /** Уникальный ключ позиции: товар + выбранные опции */
  key: string;
  name: string;
  price: number;
  qty: number;
  details?: string[];
  art?: Art;
  /** Что это за товар — по этому сервер пересчитывает цену */
  ref?: ItemRef;
  /** Фото товара (без фона) */
  image?: string;
  /** Картинка в выбранных цветах — если есть, показываем её вместо фото */
  view?: CartView;
  slug?: string;
  /** Где эту позицию можно изменить: товар или конструктор с её настройками (/catalog/…?s=…, /constructor?s=…) */
  edit?: string;
  /** цвета и вариант — для автоакций (две стойки Париж → Па-Париж и т. п.) */
  attrs?: ItemAttrs;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  total: number;
  /** replaceKey — сохранить изменения на место этой позиции (кнопка «Изменить» в корзине) */
  add: (item: Omit<CartItem, "qty">, qty?: number, replaceKey?: string | null) => void;
  /** Корзина по ссылке «Поделиться»: заменить свою или добавить к ней */
  load: (items: CartItem[], mode: "replace" | "merge") => void;
  /** Корзина уже прочитана из браузера */
  ready: boolean;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  /** Боковая корзина (дровер) */
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
const STORAGE_KEY = "sloyka_cart";

/**
 * Корзина хранится в localStorage браузера (это «необходимая» функция сайта,
 * согласия на аналитические cookie для неё не требуется).
 * Когда появится бэкенд — заказ уходит на /api/orders.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {
      /* пустая корзина */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* приватный режим — корзина живёт до перезагрузки */
    }
  }, [items, loaded]);

  const add = useCallback<CartCtx["add"]>((item, qtyArg, replaceKey) => {
    setItems((prev) => {
      const old = replaceKey ? prev.find((i) => i.key === replaceKey) : undefined;
      if (old) {
        // правка позиции: на её место, количество — как было (или выбранное на странице товара)
        const qty = qtyArg ?? old.qty;
        const rest = prev.filter((i) => i.key !== old.key);
        if (rest.some((i) => i.key === item.key)) return rest.map((i) => (i.key === item.key ? { ...i, ...item, qty: i.qty + qty } : i));
        return prev.map((i) => (i.key === old.key ? { ...item, qty } : i));
      }
      const qty = qtyArg ?? 1;
      const found = prev.find((i) => i.key === item.key);
      if (found) return prev.map((i) => (i.key === item.key ? { ...i, qty: i.qty + qty } : i));
      return [...prev, { ...item, qty }];
    });
    // после добавления показываем корзину сбоку
    setDrawerOpen(true);
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setItems((prev) => (qty <= 0 ? prev.filter((i) => i.key !== key) : prev.map((i) => (i.key === key ? { ...i, qty } : i))));
  }, []);

  const load = useCallback<CartCtx["load"]>((incoming, mode) => {
    setItems((prev) => {
      if (mode === "replace") return incoming;
      const next = [...prev];
      for (const it of incoming) {
        const k = next.findIndex((i) => i.key === it.key);
        if (k >= 0) next[k] = { ...next[k], qty: next[k].qty + it.qty };
        else next.push(it);
      }
      return next;
    });
  }, []);

  const remove = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      total: items.reduce((s, i) => s + i.qty * i.price, 0),
      add,
      load,
      ready: loaded,
      setQty,
      remove,
      clear,
      drawerOpen,
      openDrawer,
      closeDrawer,
    }),
    [items, add, load, loaded, setQty, remove, clear, drawerOpen, openDrawer, closeDrawer],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart должен использоваться внутри CartProvider");
  return ctx;
}
