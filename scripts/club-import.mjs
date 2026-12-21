// Загрузка моделей клуба одной командой (вместо ручного ввода в админке).
//
//   node --env-file=.env.local scripts/club-import.mjs /root/stl.zip
//
// Принимает архив от Сергея как есть: внутри zip-архивы «Категория - …», в них папки моделей с STL/3MF.
// Можно передать и распакованную папку. Описания, значки, фото — из scripts/club-models.json (по имени папки).
// Повторный запуск обновляет модели: тексты и фото — из json, файлы заменяются новыми. Скачивания клиентов не трогаются.
// Модели, которых нет в json, создаются скрытыми — их видно в админке, там можно дописать и включить.
// Ключ --dry — только показать, что будет сделано.
// Ключ --texts (без архива) — обновить только тексты, значки и фото уже загруженных моделей из json; файлы не трогаются:
//   node --env-file=.env.local scripts/club-import.mjs --texts
import { PrismaClient } from "@prisma/client";
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const args = process.argv.slice(2);
/** Что поменяли в админке, импорт не трогает: фото (imagesManual) и тексты/метки (textsManual) */
function keepAdminEdits(existing, data) {
  const d = { ...data };
  if (existing?.imagesManual) delete d.images;
  if (existing?.textsManual) for (const k of ["category", "title", "titleEn", "description", "descriptionEn", "badges", "exclusive", "free", "sort"]) delete d[k];
  return d;
}
const adminNote = (e) => [e?.imagesManual && "фото", e?.textsManual && "тексты"].filter(Boolean).join(" и ");
// Модели, которых больше нет на сайте: скрываются при любом запуске (19.12: «Одиссея» — одна карточка коллекции вместо 4)
const RETIRED = ["odyssey-atrium", "odyssey-persepolis", "odyssey-pompeii", "odyssey-ellada"];
async function retire(db, dry) {
  for (const slug of RETIRED) {
    const r = await db.clubModel.findUnique({ where: { slug } });
    if (!r || !r.active) continue;
    if (!dry) await db.clubModel.update({ where: { slug }, data: { active: false } });
    console.log(`${dry ? "скрыть" : "✓ скрыта"}: /club/models/${slug} (${r.title})`);
  }
}
const dry = args.includes("--dry");
const src = args.find((a) => !a.startsWith("--"));

if (args.includes("--texts")) {
  const { PrismaClient: PC } = await import("@prisma/client");
  const here0 = path.dirname(fileURLToPath(import.meta.url));
  const list = JSON.parse(readFileSync(path.join(here0, "club-models.json"), "utf8"));
  const db0 = new PC();
  let n = 0;
  const skipped = [];
  try {
    for (const m of list) {
      const existing = await db0.clubModel.findUnique({ where: { slug: m.slug } });
      if (!existing) { skipped.push(m.title); continue; }
      const note = adminNote(existing);
      if (note) console.log(`  ${m.title}: ${note} из админки — не трогаю`);
      if (!dry) await db0.clubModel.update({ where: { slug: m.slug }, data: keepAdminEdits(existing, {
        category: m.category, title: m.title, titleEn: m.titleEn ?? null, description: m.description ?? null, descriptionEn: m.descriptionEn ?? null,
        exclusive: !!m.exclusive, free: !!m.free, badges: m.badges ?? [], images: m.images ?? [], sort: m.sort ?? 0 }) });
      n++;
    }
    await retire(db0, dry);
  } finally { await db0.$disconnect(); }
  if (skipped.length) console.log(`Ещё не загружены (пропущены): ${skipped.join(", ")}`);
  console.log(`${dry ? "Будут обновлены" : "Готово: обновлены"} тексты ${n} моделей. Файлы не тронуты.`);
  process.exit(0);
}
if (!src || !existsSync(src)) {
  console.log("Укажите архив или папку с моделями: node --env-file=.env.local scripts/club-import.mjs /root/stl.zip");
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(here, "club-models.json"), "utf8"));
const uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const CATS = { "подиумы": "podiums", "столики для тортов": "cakes", "столики": "cakes", "модульные столики": "modular", "модульные стойки": "stands", "арт-декор": "artdecor", "арт декор": "artdecor", "органайзеры": "artdecor", "коллекции": "collections", "одиссея": "collections",
  // один архив на две категории (Сергей, 19.12): шкатулки Cachette и Waffle — органайзеры, остальное — арт-декор
  "арт-декор и органайзеры": "artdecor" }; // одна категория (19.12)
const splitCat = (cat, folder) => (cat === "artdecor+organizers" ? (/cachette|waffle/i.test(folder) ? "organizers" : "artdecor") : cat);
const norm = (s) => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
const catOf = (name) => CATS[norm(name).replace(/^категория\s*-\s*/, "").replace(/\.zip$/, "")];

/* ---------- zip: чтение без сторонних библиотек ---------- */
function centralDir(read, size) {
  const tailLen = Math.min(size, 65557);
  const tail = read(size - tailLen, tailLen);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("не zip-архив");
  const count = tail.readUInt16LE(eocd + 10);
  const cdSize = tail.readUInt32LE(eocd + 12);
  const cdOff = tail.readUInt32LE(eocd + 16);
  if (cdOff === 0xffffffff || count === 0xffff) throw new Error("архив больше 4 ГБ (zip64) — распакуйте его и передайте папку");
  const cd = read(cdOff, cdSize);
  const out = [];
  for (let p = 0, i = 0; i < count; i++) {
    const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32);
    out.push({
      name: cd.toString("utf8", p + 46, p + 46 + nlen),
      method: cd.readUInt16LE(p + 10),
      csize: cd.readUInt32LE(p + 20),
      size: cd.readUInt32LE(p + 24),
      local: cd.readUInt32LE(p + 42),
    });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
function entryData(read, e) {
  const lh = read(e.local, 30);
  const start = e.local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
  const raw = read(start, e.csize);
  if (e.method === 0) return raw;
  if (e.method === 8) return inflateRawSync(raw);
  throw new Error(`неизвестное сжатие ${e.method} в ${e.name}`);
}
const bufReader = (buf) => (off, len) => buf.subarray(off, off + len);
function fileReader(file) {
  const fd = openSync(file, "r");
  return {
    size: statSync(file).size,
    read: (off, len) => {
      const b = Buffer.alloc(len);
      readSync(fd, b, 0, len, off);
      return b;
    },
    close: () => closeSync(fd),
  };
}

/* ---------- собираем список: категория → папка модели → файлы ---------- */
// файл: { name, load: () => Buffer }
const found = new Map(); // key cat|folder → { cat, folder, files[] }
function addFile(cat, folder, name, load) {
  if (!/\.(stl|3mf)$/i.test(name) || name.startsWith("._")) return;
  const key = `${cat}|${norm(folder)}`;
  if (!found.has(key)) found.set(key, { cat, folder, files: [] });
  found.get(key).files.push({ name, load });
}
// Файлы на замену: STL/3MF без категории (лежат рядом с архивами) подменяют одноимённый файл в любой модели
const overrides = new Map(); // имя файла (нижний регистр) → load
// пути вида «Категория - X/Модель/файл.stl» (или «stl/Категория - X/…»)
function addPath(p, load, catHint) {
  const parts = p.split("/").filter(Boolean);
  const ci = parts.findIndex((x) => catOf(x));
  const cat = ci >= 0 ? catOf(parts[ci]) : catHint;
  const rest = ci >= 0 ? parts.slice(ci + 1) : parts;
  if (!cat && /\.(stl|3mf)$/i.test(p)) {
    overrides.set(norm(parts[parts.length - 1]), load);
    return;
  }
  if (!cat || rest.length < 2) return;
  // Коллекция — одна модель целиком: «Одиссея/Атриум/файл.stl» или «Категория - Коллекции/Одиссея/Атриум/файл.stl».
  // Подпапки — позиции коллекции; их имя добавляется к файлу, чтобы одинаковые имена («Ножка П.stl») не путались.
  if (cat === "collections") {
    const own = ci >= 0 && !/коллекци/.test(norm(parts[ci]));
    const folder = own ? parts[ci].replace(/\.zip$/i, "") : rest[0];
    const sub = own ? rest.slice(0, -1) : rest.slice(1, -1);
    let name = rest[rest.length - 1];
    if (sub.length && !norm(name).startsWith(norm(sub[sub.length - 1]))) name = `${sub.join(" — ")} — ${name}`;
    addFile(cat, folder, name, load);
    return;
  }
  addFile(splitCat(cat, rest[0]), rest[0], rest[rest.length - 1], load);
}
function scanZip(read, size, catHint) {
  for (const e of centralDir(read, size)) {
    if (e.name.endsWith("/")) continue;
    if (/\.zip$/i.test(e.name)) {
      const inner = entryData(read, e); // вложенный архив категории
      const base = e.name.split("/").pop();
      scanZip(bufReader(inner), inner.length, catOf(base) ?? catHint);
    } else addPath(e.name, () => entryData(read, e), catHint);
  }
}
function scanDir(dir, rel = "") {
  for (const n of readdirSync(dir)) {
    const full = path.join(dir, n);
    const r = rel ? `${rel}/${n}` : n;
    if (statSync(full).isDirectory()) scanDir(full, r);
    else if (/\.zip$/i.test(n)) {
      const f = fileReader(full);
      scanZip(f.read, f.size, catOf(n));
    } else addPath(r, () => readFileSync(full));
  }
}
let srcReader;
if (statSync(src).isDirectory()) scanDir(src);
else {
  srcReader = fileReader(src);
  scanZip(srcReader.read, srcReader.size);
}
// подставляем файлы на замену
const replaced = new Set();
for (const m of found.values())
  for (const f of m.files) {
    const o = overrides.get(norm(f.name));
    if (o) {
      f.load = o;
      replaced.add(f.name);
    }
  }
if (overrides.size) {
  console.log(`Файлы на замену: ${[...replaced].join(", ") || "—"}`);
  const unused = [...overrides.keys()].filter((k) => ![...replaced].some((r) => norm(r) === k));
  if (unused.length) console.log(`⚠ Не нашла, что заменить: ${unused.join(", ")} — проверьте имена`);
}
if (!found.size) {
  console.log("Не нашла ни одной модели. Нужна структура «Категория - …/Папка модели/файл.stl».");
  process.exit(1);
}

/* ---------- запись в базу ---------- */
const db = new PrismaClient();
const safeName = (n) => n.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 120);
const slugify = (s) => norm(s).replace(/\(exclusive\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "model";
let created = 0, updated = 0, hidden = 0;
const seen = new Set();
try {
  for (const { cat, folder, files } of found.values()) {
    const m = manifest.find((x) => x.category === cat && norm(x.folder) === norm(folder));
    const data = m
      ? { category: cat, title: m.title, titleEn: m.titleEn ?? null, description: m.description ?? null, descriptionEn: m.descriptionEn ?? null,
          exclusive: !!m.exclusive, free: !!m.free, badges: m.badges ?? [], images: m.images ?? [], sort: m.sort ?? 0, active: true }
      : { category: cat, title: folder.replace(/\s*\(exclusive\)\s*/i, "").trim(), exclusive: /\(exclusive\)/i.test(folder), active: false };
    const slug = m?.slug ?? slugify(folder);
    if (seen.has(slug)) throw new Error(`две папки дают один адрес модели: ${slug}`);
    seen.add(slug);
    const existing = await db.clubModel.findUnique({ where: { slug } });
    files.sort((a, b) => a.name.localeCompare(b.name));
    const label = `${cat}/${folder} → /club/models/${slug}`;
    const note = adminNote(existing);
    if (dry) {
      console.log(`${existing ? "обновить" : "создать"}${m ? "" : " (скрытой, нет в club-models.json)"}: ${label} · файлов ${files.length}${note ? ` · ${note} из админки не трогаю` : ""}`);
      continue;
    }
    const model = existing ? await db.clubModel.update({ where: { slug }, data: keepAdminEdits(existing, data) }) : await db.clubModel.create({ data: { slug, ...data } });
    const dir = path.join(uploadDir, "club-files", model.id.replace(/[^a-z0-9]/gi, ""));
    await mkdir(dir, { recursive: true });
    const recs = [];
    for (const f of files) {
      const buf = f.load();
      const clean = safeName(f.name);
      const stored = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}${path.extname(clean).toLowerCase()}`;
      await writeFile(path.join(dir, stored), buf);
      recs.push({ name: clean, path: stored, size: buf.length });
    }
    // старые файлы этой модели больше не нужны
    const keep = new Set(recs.map((r) => r.path));
    for (const n of await readdir(dir)) if (!keep.has(n)) await rm(path.join(dir, n), { force: true });
    await db.clubModel.update({ where: { id: model.id }, data: { files: recs } });
    if (existing) updated++;
    else created++;
    if (!m) hidden++;
    const mb = (recs.reduce((s, r) => s + r.size, 0) / 1024 / 1024).toFixed(1);
    console.log(`✓ ${label} · файлов ${recs.length}, ${mb} МБ${m ? "" : " · СКРЫТА: нет в club-models.json, допишите в админке"}`);
  }
  await retire(db, dry);
  const missing = manifest.filter((m) => !seen.has(m.slug));
  if (missing.length) console.log(`\nНет в архиве (пропущены): ${missing.map((m) => m.title).join(", ")}`);
  if (!dry) console.log(`\nГотово: создано ${created}, обновлено ${updated}${hidden ? `, скрытых ${hidden}` : ""}.`);
} finally {
  srcReader?.close();
  await db.$disconnect();
}
