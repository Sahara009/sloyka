"use client";

import { useMemo, useState, useTransition } from "react";
import type { Box } from "@/data/shipping";
import { packPieces, shareOf, type Capacity, type CapacityRow } from "@/lib/shipping";
import { saveCapacity } from "../../shipping-actions";

type Props = { rows: CapacityRow[]; boxes: Box[]; capacity: Capacity; canSave: boolean };

const cellKey = (item: string, box: string) => `${item}|${box}`;
const pct = (f: number) => `${Math.round(f * 100)} %`;

/**
 * Доставка в админке: «Проверка упаковки» (набрать детали → какую коробку выберет сайт)
 * и «Вместимость коробок» (сколько штук чего влезает в каждую коробку — как в тетрисе).
 * Проверка сразу учитывает несохранённые цифры из таблицы.
 */
export function ShippingTools({ rows, boxes, capacity, canSave }: Props) {
  const sortedBoxes = useMemo(() => [...boxes].sort((a, b) => a.length * a.width * a.height - b.length * b.width * b.height), [boxes]);
  const byKey = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, r])), [rows]);
  const groups = useMemo(() => [...new Set(rows.map((r) => r.group))], [rows]);

  // правки таблицы: «item|box» → число или null (очистили)
  const [edits, setEdits] = useState<Record<string, number | null>>({});
  const [saving, startSave] = useTransition();
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");

  const cap: Capacity = useMemo(() => {
    const out: Capacity = JSON.parse(JSON.stringify(capacity));
    for (const [k, v] of Object.entries(edits)) {
      const [item, box] = k.split("|");
      if (v === null) delete out[item]?.[box];
      else (out[item] ??= {})[box] = v;
    }
    return out;
  }, [capacity, edits]);

  /* ---------- проверка упаковки ---------- */
  const [picked, setPicked] = useState<{ key: string; qty: number }[]>([
    { key: "bonbon", qty: 1 },
    { key: "souffle", qty: 1 },
  ]);
  const [add, setAdd] = useState("");
  const pieces = picked.flatMap((p) => (byKey[p.key] ? Array.from({ length: p.qty }, () => byKey[p.key].piece) : []));
  const result = pieces.length ? packPieces(pieces, boxes, cap) : null;
  const setQty = (key: string, qty: number) => setPicked((list) => (qty <= 0 ? list.filter((p) => p.key !== key) : list.map((p) => (p.key === key ? { ...p, qty } : p))));
  const addItem = (key: string) => {
    if (!byKey[key]) return;
    setPicked((list) => (list.some((p) => p.key === key) ? list.map((p) => (p.key === key ? { ...p, qty: p.qty + 1 } : p)) : [...list, { key, qty: 1 }]));
    setAdd("");
  };
  const countItems = (keys: string[]) => {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].map(([k, n]) => `${byKey[k]?.title ?? k}${n > 1 ? ` × ${n}` : ""}`).join(", ");
  };

  /* ---------- таблица ---------- */
  const value = (item: string, box: string) => {
    const k = cellKey(item, box);
    if (k in edits) return edits[k] ?? "";
    return capacity[item]?.[box] ?? "";
  };
  const estimate = (r: CapacityRow, b: Box) => {
    const sh = shareOf(r.piece, b);
    return Number.isFinite(sh) ? String(Math.max(0, Math.floor(1 / sh + 1e-9))) : "✕";
  };
  const setCell = (item: string, box: string, raw: string) => {
    const k = cellKey(item, box);
    const saved = capacity[item]?.[box];
    const v = raw === "" ? null : Number(raw);
    setEdits((e) => {
      const next = { ...e };
      if (v === (saved ?? null)) delete next[k];
      else next[k] = v;
      return next;
    });
    setMsg("");
  };
  const dirty = Object.keys(edits).length;
  const save = () =>
    startSave(async () => {
      const changes = Object.entries(edits).map(([k, count]) => {
        const [item, boxId] = k.split("|");
        return { item, boxId, count };
      });
      const r = await saveCapacity(changes);
      if (r.ok) {
        setEdits({});
        setMsg("Сохранено — сайт уже считает по новым цифрам");
      } else setMsg(`Ошибка: ${r.error}`);
    });

  const ql = q.trim().toLowerCase();
  const visible = (r: CapacityRow) => !ql || r.title.toLowerCase().includes(ql) || r.key.includes(ql);

  return (
    <>
      <section className="admin-box">
        <h2>Проверка упаковки</h2>
        <p className="muted small">Наберите детали — сайт покажет, в какие коробки упакует заказ и насколько они заполнены. Учитывает и несохранённые цифры из таблицы ниже.</p>
        <ul className="pack-check__list">
          {picked.map((p) => (
            <li key={p.key}>
              <span>{byKey[p.key]?.title ?? p.key}</span>
              <span className="admin-inline">
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => setQty(p.key, p.qty - 1)} aria-label="Меньше">
                  −
                </button>
                <b>{p.qty}</b>
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => setQty(p.key, p.qty + 1)} aria-label="Больше">
                  +
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="admin-inline">
          <select value={add} onChange={(e) => addItem(e.target.value)} aria-label="Добавить деталь">
            <option value="">+ Добавить…</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {rows
                  .filter((r) => r.group === g)
                  .map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {picked.length > 0 && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setPicked([])}>
              Очистить
            </button>
          )}
        </div>
        {result && (
          <div className="pack-check__result">
            {result.boxes.map((b, i) => (
              <div key={i} className="pack-check__box">
                <b>
                  {b.box.id === "custom" ? b.box.name : `Коробка ${b.box.length}×${b.box.width}×${b.box.height}`}
                </b>
                <span className="pack-check__bar" aria-hidden>
                  <span style={{ width: `${Math.min(100, b.fill * 100)}%` }} />
                </span>
                <span className="muted small">
                  заполнена на {pct(b.fill)} · {(b.weight / 1000).toFixed(2).replace(".", ",")} кг с упаковкой
                </span>
                <span className="small">{countItems(b.items)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="admin-box">
        <h2>Вместимость коробок</h2>
        <p className="muted small">
          В клетке — сколько штук этой детали влезает в коробку, если класть только её. Для смешанного заказа каждая вещь занимает свою
          долю: в коробку влезает 3 подиума — один подиум занимает треть; 6 ножек — одна ножка занимает шестую часть. Сайт берёт самую
          маленькую коробку, где сумма долей не больше 100 %.
        </p>
        <p className="muted small">
          Серое число — как сайт считает сейчас по размерам (если клетка пустая). <b>0</b> — не класть в эту коробку. ✕ — не влезает по
          размерам. Заполнять нужно только то, что знаете по опыту.
        </p>
        <div className="admin-inline cap-tools">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти деталь или товар" />
          {canSave ? (
            <button type="button" className="btn btn--sm" disabled={!dirty || saving} onClick={save}>
              {saving ? "Сохраняем…" : dirty ? `Сохранить (${dirty})` : "Сохранено"}
            </button>
          ) : (
            <span className="muted small">База не подключена — сохранить нельзя</span>
          )}
          {msg && <span className={msg.startsWith("Ошибка") ? "error" : "admin-ok"}>{msg}</span>}
        </div>
        {groups.map((g) => {
          const list = rows.filter((r) => r.group === g && visible(r));
          if (!list.length) return null;
          const filled = list.filter((r) => cap[r.key] && Object.keys(cap[r.key]).length).length;
          return (
            <details key={g} className="cap-group" open={Boolean(ql) || g.endsWith("детали")}>
              <summary>
                {g} <span className="muted small">· заполнено {filled} из {list.length}</span>
              </summary>
              <div className="cap-scroll">
                <table className="admin-table cap-table">
                  <thead>
                    <tr>
                      <th>Деталь / товар</th>
                      {sortedBoxes.map((b) => (
                        <th key={b.id} title={b.name}>
                          {b.length}×{b.width}×{b.height}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.key}>
                        <td>
                          {r.title}
                          <div className="muted small">
                            {r.piece.length}×{r.piece.width}×{r.piece.height} см · {r.piece.weight} г{r.piece.nests ? " · вкладывается" : ""}
                          </div>
                        </td>
                        {sortedBoxes.map((b) => {
                          const k = cellKey(r.key, b.id);
                          return (
                            <td key={b.id}>
                              <input
                                className={`cap-cell${k in edits ? " is-dirty" : ""}`}
                                inputMode="numeric"
                                value={value(r.key, b.id)}
                                placeholder={estimate(r, b)}
                                onChange={(e) => setCell(r.key, b.id, e.target.value.replace(/\D/g, ""))}
                                aria-label={`${r.title} в коробке ${b.length}×${b.width}×${b.height}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}
