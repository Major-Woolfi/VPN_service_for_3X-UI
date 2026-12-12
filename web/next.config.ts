import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// HSTS не зависит от NEXT_PUBLIC_SITE_URL: канонический origin нужен только для ссылок.
const isHstsEnabled = process.env.NODE_ENV === "production";

// Флаг PlaVER читается из .env на этапе сборки и инлайнится в клиентский бандл.
loadEnvConfig(process.cwd());
const isPlaverChecking = ["1", "true", "yes", "on"].includes(
  (process.env.PLAVER_CHECKING ?? "").trim().toLowerCase(),
);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "0" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ...(isHstsEnabled
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2_678_400,
    dangerouslyAllowSVG: false,
  },
  env: {
    NEXT_PUBLIC_PLAVER_CHECKING: isPlaverChecking ? "true" : "false",
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/translations/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
