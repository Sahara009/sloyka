"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Загрузка STL / 3MF для модели клуба (по одному файлу за запрос, можно выбрать несколько) */
export function ClubFileUploader({ modelId }: { modelId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const errors: string[] = [];
    let done = 0;
    for (const file of Array.from(files)) {
      setStatus(`Загружаю ${file.name} (${done + 1} из ${files.length})…`);
      try {
        const fd = new FormData();
        fd.set("model", modelId);
        fd.set("file", file, file.name);
        const res = await fetch("/api/admin/club/files", { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error ?? (res.status === 413 ? "файл слишком большой для сервера (nginx)" : `ошибка ${res.status}`));
        done++;
      } catch (e) {
        errors.push(`${file.name}: ${e instanceof Error ? e.message : "не загрузился"}`);
      }
    }
    setBusy(false);
    setStatus(errors.length ? `Загружено ${done} из ${files.length}. ${errors.join("; ")}` : `Загружено: ${done}`);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="admin-upload">
      <input ref={input} type="file" accept=".stl,.3mf" multiple hidden onChange={(e) => upload(e.target.files)} />
      <button type="button" className="btn btn--sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Загружаю…" : "Загрузить STL / 3MF"}
      </button>
      {status && <span className="muted small">{status}</span>}
    </div>
  );
}
