declare module "earcut" {
  /** Триангуляция многоугольника с дырками: плоский массив координат, индексы начала дырок, размерность */
  export default function earcut(data: ArrayLike<number>, holeIndices?: ArrayLike<number> | null, dim?: number): number[];
}
