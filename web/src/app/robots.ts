import { MetadataRoute } from "next";

import { Routes } from "@/lib/constants";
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
          `${Routes.ADMIN}/`,
          Routes.LOGIN,
          Routes.REGISTER,
          Routes.SUBSCRIPTION,
          Routes.SUBSCRIBE,
          Routes.CLIENT,
          Routes.REFERRAL,
          Routes.SETTINGS,
          Routes.PROFILE,
          Routes.PAYMENT,
          Routes.BANNED,
        ],
        crawlDelay: 1,
      },
    ],
    ...(siteOrigin
      ? {
          sitemap: buildSiteUrl(siteOrigin, Routes.SITEMAP),
          host: new URL(siteOrigin).host,
        }
      : {}),
  };
}
