/*
 * Фото моделей клуба: порядок и пометка «комбинация».
 * Адрес с «#set» в конце — фото, где модель стоит вместе с другими моделями:
 * на сайте над ним подпись «Вариант сборки с другими моделями» (Сергей, 19.12). Браузер «#…» при загрузке не учитывает.
 */
export const SET_MARK = "#set";
export const isSetPhoto = (src: string) => src.endsWith(SET_MARK);
export const plainSrc = (src: string) => src.split("#")[0];

/** Сдвинуть фото на одну позицию: dir = -1 влево (ближе к главному), +1 вправо */
export function moveImage(list: string[], src: string, dir: -1 | 1): string[] {
  const i = list.indexOf(src), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Включить/выключить пометку «комбинация» у фото (порядок не меняется) */
export function toggleSet(list: string[], src: string): string[] {
  return list.map((s) => (s === src ? (isSetPhoto(s) ? plainSrc(s) : plainSrc(s) + SET_MARK) : s));
}

/** Сделать фото главным (первым) */
export const makeMain = (list: string[], src: string) => (list.includes(src) ? [src, ...list.filter((s) => s !== src)] : list);
