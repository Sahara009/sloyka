"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { compressImage } from "./compress";

type Props = {
  /** product — фото товара (до 1600 px), order — фото заказа перед отправкой (~300 КБ) */
  kind: "product" | "order" | "club";
  /** slug товара или id заказа */
  target: string;
  label?: string;
};

const limits = { product: { side: 1600, bytes: 900_000 }, order: { side: 1600, bytes: 300_000 }, club: { side: 1600, bytes: 900_000 } };

/** Кнопка «Загрузить фото»: можно выбрать несколько; на телефоне — снять камерой или взять из галереи */
export function PhotoUploader({ kind, target, label = "Загрузить фото" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let done = 0;
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      setStatus(`Сжимаю и загружаю ${done + 1} из ${files.length}…`);
      try {
        const { blob, w, h } = await compressImage(file, limits[kind].side, limits[kind].bytes);
        const fd = new FormData();
        fd.set("kind", kind);
        fd.set("target", target);
        fd.set("w", String(w));
        fd.set("h", String(h));
        fd.set("file", blob, "photo");
        const res = await fetch("/api/admin/photos", { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error ?? `Ошибка ${res.status}`);
        done++;
      } catch (e) {
        errors.push(`${file.name}: ${e instanceof Error ? e.message : "не загрузилось"}`);
      }
    }
    setBusy(false);
    setStatus(errors.length ? `Загружено ${done} из ${files.length}. ${errors.join("; ")}` : `Загружено: ${done}`);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="admin-upload">
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      <button type="button" className="btn btn--sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Загружаю…" : label}
      </button>
      {status && <span className="muted small">{status}</span>}
    </div>
  );
}
