import "server-only";

/*
 * Ограничение частоты запросов с одного IP (09.12): защита от спама заказами и заявками,
 * завала уведомлений в Telegram и лишних запросов к СДЭК. Хранится в памяти процесса —
 * сайт работает одним процессом, после перезапуска счётчики просто обнуляются.
 * IP берём из X-Real-IP: его выставляет наш nginx, подделать с браузера нельзя.
 */
const buckets = new Map<string, number[]>();
let lastSweep = Date.now();

export function clientIp(req: Request): string {
  return (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "?").trim();
}

/** true — лимит превышен: не больше `max` запросов за `windowMs` по ключу `name` с одного IP */
export function rateLimited(req: Request, name: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  // раз в 10 минут чистим старые записи, чтобы память не росла
  if (now - lastSweep > 10 * 60_000) {
    for (const [k, list] of buckets) if (!list.some((t) => now - t < 60 * 60_000)) buckets.delete(k);
    lastSweep = now;
  }
  const key = `${name}:${clientIp(req)}`;
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    buckets.set(key, list);
    return true;
  }
  list.push(now);
  buckets.set(key, list);
  return false;
}

export function tooMany() {
  return Response.json({ error: "Слишком много запросов. Подождите немного и попробуйте снова." }, { status: 429, headers: { "Retry-After": "60" } });
}
