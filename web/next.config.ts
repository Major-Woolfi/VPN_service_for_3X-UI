import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// HSTS не зависит от NEXT_PUBLIC_SITE_URL: канонический origin нужен только для ссылок.
const isHstsEnabled = process.env.NODE_ENV === "production";

// Флаг PlaVER читается из .env на этапе сборки и инлайнится в клиентский бандл.
loadEnvConfig(process.cwd());
const isPlaverChecking = ["1", "true", "yes", "on"].includes(
  (process.env.PLAVER_CHECKING ?? "").trim().toLowerCase(),
);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_PLAVER_CHECKING: isPlaverChecking ? "true" : "false",
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-XSS-Protection",
            value: "0",
          },
          {
            key: "Referrer-Policy",
            value: "origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          ...(isHstsEnabled
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
