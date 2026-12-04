"use client";

import { useState } from "react";

/** Ссылка для покупателя + «Скопировать» */
export function ShareLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="admin-inline">
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Ссылка на фото" />
      <button
        type="button"
        className="btn btn--sm btn--ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {}
        }}
      >
        {copied ? "Скопировано" : "Скопировать"}
      </button>
    </span>
  );
}
