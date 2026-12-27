import { MetadataRoute } from "next";

import { getFeaturesServer } from "@/lib/server/bot-data";
import { Routes } from "@/lib/constants";
import { buildSiteUrl, getServerSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteOrigin = await getServerSiteOrigin();
  if (!siteOrigin) return [];

  const features = await getFeaturesServer();
  const lastModified = new Date().toISOString().slice(0, 10);

  const routes: Array<{
    url: string;
    priority: number;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  }> = [
    { url: Routes.HOME, priority: 1.0, changeFrequency: "weekly" },
    { url: Routes.QA, priority: 0.8, changeFrequency: "monthly" },
    { url: Routes.TOS, priority: 0.5, changeFrequency: "monthly" },
    { url: Routes.PRIVACY, priority: 0.5, changeFrequency: "monthly" },
    { url: Routes.OFFER, priority: 0.4, changeFrequency: "monthly" },
    ...(features?.features.partner === true
      ? [{ url: Routes.PARTNER, priority: 0.8, changeFrequency: "monthly" as const }]
      : []),
    { url: Routes.LOGIN, priority: 0.3, changeFrequency: "monthly" },
    { url: Routes.REGISTER, priority: 0.3, changeFrequency: "monthly" },
    { url: Routes.SUBSCRIBE, priority: 0.6, changeFrequency: "monthly" },
    { url: Routes.CLIENT, priority: 0.4, changeFrequency: "monthly" },
    { url: Routes.SETTINGS, priority: 0.3, changeFrequency: "monthly" },
    { url: Routes.PROFILE, priority: 0.4, changeFrequency: "monthly" },
    { url: Routes.REFERRAL, priority: 0.4, changeFrequency: "monthly" },
  ];

  return routes.map((route) => ({
    url: buildSiteUrl(siteOrigin, route.url),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
