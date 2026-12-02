/*
 * Кадр фото для карточек: [левый край, верхний край, сторона квадрата] — в долях ширины фото.
 * Кадр может быть больше фото (уменьшили) — тогда по краям размытый фон из того же фото.
 * Для неквадратной рамки (например, арка 4:5) центр и масштаб те же, меняется только ширина окна.
 */
export type Frame = [number, number, number];

/** Обычная обрезка по центру — если кадр не задан */
export function autoFrame([w, h]: [number, number]): Frame {
  const r = h / w;
  const s = Math.min(1, r);
  return [(1 - s) / 2, (r - s) / 2, s];
}

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));

/** Положение фото внутри рамки с соотношением сторон aspect (ширина / высота) */
export function frameLayout([w, h]: [number, number], f: Frame, aspect = 1) {
  const r = h / w;
  const [l, t, s] = f;
  const rh = aspect <= 1 ? s : s / aspect;
  const rw = rh * aspect;
  // кадр внутри фото — не даём вылезти за край; кадр больше фото — фото не уезжает из рамки
  const cx = clamp(l + s / 2, rw / 2, 1 - rw / 2);
  const cy = clamp(t + s / 2, rh / 2, r - rh / 2);
  const left = cx - rw / 2;
  const top = cy - rh / 2;
  return {
    style: { width: `${100 / rw}%`, left: `${(-left / rw) * 100}%`, top: `${(-top / rh) * 100}%` },
    zoomedOut: rw > 1.002 || rh > r + 0.002,
  };
}

/** Кадр с поправкой на края фото (для квадратной рамки) — чтобы рамка в редакторе показывала то, что будет на сайте */
export function normalizeFrame(size: [number, number], f: Frame): Frame {
  const r = size[1] / size[0];
  const s = f[2];
  const cx = clamp(f[0] + s / 2, s / 2, 1 - s / 2);
  const cy = clamp(f[1] + s / 2, s / 2, r - s / 2);
  return [cx - s / 2, cy - s / 2, s];
}
