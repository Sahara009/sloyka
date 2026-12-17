/*
 * Файлы моделей клуба: номер лицензии внутри STL/3MF и упаковка в zip для письма.
 * Без сторонних библиотек: zip читаем и пишем сами (zlib из Node).
 *
 *  • STL (бинарный) — номер в 80-байтовом заголовке; STL (текстовый) — в строке «solid …».
 *  • 3MF — это zip: номер в <metadata> каждого *.model и отдельный файл Metadata/sloyka-license.txt.
 *  • В письмо уходит один zip на модель: файлы с номером + LICENSE.txt (условия, кому и когда выдано).
 */
import { deflateRawSync, inflateRawSync } from "node:zlib";

/* ---------- CRC-32 ---------- */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------- zip ---------- */
export type ZipEntry = { name: string; data: Buffer };
/** Запись zip, взятая как есть (уже сжатая) — чтобы не распаковывать и не пережимать большие файлы */
export type RawZipEntry = { name: string; raw: Buffer; method: number; crc: number; size: number };

/** Прочитать zip без распаковки: сжатые данные + crc + размер */
export function readZipRaw(zip: Buffer): RawZipEntry[] {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Это не zip-архив");
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  const out: RawZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("Повреждённый zip");
    const method = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const csize = zip.readUInt32LE(p + 20);
    const size = zip.readUInt32LE(p + 24);
    const nlen = zip.readUInt16LE(p + 28);
    const xlen = zip.readUInt16LE(p + 30);
    const clen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString("utf8", p + 46, p + 46 + nlen);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (method !== 0 && method !== 8) throw new Error(`Неизвестное сжатие в zip (${method})`);
    if (!name.endsWith("/")) out.push({ name, raw: zip.subarray(start, start + csize), method, crc, size });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const inflateEntry = (e: RawZipEntry) => (e.method === 0 ? Buffer.from(e.raw) : inflateRawSync(e.raw));

/** Прочитать zip (stored / deflate) через центральный каталог */
export function readZip(zip: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Это не zip-архив");
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("Повреждённый zip");
    const method = zip.readUInt16LE(p + 10);
    const csize = zip.readUInt32LE(p + 20);
    const nlen = zip.readUInt16LE(p + 28);
    const xlen = zip.readUInt16LE(p + 30);
    const clen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString("utf8", p + 46, p + 46 + nlen);
    const lnlen = zip.readUInt16LE(local + 26);
    const lxlen = zip.readUInt16LE(local + 28);
    const start = local + 30 + lnlen + lxlen;
    const raw = zip.subarray(start, start + csize);
    if (!name.endsWith("/")) {
      if (method === 0) out.push({ name, data: Buffer.from(raw) });
      else if (method === 8) out.push({ name, data: inflateRawSync(raw) });
      else throw new Error(`Неизвестное сжатие в zip (${method})`);
    }
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

/** Собрать zip (deflate; уже сжатое — без сжатия). Имена в UTF-8 */
export function writeZip(entries: (ZipEntry | RawZipEntry)[], date = new Date()): Buffer {
  const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    let crc: number, size: number, body: Buffer, store: boolean;
    if ("raw" in e) {
      crc = e.crc;
      size = e.size;
      body = e.raw;
      store = e.method === 0;
    } else {
      crc = crc32(e.data);
      size = e.data.length;
      const packed = deflateRawSync(e.data, { level: 6 });
      store = packed.length >= size;
      body = store ? e.data : packed;
    }
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 имена
    lh.writeUInt16LE(store ? 0 : 8, 8);
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(size, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(store ? 0 : 8, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(size, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, body);
    centrals.push(ch, name);
    offset += lh.length + name.length + body.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

/* ---------- номер лицензии в файлах ---------- */

export type Stamp = { licenseNo: string; email: string; model: string; date: Date };
const stampLine = (s: Stamp) => `SLOYKA CLUB ${s.licenseNo} ${s.date.toISOString().slice(0, 10)}`;

/** Бинарный STL: 80 байт заголовка + число треугольников + по 50 байт на треугольник */
export function isBinaryStl(buf: Buffer): boolean {
  if (buf.length < 84) return false;
  return 84 + buf.readUInt32LE(80) * 50 === buf.length;
}

/** Бинарный STL меняется на месте (только 80 байт заголовка) — файлы большие, копию не делаем.
 *  Передавайте свежепрочитанный буфер. */
export function stampStl(buf: Buffer, s: Stamp): Buffer {
  const line = stampLine(s);
  if (isBinaryStl(buf)) {
    buf.fill(0x20, 0, 80);
    buf.write(line.slice(0, 80), 0, "ascii");
    return buf;
  }
  const text = buf.toString("utf8");
  if (/^\s*solid/.test(text)) {
    const nl = text.indexOf("\n");
    const first = nl >= 0 ? text.slice(0, nl) : text;
    const name = first.replace(/^\s*solid\s*/, "").trim();
    return Buffer.from(`solid ${line}${name ? ` ${name}` : ""}${nl >= 0 ? text.slice(nl) : ""}`, "utf8");
  }
  return buf; // неизвестный формат — не трогаем
}

const xmlEsc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** .model больше этого не распаковываем (строка в памяти) — там хватит Metadata/sloyka-license.txt */
const MODEL_STAMP_LIMIT = 64 * 1024 * 1024;

export function stamp3mf(buf: Buffer, s: Stamp): Buffer {
  const entries = readZipRaw(buf);
  if (!entries.some((e) => /\.model$/i.test(e.name))) throw new Error("В 3MF не найдено ни одной модели (*.model)");
  const meta = `<metadata name="SloykaClub:License">${xmlEsc(stampLine(s))}</metadata>`;
  const out: (ZipEntry | RawZipEntry)[] = entries.map((e) => {
    if (!/\.model$/i.test(e.name) || e.size > MODEL_STAMP_LIMIT) return e;
    const xml = inflateEntry(e).toString("utf8");
    const m = /<model\b[^>]*>/.exec(xml);
    if (!m) return e;
    const at = m.index + m[0].length;
    return { name: e.name, data: Buffer.from(xml.slice(0, at) + meta + xml.slice(at), "utf8") };
  });
  out.push({ name: "Metadata/sloyka-license.txt", data: Buffer.from(licenseText(s), "utf8") });
  return writeZip(out, s.date);
}

export function stampFile(name: string, buf: Buffer, s: Stamp): Buffer {
  if (/\.stl$/i.test(name)) return stampStl(buf, s);
  if (/\.3mf$/i.test(name)) return stamp3mf(buf, s);
  return buf;
}

/** Текст лицензии в архиве: кому, когда, что; коротко условия (полный текст — на сайте) */
export function licenseText(s: Stamp, terms?: string): string {
  const d = s.date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  return [
    "SLOYKA CLUB",
    "",
    `Лицензия / License: ${s.licenseNo}`,
    `Модель / Model: ${s.model}`,
    `Выдано / Issued to: ${s.email}`,
    `Дата / Date: ${d}`,
    "",
    terms ??
      [
        "Файлы выданы по лицензии Sloyka Club. Передавать, продавать и выкладывать файлы (в том числе изменённые) запрещено.",
        "Номер лицензии записан в каждом файле. Полные условия: https://sloyka-home.ru/club/license",
        "",
        "These files are licensed under Sloyka Club terms. Sharing, selling or publishing the files (including modified ones) is prohibited.",
        "The license number is embedded in every file. Full terms: https://sloyka-home.ru/club/license",
      ].join("\n"),
    "",
  ].join("\n");
}

/** Один zip для письма: файлы модели с номером лицензии + LICENSE.txt */
export function packForMember(files: { name: string; data: Buffer }[], s: Stamp, terms?: string): Buffer {
  const entries: ZipEntry[] = files.map((f) => ({ name: f.name, data: stampFile(f.name, f.data, s) }));
  entries.push({ name: "LICENSE.txt", data: Buffer.from(licenseText(s, terms), "utf8") });
  return writeZip(entries, s.date);
}

/** Безопасное имя файла */
export const safeName = (n: string) =>
  n
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "file";
