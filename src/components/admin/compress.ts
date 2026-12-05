"use client";

/**
 * Сжатие фото прямо в браузере (телефоне), до загрузки: фото с камеры весит 3–10 МБ, а на сервер уходит 0,2–0,9 МБ.
 * Уменьшаем длинную сторону до maxSide и подбираем качество, пока файл не станет меньше maxBytes.
 * WebP, а где браузер его не умеет (старый Safari) — JPEG.
 */
export async function compressImage(file: File, maxSide: number, maxBytes: number): Promise<{ blob: Blob; w: number; h: number }> {
  // поворот по EXIF современные браузеры применяют сами
  const bmp = await decode(file);
  let side = maxSide;
  for (let attempt = 0; attempt < 6; attempt++) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // прозрачный PNG → белый фон
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage("img" in bmp ? bmp.img : bmp, 0, 0, w, h);
    for (const q of [0.86, 0.78, 0.7, 0.6]) {
      let blob = await toBlob(canvas, "image/webp", q);
      if (blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q);
      if (blob.size <= maxBytes) {
        bmp.close();
        return { blob, w, h };
      }
    }
    side = Math.round(side * 0.8);
  }
  bmp.close();
  throw new Error("Не получилось сжать фото");
}

/** Открыть картинку. Если createImageBitmap не справился (старый Safari) — через обычный <img> */
async function decode(file: File): Promise<ImageBitmap | { width: number; height: number; img: HTMLImageElement; close(): void }> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight, img, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      // чаще всего HEIC с iPhone на компьютере: Chrome и Windows его не открывают
      throw new Error("браузер не может открыть этот формат — сохраните фото как JPG или загрузите с телефона");
    }
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Браузер не смог сжать фото"))), type, q));
