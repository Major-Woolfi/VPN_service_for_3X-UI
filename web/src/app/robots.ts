import { MetadataRoute } from "next";

import { buildSiteUrl, getServerSiteOrigin } from "@/lib/site-url";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteOrigin = await getServerSiteOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: [
          "/api/",
          "/admin/",
          "/login",
          "/register",
          "/subscription",
          "/subscribe",
          "/client",
          "/referral",
          "/settings",
          "/profile",
          "/payment",
          "/banned",
        ],
        crawlDelay: 1,
      },
    ],
    ...(siteOrigin
      ? {
          sitemap: buildSiteUrl(siteOrigin, "/sitemap.xml"),
          host: new URL(siteOrigin).host,
        }
      : {}),
  };
}
