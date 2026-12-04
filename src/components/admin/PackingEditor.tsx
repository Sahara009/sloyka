"use client";

import { useState } from "react";

type Box = { id: string; name: string; length: number; width: number; height: number };
type Row = { box: string; weight: number };

/** Коробки заказа: поменять, добавить ещё одну или убрать лишнюю. Поля box/weight уходят в updateOrderPacking */
export function PackingEditor({ boxes, initial }: { boxes: Box[]; initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial.length ? initial : [{ box: boxes[0]?.id ?? "custom", weight: 0 }]);
  const set = (i: number, r: Partial<Row>) => setRows((x) => x.map((y, k) => (k === i ? { ...y, ...r } : y)));
  return (
    <>
      {rows.map((p, i) => (
        <span key={i} className="admin-inline">
          <select name="box" value={p.box} onChange={(e) => set(i, { box: e.target.value })} aria-label={`Коробка ${i + 1}`}>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {b.length}×{b.width}×{b.height}
              </option>
            ))}
            <option value="custom">Нестандартная</option>
          </select>
          <input name="weight" type="number" min={0} value={p.weight} onChange={(e) => set(i, { weight: Number(e.target.value) })} aria-label="Вес, г" style={{ width: 90 }} /> г
          {rows.length > 1 && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setRows((x) => x.filter((_, k) => k !== i))} aria-label="Убрать коробку">
              ✕
            </button>
          )}
        </span>
      ))}
      <button type="button" className="btn btn--sm btn--ghost" onClick={() => setRows((x) => [...x, { box: x[x.length - 1]?.box ?? boxes[0].id, weight: 0 }])}>
        + коробка
      </button>
    </>
  );
}
