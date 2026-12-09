"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/**
 * Кнопка отправки формы админки (09.12): пока сервер сохраняет — неактивна и пишет «Сохраняю…»,
 * чтобы не нажимать по десять раз.
 */
export function SubmitButton({ children, pendingText = "Сохраняю…", className = "btn btn--sm" }: { children: ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
