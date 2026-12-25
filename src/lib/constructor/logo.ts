/**
 * Конструктор логотипов — ядро (прототип 22.12 на табличке Леона).
 * Картинка → поле яркости → контуры (marching squares) → тела для печати → STL / 3MF.
 * Всё в миллиметрах, работает и в браузере, и на сервере (без DOM).
 */
import earcut from "earcut";

export type Pt = [number, number];
export type Loop = Pt[];
/** Картинка как поле 0..1, где 1 — логотип */
export type Field = { width: number; height: number; data: Float32Array };

/** Деталь, на которую наносим: пока только круглая плоская табличка */
export type Plate = { id: string; title: string; shape: "circle"; radius: number; thickness: number };
export const PLATES: Plate[] = [{ id: "leon", title: "Леон — табличка ⌀115", shape: "circle", radius: 57.45, thickness: 2.5 }];

export type Placement = {
  /** ширина логотипа, мм */
  width: number;
  /** центр логотипа относительно центра таблички, мм */
  x: number;
  y: number;
  /** поворот, градусы */
  rotate: number;
};

export type Mode =
  /** логотип выпуклый поверх таблички */
  | { kind: "relief"; height: number }
  /** логотип вровень с табличкой, верхние слои другим цветом (для AMS) */
  | { kind: "inlay"; depth: number };

export type Body = { name: string; color: string; triangles: Float32Array };

/* ───────────── картинка → поле ───────────── */

/**
 * RGBA → поле. Что считать логотипом:
 * dark — тёмное на светлом (чёрный логотип на белом), light — светлое на тёмном,
 * alpha — всё непрозрачное (PNG/SVG с прозрачным фоном, любые цвета).
 */
export type Source = "dark" | "light" | "alpha";
export function fieldFromRGBA(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, opts: { threshold?: number; source?: Source } = {}): Field {
  const th = opts.threshold ?? 0.5, src = opts.source ?? "dark";
  const data = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const lum = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    const v = src === "alpha" ? a : (src === "light" ? lum : 1 - lum) * a;
    // мягкий порог: сохраняем сглаживание краёв, чтобы контур шёл ровно
    data[i] = Math.min(1, Math.max(0, (v - th) * 4 + 0.5));
  }
  return { width, height, data };
}

const sample = (f: Field, u: number, v: number) => {
  // u, v — в пикселях; снаружи картинки — 0
  if (u < 0 || v < 0 || u > f.width - 1 || v > f.height - 1) return 0;
  const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(x0 + 1, f.width - 1), y1 = Math.min(y0 + 1, f.height - 1);
  const fx = u - x0, fy = v - y0, d = f.data, w = f.width;
  return (d[y0 * w + x0] * (1 - fx) + d[y0 * w + x1] * fx) * (1 - fy) + (d[y1 * w + x0] * (1 - fx) + d[y1 * w + x1] * fx) * fy;
};

/* ───────────── поле → контуры ───────────── */

/**
 * Среднее значение поля по квадрату со стороной 2r пикселей вокруг (u, v) — через таблицу накопленных сумм.
 * Фильтр плавно зависит от размера логотипа, поэтому тонкие линии при масштабировании не «мигают».
 */
const satCache = new WeakMap<Field, Float64Array>();
function sat(f: Field): Float64Array {
  let S = satCache.get(f);
  if (S) return S;
  const W = f.width + 1;
  S = new Float64Array(W * (f.height + 1));
  for (let y = 0; y < f.height; y++) {
    let row = 0;
    for (let x = 0; x < f.width; x++) {
      row += f.data[y * f.width + x];
      S[(y + 1) * W + x + 1] = S[y * W + x + 1] + row;
    }
  }
  satCache.set(f, S);
  return S;
}
function boxAvg(f: Field, S: Float64Array, u: number, v: number, r: number) {
  const W = f.width + 1;
  // S в точке (x, y) — сумма пикселей левее x и выше y; между узлами — билинейно, за краем — как на краю
  const at = (x: number, y: number) => {
    x = Math.min(Math.max(x, 0), f.width);
    y = Math.min(Math.max(y, 0), f.height);
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, f.width), y1 = Math.min(y0 + 1, f.height), fx = x - x0, fy = y - y0;
    return (S[y0 * W + x0] * (1 - fx) + S[y0 * W + x1] * fx) * (1 - fy) + (S[y1 * W + x0] * (1 - fx) + S[y1 * W + x1] * fx) * fy;
  };
  // пиксель k занимает [k, k+1); центр пикселя — k + 0.5
  const cu = u + 0.5, cv = v + 0.5;
  return (at(cu + r, cv + r) - at(cu - r, cv + r) - at(cu + r, cv - r) + at(cu - r, cv - r)) / (4 * r * r);
}

/** Что делать с деталями тоньше сопла: подсветить (оставить как есть), убрать, утолщить до минимума */
export type ThinMode = "show" | "remove" | "thicken";
export type TraceResult = {
  loops: Loop[];
  /** маска тонких деталей на сетке (1 = тоньше минимума) — для подсветки красным */
  thin: { n: number; origin: number; step: number; mask: Uint8Array };
  /** площадь тонких деталей, мм² */
  thinArea: number;
};

/** Эрозия/дилатация бинарной маски «восьмиугольником» радиуса k клеток (чередуем квадрат и крест) */
function morph(src: Uint8Array, n: number, k: number, grow: boolean): Uint8Array {
  let a = src;
  for (let pass = 0; pass < k; pass++) {
    const square = pass % 2 === 0, b = new Uint8Array(a.length);
    for (let j = 1; j < n - 1; j++)
      for (let i = 1; i < n - 1; i++) {
        const c = j * n + i;
        let v = a[c];
        const nb = square
          ? [c - 1, c + 1, c - n, c + n, c - n - 1, c - n + 1, c + n - 1, c + n + 1]
          : [c - 1, c + 1, c - n, c + n];
        for (const q of nb) v = grow ? v | a[q] : v & a[q];
        b[c] = v;
      }
    a = b;
  }
  return a;
}

/**
 * Контуры логотипа на табличке, мм. Сетка с шагом step; логотип обрезается отступом margin от края таблички.
 * 25.12: детали тоньше minWidth (сопло 0,4) находим «открытием» маски; их можно подсветить, убрать или утолщить —
 * иначе такие линии при смене размера то сливаются, то пропадают.
 */
export function traceLogoEx(
  f: Field,
  plate: Plate,
  p: Placement,
  opts: { step?: number; margin?: number; simplify?: number; minArea?: number; minWidth?: number; thin?: ThinMode } = {},
): TraceResult {
  const step = opts.step ?? 0.1, margin = opts.margin ?? 2, tol = opts.simplify ?? 0.03, minArea = opts.minArea ?? 0.2;
  const minWidth = opts.minWidth ?? 0.4, mode = opts.thin ?? "show";
  const scale = f.width / p.width; // пикселей на мм
  // каждую клетку сетки берём как среднее по её площади в картинке (не одной точкой)
  const S = sat(f), r = Math.max(0.5, (scale * step) / 2);
  const hMm = f.height / scale;
  const a = (-p.rotate * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const R = plate.radius - margin;
  const n = Math.ceil((plate.radius * 2) / step) + 3;
  const o = -plate.radius - step;
  const g = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const X = o + i * step, Y = o + j * step;
      if (X * X + Y * Y > R * R) continue;
      const dx = X - p.x, dy = Y - p.y;
      const lx = dx * ca - dy * sa, ly = dx * sa + dy * ca;
      const u = (lx + p.width / 2) * scale, v = (hMm / 2 - ly) * scale;
      g[j * n + i] = boxAvg(f, S, u, v, r);
    }
  // тонкие детали: то, что не переживает эрозию + дилатацию на половину минимальной толщины
  const k = Math.max(1, Math.round(minWidth / 2 / step));
  const B = new Uint8Array(n * n);
  for (let c = 0; c < g.length; c++) B[c] = g[c] > 0.5 ? 1 : 0;
  const opened = morph(morph(B, n, k, false), n, k, true);
  const thin = new Uint8Array(n * n);
  let thinCells = 0;
  for (let c = 0; c < B.length; c++) if (B[c] && !opened[c]) (thin[c] = 1), thinCells++;
  if (mode === "remove") {
    for (let c = 0; c < g.length; c++) if (thin[c]) g[c] = 0;
  } else if (mode === "thicken") {
    const grown = morph(thin, n, k, true);
    for (let c = 0; c < g.length; c++) {
      if (!grown[c]) continue;
      const i = c % n, j = (c - i) / n, X = o + i * step, Y = o + j * step;
      if (X * X + Y * Y <= R * R) g[c] = 1;
    }
  }
  const loops = marching(g, n, 0.5)
    .map((l) => l.map(([i, j]) => [o + i * step, o + j * step] as Pt))
    .map((l) => simplifyClosed(l, tol))
    .filter((l) => l.length >= 3 && Math.abs(area(l)) >= minArea);
  return { loops, thin: { n, origin: o, step, mask: thin }, thinArea: thinCells * step * step };
}

/** Только контуры (как раньше) */
export function traceLogo(f: Field, plate: Plate, p: Placement, opts: Parameters<typeof traceLogoEx>[3] = {}): Loop[] {
  return traceLogoEx(f, plate, p, opts).loops;
}

/**
 * Marching squares: петли в координатах сетки.
 * 25.12: точки склеиваем по номеру ребра сетки, а не по координатам — раньше точки, попавшие ровно в узел,
 * путались, контуры рвались и детали пропадали или заливались (на одной ширине ок, на соседней — нет).
 * Незамкнутые петли отбрасываем, а не закрываем прямой.
 */
function marching(g: Float32Array, n: number, iso: number): Loop[] {
  // значение ровно на пороге чуть сдвигаем — иначе точка ложится в узел и неоднозначна
  for (let k = 0; k < g.length; k++) if (g[k] === iso) g[k] = iso + 1e-4;
  const v = (i: number, j: number) => g[j * n + i];
  // рёбра: горизонтальное (i,j)-(i+1,j) = 2*(j*n+i), вертикальное (i,j)-(i,j+1) = 2*(j*n+i)+1
  const H = (i: number, j: number) => 2 * (j * n + i), V = (i: number, j: number) => 2 * (j * n + i) + 1;
  const pt = (e: number): Pt => {
    const c = e >> 1, i = c % n, j = (c - i) / n;
    const [i1, j1] = e & 1 ? [i, j + 1] : [i + 1, j];
    const a = v(i, j), b = v(i1, j1), t = (iso - a) / (b - a);
    return [i + (i1 - i) * t, j + (j1 - j) * t];
  };
  const next = new Map<number, number>();
  const seg = (a: number, b: number) => next.set(a, b);
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const c = (v(i, j) > iso ? 1 : 0) | (v(i + 1, j) > iso ? 2 : 0) | (v(i + 1, j + 1) > iso ? 4 : 0) | (v(i, j + 1) > iso ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const B = H(i, j), Rt = V(i + 1, j), T = H(i, j + 1), L = V(i, j);
      // «внутри» всегда слева от направления обхода
      switch (c) {
        case 1: seg(L, B); break;
        case 2: seg(B, Rt); break;
        case 3: seg(L, Rt); break;
        case 4: seg(Rt, T); break;
        case 5: seg(L, T); seg(Rt, B); break;
        case 6: seg(B, T); break;
        case 7: seg(L, T); break;
        case 8: seg(T, L); break;
        case 9: seg(T, B); break;
        case 10: seg(B, L); seg(T, Rt); break;
        case 11: seg(T, Rt); break;
        case 12: seg(Rt, L); break;
        case 13: seg(Rt, B); break;
        case 14: seg(B, L); break;
      }
    }
  const loops: Loop[] = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const loop: Loop = [];
    let cur = start, closed = false;
    for (let guard = 0; guard < 1e7; guard++) {
      const nx = next.get(cur);
      if (nx === undefined) break;
      next.delete(cur);
      loop.push(pt(cur));
      cur = nx;
      if (cur === start) {
        closed = true;
        break;
      }
    }
    if (closed && loop.length >= 3) loops.push(loop);
  }
  return loops;
}

export const area = (l: Loop) => {
  let s = 0;
  for (let i = 0; i < l.length; i++) {
    const [x1, y1] = l[i], [x2, y2] = l[(i + 1) % l.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
};

function simplifyClosed(l: Loop, tol: number): Loop {
  if (l.length < 8) return l;
  // разрезаем в двух дальних точках и упрощаем половинки (Douglas–Peucker)
  let far = 0, best = -1;
  for (let i = 1; i < l.length; i++) {
    const d = (l[i][0] - l[0][0]) ** 2 + (l[i][1] - l[0][1]) ** 2;
    if (d > best) (best = d), (far = i);
  }
  const a = dp(l.slice(0, far + 1), tol), b = dp([...l.slice(far), l[0]], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}
function dp(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const len = Math.hypot(bx - ax, by - ay) || 1e-9;
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
    if (d > max) (max = d), (idx = i);
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return [...dp(pts.slice(0, idx + 1), tol).slice(0, -1), ...dp(pts.slice(idx), tol)];
}

/* ───────────── контуры → тела ───────────── */

const inside = ([x, y]: Pt, l: Loop) => {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const [xi, yi] = l[i], [xj, yj] = l[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

type Region = { outer: Loop; holes: Loop[] };

/** Раскладываем петли по вложенности: чётная глубина — заливка, нечётная — дырка */
function regions(loops: Loop[]): { region: Region; depth: number }[] {
  const depth = loops.map((l, i) => loops.reduce((d, m, k) => (k !== i && Math.abs(area(m)) > Math.abs(area(l)) && inside(l[0], m) ? d + 1 : d), 0));
  const out: { region: Region; depth: number }[] = [];
  loops.forEach((l, i) => {
    if (depth[i] % 2) return;
    const holes = loops.filter((m, k) => depth[k] === depth[i] + 1 && inside(m[0], l));
    out.push({ region: { outer: area(l) > 0 ? l : [...l].reverse(), holes: holes.map((h) => (area(h) < 0 ? h : [...h].reverse())) }, depth: depth[i] });
  });
  return out;
}

const circle = (r: number, seg = 256): Loop => Array.from({ length: seg }, (_, i) => [r * Math.cos((i / seg) * 2 * Math.PI), r * Math.sin((i / seg) * 2 * Math.PI)] as Pt);

/** Призма из области (с дырками) между z0 и z1 */
function extrude(r: Region, z0: number, z1: number, out: number[]) {
  const all = [r.outer, ...r.holes];
  const flat: number[] = [], holeIdx: number[] = [];
  for (const l of all) {
    if (l !== r.outer) holeIdx.push(flat.length / 2);
    for (const [x, y] of l) flat.push(x, y);
  }
  const tri = earcut(flat, holeIdx, 2);
  const P = (k: number) => [flat[k * 2], flat[k * 2 + 1]];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [P(tri[t]), P(tri[t + 1]), P(tri[t + 2])];
    const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    const [p, q] = ccw ? [b, c] : [c, b];
    out.push(a[0], a[1], z1, p[0], p[1], z1, q[0], q[1], z1); // верх — наружу +Z
    out.push(a[0], a[1], z0, q[0], q[1], z0, p[0], p[1], z0); // низ — наружу −Z
  }
  // стенки: внешний контур против часовой, дырки по часовой → нормаль наружу
  for (const l of all)
    for (let i = 0; i < l.length; i++) {
      const [x1, y1] = l[i], [x2, y2] = l[(i + 1) % l.length];
      out.push(x1, y1, z0, x2, y2, z0, x2, y2, z1, x1, y1, z0, x2, y2, z1, x1, y1, z1);
    }
}

/**
 * Тела для печати. relief: табличка целиком + логотип сверху.
 * inlay: основа + верхний слой таблички с вырезом + логотип в вырезе (всё вровень).
 */
export function buildBodies(plate: Plate, logo: Loop[], mode: Mode, colors = { plate: "#E9DCC8", logo: "#3B2A20" }): Body[] {
  const R = plate.radius, top = plate.thickness / 2, bot = -top;
  const disc = circle(R);
  const regs = mode.kind === "inlay" ? regions([disc, ...logo]) : [];
  const plateTris: number[] = [], logoTris: number[] = [];
  if (mode.kind === "relief") {
    extrude({ outer: disc, holes: [] }, bot, top, plateTris);
    for (const { region, depth } of regions(logo)) if (depth % 2 === 0) extrude(region, top, top + mode.height, logoTris);
  } else {
    const z = top - mode.depth;
    extrude({ outer: disc, holes: [] }, bot, z, plateTris);
    // верхний слой таблички: диск с вырезами под логотип (+ островки внутри букв), логотип — в вырезах
    for (const { region } of regs) extrude(region, z, top, plateTris);
    for (const { region, depth } of regions(logo)) if (depth % 2 === 0) extrude(region, z, top, logoTris);
  }
  return [
    { name: "Табличка", color: colors.plate, triangles: new Float32Array(plateTris) },
    { name: "Логотип", color: colors.logo, triangles: new Float32Array(logoTris) },
  ];
}

/* ───────────── выгрузка ───────────── */

export function toSTL(bodies: Body[]): Uint8Array {
  const n = bodies.reduce((s, b) => s + b.triangles.length / 9, 0);
  const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
  new TextEncoder().encodeInto("Sloyka logo constructor", new Uint8Array(buf, 0, 80));
  dv.setUint32(80, n, true);
  let o = 84;
  for (const b of bodies)
    for (let t = 0; t < b.triangles.length; t += 9) {
      const p = b.triangles;
      const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2];
      const vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true), dv.setFloat32(o + 4, ny / l, true), dv.setFloat32(o + 8, nz / l, true);
      for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, p[t + k], true);
      o += 50;
    }
  return new Uint8Array(buf);
}

/** Сетка с общими вершинами для 3MF */
function indexed(tris: Float32Array) {
  const map = new Map<string, number>(), verts: string[] = [], faces: string[] = [];
  const id = (x: number, y: number, z: number) => {
    const k = `${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)}`;
    let i = map.get(k);
    if (i === undefined) (i = verts.length), map.set(k, i), verts.push(`<vertex x="${x.toFixed(4)}" y="${y.toFixed(4)}" z="${z.toFixed(4)}"/>`);
    return i;
  };
  for (let t = 0; t < tris.length; t += 9) {
    const a = id(tris[t], tris[t + 1], tris[t + 2]), b = id(tris[t + 3], tris[t + 4], tris[t + 5]), c = id(tris[t + 6], tris[t + 7], tris[t + 8]);
    if (a !== b && b !== c && a !== c) faces.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
  }
  return `<mesh><vertices>${verts.join("")}</vertices><triangles>${faces.join("")}</triangles></mesh>`;
}

/** 3MF: одна деталь из частей разного цвета (в Bambu Studio — одна модель, части красятся разными филаментами) */
export function to3MF(bodies: Body[], meta: { title: string; license?: string }): Uint8Array {
  const used = bodies.filter((b) => b.triangles.length);
  const lift = Math.max(...used.map((b) => -Math.min(...b.triangles.filter((_, i) => i % 3 === 2))), 0); // ставим на стол: z ≥ 0
  const mats = used.map((b) => `<base name="${b.name}" displaycolor="${b.color}"/>`).join("");
  const objs = used.map((b, i) => `<object id="${i + 2}" name="${b.name}" type="model" pid="1" pindex="${i}">${indexed(b.triangles)}</object>`).join("");
  const comps = used.map((_, i) => `<component objectid="${i + 2}"/>`).join("");
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="ru-RU" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${esc(meta.title)}</metadata><metadata name="Designer">Sloyka</metadata>${meta.license ? `<metadata name="Description">Лицензия ${esc(meta.license)}</metadata>` : ""}
<resources><basematerials id="1">${mats}</basematerials>${objs}<object id="${used.length + 2}" name="${esc(meta.title)}" type="model"><components>${comps}</components></object></resources>
<build><item objectid="${used.length + 2}" transform="1 0 0 0 1 0 0 0 1 0 0 ${lift.toFixed(4)}"/></build>
</model>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipStore([
    ["[Content_Types].xml", types],
    ["_rels/.rels", rels],
    ["3D/3dmodel.model", model],
  ]);
}

/* zip без сжатия (3MF это допускает) */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function zipStore(files: [string, string][]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let off = 0;
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true), h.setUint16(4, 20, true), h.setUint16(6, 0x0800, true), h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true), h.setUint32(22, data.length, true), h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true), c.setUint16(4, 20, true), c.setUint16(6, 20, true), c.setUint16(8, 0x0800, true), c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true), c.setUint32(24, data.length, true), c.setUint16(28, nb.length, true), c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const csize = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true), e.setUint16(8, files.length, true), e.setUint16(10, files.length, true), e.setUint32(12, csize, true), e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of all) out.set(x, p), (p += x.length);
  return out;
}
