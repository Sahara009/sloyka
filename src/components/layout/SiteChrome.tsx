"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Шапка, подвал, корзина и баннеры — только на публичном сайте.
 * В админке (/admin) их нет: там своё меню. В клубе (/club) — свои шапка и подвал.
 */
export function SiteChrome({ header, footer, extras, children }: { header: ReactNode; footer: ReactNode; extras: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return <>{children}</>;
  // SLOYKA CLUB — свой интерфейс (src/app/club/layout.tsx)
  if (pathname === "/club" || pathname?.startsWith("/club/")) return <>{children}</>;
  return (
    <>
      {header}
      <main>{children}</main>
      {footer}
      {extras}
    </>
  );
}
