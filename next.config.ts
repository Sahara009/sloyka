import type { NextConfig } from "next";

/*
 * Обычный режим — как раньше (сервер, API, админка).
 * DEMO_EXPORT=1 — статическая выгрузка для GitHub Pages (см. scripts/build-demo.mjs):
 * сайт целиком из HTML-файлов, без сервера; поиск/доставка считаются в браузере.
 */
const demo = process.env.DEMO_EXPORT === "1";
const base = process.env.DEMO_BASE_PATH ?? "";

/*
 * Заголовки безопасности (09.12): запрещают встраивать сайт в чужие страницы (подделка кнопок),
 * подменять тип файлов, передавать полный адрес на сторонние сайты; HSTS — только https.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(demo
    ? {}
    : {
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
      }),
  ...(demo
    ? {
        output: "export" as const,
        trailingSlash: true,
        images: { unoptimized: true },
        ...(base ? { basePath: base } : {}),
      }
    : {}),
};

export default nextConfig;
