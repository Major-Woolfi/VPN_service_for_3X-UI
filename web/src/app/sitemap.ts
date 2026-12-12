import { MetadataRoute } from "next";

import { getFeaturesServer } from "@/lib/server/bot-data";
import { buildSiteUrl, getServerSiteOrigin } from "@/lib/site-url";

// Карта генерируется по живым фичам бота, поэтому не пререндерится на этапе сборки.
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
    { url: "/", priority: 1.0, changeFrequency: "weekly" },
    ...(features?.features.partner === true
      ? [{ url: "/partner", priority: 0.8, changeFrequency: "monthly" as const }]
      : []),
    { url: "/qa", priority: 0.8, changeFrequency: "monthly" },
    { url: "/tos", priority: 0.5, changeFrequency: "monthly" },
    { url: "/privacy", priority: 0.5, changeFrequency: "monthly" },
    { url: "/offer", priority: 0.4, changeFrequency: "monthly" },
  ];

  return routes.map((route) => ({
    url: buildSiteUrl(siteOrigin, route.url),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
