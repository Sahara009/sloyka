import { readFile } from "node:fs/promises";
import path from "node:path";
import { uploadDir } from "@/lib/server/uploads";

const types: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

/** Отдаёт загруженные фото: /uploads/products/… и /uploads/orders/<секрет>/… */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (!parts?.length || parts.some((p) => !/^[\w.-]+$/.test(p) || p.startsWith("."))) return new Response("Not found", { status: 404 });
  const ext = parts[parts.length - 1].split(".").pop()!.toLowerCase();
  if (!types[ext]) return new Response("Not found", { status: 404 });
  try {
    const buf = await readFile(path.join(/*turbopackIgnore: true*/ uploadDir(), ...parts));
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": types[ext],
        // имя файла уникальное — можно кэшировать навсегда
        "Cache-Control": "public, max-age=31536000, immutable",
        ...(parts[0] === "orders" ? { "X-Robots-Tag": "noindex" } : {}),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
