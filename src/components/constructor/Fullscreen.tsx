"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Предпросмотр сборки на весь экран (заказчик, 20.12 — для телефона): кнопка в углу превью
 * открывает картинку крупно, закрыть — ✕, тап по фону или Esc.
 */
export function Fullscreen({ children, caption, bg }: { children: ReactNode; caption?: string; bg: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <>
      <button type="button" className="cfg__zoom" onClick={() => setOpen(true)} aria-label="Открыть на весь экран" title="На весь экран">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div className={`cfg-full ${bg}`} role="dialog" aria-modal="true" aria-label="Предпросмотр сборки" onClick={() => setOpen(false)}>
            <button type="button" className="cfg-full__close" onClick={() => setOpen(false)} aria-label="Закрыть">
              ✕
            </button>
            <div className="cfg-full__art" onClick={(e) => e.stopPropagation()}>
              {children}
            </div>
            {caption && <p className="cfg-full__caption">{caption}</p>}
          </div>,
          document.body,
        )}
    </>
  );
}
