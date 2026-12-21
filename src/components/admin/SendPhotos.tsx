"use client";

import { useEffect, useState } from "react";

type Props = {
  url: string;
  text: string;
  /** фото заказа — для «Отправить фото» с телефона */
  photos: string[];
  /** ссылка в WhatsApp (номер + готовый текст) */
  whatsapp: string;
  /** ник покупателя в Telegram, если он его указал */
  tgNick: string | null;
};

/**
 * Отправка фото перед отправкой покупателю (21.12: t.me/share на телефоне открывал веб-страницу Telegram, а не приложение).
 * • «Отправить фото…» — системное меню «Поделиться» телефона: сами фото + текст со ссылкой, выбираете Telegram/WhatsApp и чат.
 * • Telegram — сразу приложение: с ником покупателя — его чат (текст со ссылкой уже скопирован, вставить), без ника — выбор чата.
 * • WhatsApp — чат по номеру с готовым текстом.
 */
export function SendPhotos({ url, text, photos, whatsapp, tgNick }: Props) {
  const message = `${text}\n${url}`;
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const probe = new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" });
      setCanShareFiles(!!navigator.canShare?.({ files: [probe] }));
    } catch {}
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      return true;
    } catch {
      return false;
    }
  };

  const sharePhotos = async () => {
    setBusy(true);
    setNote("");
    try {
      const files = await Promise.all(
        photos.map(async (src, i) => {
          const blob = await (await fetch(src)).blob();
          const ext = blob.type.split("/")[1] || "jpg";
          return new File([blob], `sloyka-${i + 1}.${ext}`, { type: blob.type || "image/jpeg" });
        }),
      );
      // часть приложений при отправке файлов теряет текст — кладём его ещё и в буфер обмена
      const copied = await copy();
      await navigator.share({ files, text: message });
      if (copied) setNote("Текст со ссылкой скопирован — если мессенджер его не подставил, вставьте в чат.");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setNote("Не получилось открыть «Поделиться». Отправьте ссылку кнопками ниже.");
    } finally {
      setBusy(false);
    }
  };

  const telegram = async () => {
    const copied = await copy();
    if (tgNick) {
      // написать конкретному человеку с готовым текстом Telegram не даёт — открываем его чат, текст в буфере
      window.location.href = `tg://resolve?domain=${encodeURIComponent(tgNick)}`;
      setNote(copied ? `Открыли чат @${tgNick}. Текст со ссылкой скопирован — вставьте и отправьте.` : `Открыли чат @${tgNick}.`);
    } else {
      // tg:// — сразу приложение с выбором чата; если приложения нет (компьютер без Telegram) — веб-версия
      const started = Date.now();
      window.location.href = `tg://msg_url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
      setTimeout(() => {
        if (document.visibilityState === "visible" && Date.now() - started < 2500)
          window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, "_blank", "noreferrer");
      }, 1500);
      setNote("Выберите чат покупателя в Telegram.");
    }
  };

  return (
    <div className="admin-send">
      <span className="admin-inline">
        {canShareFiles && (
          <button type="button" className="btn btn--sm" onClick={sharePhotos} disabled={busy}>
            {busy ? "Готовлю фото…" : "Отправить фото…"}
          </button>
        )}
        <button type="button" className="btn btn--sm" onClick={telegram}>
          {tgNick ? `Telegram @${tgNick}` : "Отправить в Telegram"}
        </button>
        <a className="btn btn--sm" href={whatsapp} target="_blank" rel="noreferrer">
          Отправить в WhatsApp
        </a>
      </span>
      {note && (
        <p className="admin-note" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
