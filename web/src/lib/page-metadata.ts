import type { Metadata } from "next";
import { cookies, headers } from "next/headers";

import { Constants } from "./constants";
import { getServerPageSeo, resolveLanguage } from "./i18n-server";
import { getOpenGraphLocale } from "./locale";
import { buildSiteUrl, getServerSiteOrigin } from "./site-url";

export const NO_INDEX_METADATA: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export async function createPageMetadata(page: string, indexed: boolean): Promise<Metadata> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolveLanguage(
    cookieStore.get(Constants.LANGUAGE_COOKIE)?.value,
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) || undefined,
  );
  const siteName = process.env.NEXT_PUBLIC_VPN_NAME || Constants.DEFAULT_SITE_NAME;
  const siteUrl = await getServerSiteOrigin();
  const seo = getServerPageSeo(lang, page);
  const robots = { index: indexed, follow: indexed };

  return {
    title: `${seo.title} - ${siteName}`,
    description: seo.description,
    openGraph: {
      type: Constants.OG_TYPE,
      locale: getOpenGraphLocale(lang),
      url: buildSiteUrl(siteUrl, `/${page}`),
      siteName,
      title: seo.title,
      description: seo.description,
      images: [Constants.OG_IMAGE_PATH],
    },
    twitter: {
      card: Constants.TWITTER_CARD,
      title: seo.title,
      description: seo.description,
      images: [Constants.OG_IMAGE_PATH],
      creator: siteName,
      site: siteName,
    },
    robots,
  };
}
