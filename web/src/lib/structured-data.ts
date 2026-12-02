import { SERVER_languages } from "./i18n-generated";
import {
  getServerLanguages,
  getServerPageSeo,
  normalizeServerlanguage,
  getServerSiteCopy,
} from "./i18n-server";
import { getConfiguredSiteOrigin } from "./site-url";

const SITE_NAME = process.env.NEXT_PUBLIC_VPN_NAME || "VPN";
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
const ORGANIZATION_FOUNDING_DATE = process.env.NEXT_PUBLIC_FOUNDING_DATE || "2026-01-10";
const ORGANIZATION_SOCIAL_PROFILES = (process.env.NEXT_PUBLIC_SOCIAL_PROFILES || "")
  .split(",")
  .map((profile) => profile.trim())
  .filter(Boolean);
// Список языков берётся из переводов, чтобы не расходиться с языками проекта.
const STRUCTURED_DATA_LANGUAGES = getServerLanguages();

interface PriceRange {
  low: number;
  high: number;
  currency: string;
}

function replacePlaceholders(text: string, params?: Record<string, string | number>): string {
  let result = text.replace(/\{vpnName\}/g, SITE_NAME);
  result = result.replace(/\{siteName\}/g, SITE_NAME);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      const escapedK = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(`\\{${escapedK}\\}`, "g"), () => String(v));
    });
  }
  return result;
}

function getFAQFromTranslations(lang: string) {
  const data = SERVER_languages[lang];
  if (!data?.qa?.category) return [];

  const sections = [];
  const qaCategory = data.qa.category as Record<
    string,
    { title?: string; content?: Record<string, { question: string; answer: string }> }
  >;

  for (const [categoryKey, categoryData] of Object.entries(qaCategory)) {
    if (!categoryData?.content) continue;

    const questions = [];
    for (const [, qData] of Object.entries(categoryData.content)) {
      if (qData.question && qData.answer) {
        questions.push({
          question: replacePlaceholders(qData.question),
          answer: replacePlaceholders(qData.answer),
        });
      }
    }

    if (questions.length > 0) {
      sections.push({
        title: categoryData.title || categoryKey,
        questions,
      });
    }
  }

  return sections;
}

export function generateJsonLd(
  language?: string,
  pageType:
    | "home"
    | "qa"
    | "partner"
    | "client"
    | "tos"
    | "privacy"
    | "offer"
    | "login"
    | "register"
    | "profile"
    | "settings"
    | "payment"
    | "subscription"
    | "referral"
    | "co-owners"
    | "subscribe"
    | "banned"
    | "admin" = "home",
  path?: string,
  priceRange?: PriceRange,
  siteOrigin?: string,
) {
  const SITE_URL = (siteOrigin ?? getConfiguredSiteOrigin() ?? "").replace(/\/+$/, "");
  const hasSiteUrl = SITE_URL.length > 0;
  const PRIVATE_PAGE_TYPES = new Set([
    "login",
    "register",
    "client",
    "profile",
    "settings",
    "payment",
    "subscription",
    "subscribe",
    "referral",
    "co-owners",
    "banned",
    "admin",
  ]);
  const isPrivatePage = PRIVATE_PAGE_TYPES.has(pageType);
  const normalizedlanguage = normalizeServerlanguage(language);
  const copy = getServerSiteCopy(normalizedlanguage);
  const faqsections = getFAQFromTranslations(normalizedlanguage);
  const pageUrl = path ? `${SITE_URL}${path}` : SITE_URL;
  const seoKey =
    pageType === "co-owners" ? "coOwners" : pageType === "subscribe" ? "subscription" : pageType;
  const pageSeo = getServerPageSeo(normalizedlanguage, seoKey);
  const lowPrice = priceRange ? String(priceRange.low) : "200";
  const highPrice = priceRange ? String(priceRange.high) : "5000";
  const priceCurrency = priceRange?.currency || "RUB";

  const faqItems = faqsections.flatMap((section) =>
    section.questions.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: q.answer,
      },
    })),
  );

  const baseGraph = [
    {
      "@type": "Organization",
      ...(hasSiteUrl
        ? { "@id": `${SITE_URL}/#organization`, url: SITE_URL, logo: `${SITE_URL}/icon.jpg` }
        : {}),
      name: SITE_NAME,
      foundingDate: ORGANIZATION_FOUNDING_DATE,
      ...(ORGANIZATION_SOCIAL_PROFILES.length > 0 ? { sameAs: ORGANIZATION_SOCIAL_PROFILES } : {}),
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        availableLanguage: STRUCTURED_DATA_LANGUAGES,
        ...(SUPPORT_EMAIL ? { email: SUPPORT_EMAIL } : {}),
      },
    },
    {
      "@type": "WebSite",
      ...(hasSiteUrl ? { "@id": `${SITE_URL}/#website`, url: SITE_URL } : {}),
      name: SITE_NAME,
      description: copy.siteDescription,
      ...(hasSiteUrl ? { publisher: { "@id": `${SITE_URL}/#organization` } } : {}),
      inLanguage: STRUCTURED_DATA_LANGUAGES,
      ...(hasSiteUrl
        ? {
            potentialAction: {
              "@type": "SearchAction",
              target: {
                "@type": "EntryPoint",
                urlTemplate: `${SITE_URL}/qa?search={search_term_string}`,
              },
              "query-input": "required name=search_term_string",
            },
          }
        : {}),
    },
    {
      "@type": "WebPage",
      ...(hasSiteUrl && !isPrivatePage ? { "@id": `${pageUrl}#webpage`, url: pageUrl } : {}),
      name:
        pageType === "home" || isPrivatePage
          ? SITE_NAME
          : pageSeo.title || copy.siteTitle || SITE_NAME,
      ...(hasSiteUrl && !isPrivatePage
        ? {
            isPartOf: { "@id": `${SITE_URL}/#website` },
            about: { "@id": `${SITE_URL}/#organization` },
            ...(pageType === "qa" ? { mainEntity: { "@id": `${SITE_URL}/qa#faqpage` } } : {}),
          }
        : {}),
      inLanguage: normalizedlanguage,
    },
  ];

  // Без канонического origin любые абсолютные URL в JSON-LD были бы относительными.
  if (!hasSiteUrl || isPrivatePage) {
    return { "@context": "https://schema.org", "@graph": baseGraph };
  }

  const pageSpecificGraph = [];

  switch (pageType) {
    case "home":
      pageSpecificGraph.push({
        "@type": "ItemList",
        "@id": `${SITE_URL}#features`,
        itemListElement: Object.entries(SERVER_languages[normalizedlanguage]?.texts || {})
          .filter(([k]) => k.startsWith("feature_"))
          .slice(0, 10)
          .map(([, v], i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: replacePlaceholders(v as string),
          })),
      });
      break;

    case "qa":
      pageSpecificGraph.push({
        "@type": "FAQPage",
        "@id": `${SITE_URL}/qa#faqpage`,
        mainEntity: faqItems,
      });
      break;

    case "partner":
      pageSpecificGraph.push({
        "@type": "Service",
        "@id": `${SITE_URL}/partner#service`,
        name:
          pageSeo.title ||
          SERVER_languages[normalizedlanguage]?.texts?.partner_program ||
          SITE_NAME,
        description:
          pageSeo.description ||
          SERVER_languages[normalizedlanguage]?.texts?.partner_program_text ||
          copy.siteDescription,
        provider: { "@id": `${SITE_URL}/#organization` },
        serviceType: "Affiliate Program",
        areaServed: "Worldwide",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "RUB",
          availability: "https://schema.org/InStock",
        },
      });
      break;
  }

  // Универсальные Product/Service нужны только публичным страницам.
  if (!isPrivatePage) {
    pageSpecificGraph.push({
      "@type": "Product",
      "@id": `${SITE_URL}/#product`,
      name: copy.siteTitle || SITE_NAME,
      description: copy.siteDescription,
      brand: { "@type": "Brand", name: SITE_NAME },
      category: "VPN Service",
      offers: {
        "@type": "AggregateOffer",
        priceCurrency,
        lowPrice,
        highPrice,
        availability: "https://schema.org/InStock",
        seller: { "@id": `${SITE_URL}/#organization` },
      },
    });

    pageSpecificGraph.push({
      "@type": "Service",
      "@id": `${SITE_URL}/#service`,
      name: SITE_NAME,
      description: copy.siteDescription,
      provider: { "@id": `${SITE_URL}/#organization` },
      serviceType: "VPN",
      areaServed: "Worldwide",
      availableChannel: {
        "@type": "ServiceChannel",
        serviceUrl: SITE_URL,
        ...(SUPPORT_EMAIL ? { serviceEmail: SUPPORT_EMAIL } : {}),
        availableLanguage: STRUCTURED_DATA_LANGUAGES,
      },
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [...baseGraph, ...pageSpecificGraph],
  };
}

export function generateJsonLdScript(
  language?: string,
  pageType?:
    | "home"
    | "qa"
    | "partner"
    | "client"
    | "tos"
    | "privacy"
    | "offer"
    | "login"
    | "register"
    | "profile"
    | "settings"
    | "payment"
    | "subscription"
    | "referral"
    | "co-owners"
    | "subscribe"
    | "banned"
    | "admin"
    | undefined,
  path?: string,
  priceRange?: PriceRange,
  siteOrigin?: string,
) {
  const json = JSON.stringify(
    generateJsonLd(language, pageType, path, priceRange, siteOrigin),
  ).replace(/</g, "\\u003c");
  return { __html: json };
}
