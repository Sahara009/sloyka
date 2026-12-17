import { fileByLink } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";

/** Большие файлы модели по личной ссылке из письма. Каждое скачивание пишется (время, IP) — доказательство получения */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!hasDb) return new Response("Not found", { status: 404 });
  const { token } = await params;
  const f = await fileByLink(token, { ip: req.headers.get("x-real-ip") ?? "", ua: req.headers.get("user-agent") ?? "" });
  if (!f) {
    return new Response(
      "<!doctype html><meta charset=utf-8><body style='font-family:sans-serif;padding:40px;background:#241914;color:#f4ebda'><p>Ссылка устарела. Откройте модель в кабинете SLOYKA CLUB и нажмите «Прислать ещё раз».</p><p>This link has expired. Open the model in your account and press “Send again”.</p><p><a style='color:#e9c891' href='/club/account'>SLOYKA CLUB</a></p>",
      { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
  return new Response(new Uint8Array(f.zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="sloyka-club.zip"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
