import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getServerPageSeo, resolvelanguage } from "@/lib/i18n-server";
import { getOpenGraphLocale } from "@/lib/locale";
import { buildSiteUrl, getServerSiteOrigin } from "@/lib/site-url";

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolvelanguage(
    cookieStore.get("vpn_language")?.value,
    headerStore.get("accept-language") || undefined,
  );
  const siteName = process.env.NEXT_PUBLIC_VPN_NAME || "VPN Service";
  const siteUrl = await getServerSiteOrigin();
  const seo = getServerPageSeo(lang, "subscription");

  return {
    title: `${seo.title} - ${siteName}`,
    description: seo.description,
    openGraph: {
      type: "website",
      locale: getOpenGraphLocale(lang),
      url: buildSiteUrl(siteUrl, "/subscription"),
      siteName,
      title: seo.title,
      description: seo.description,
      images: ["/icon.jpg"],
    },
    twitter: {
      card: "summary",
      title: seo.title,
      description: seo.description,
      images: ["/icon.jpg"],
      creator: siteName,
      site: siteName,
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function SubscriptionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
