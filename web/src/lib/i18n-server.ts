import { Constants } from "./constants";
import { formatTranslationText, resolveNestedString, type TranslationParams } from "./i18n-format";
import { SERVER_LANGUAGES } from "./i18n-generated";
import { fallbackText } from "./i18n";
import type { LegalDocument, TranslationData } from "./i18n-types";

export type { LegalDocument, Legalsection } from "./i18n-types";

export const LEGAL_DOCUMENT_KEYS = Constants.LEGAL_DOCUMENT_KEYS;

export type LegalDocumentKey = (typeof LEGAL_DOCUMENT_KEYS)[number];

export interface SiteCopy {
  siteDescription: string;
  siteTitle: string;
  twitterDescription: string;
  legal: Record<LegalDocumentKey, LegalDocument>;
}

export interface PageSeo {
  title: string;
  description: string;
}

function getDefaultLanguage(): string {
  const configured = process.env.NEXT_PUBLIC_DEFAULT_LANGUAGE;
  if (configured && SERVER_LANGUAGES[configured]) return configured;

  if (SERVER_LANGUAGES[Constants.DEFAULT_LANGUAGE]) return Constants.DEFAULT_LANGUAGE;

  const firstLanguage = Object.keys(SERVER_LANGUAGES)[0];
  if (firstLanguage) return firstLanguage;

  return Constants.DEFAULT_LANGUAGE;
}

const FALLBACK_LANG = getDefaultLanguage();
const VPN_NAME = process.env.NEXT_PUBLIC_VPN_NAME || Constants.FALLBACK_VPN_NAME;

function resolveTranslation(data: TranslationData | undefined, key: string): string | undefined {
  if (!data) return undefined;

  if (key.startsWith("buttons.")) {
    return resolveNestedString(data.buttons, key.replace("buttons.", ""));
  }
  if (key.startsWith("texts.")) {
    return resolveNestedString(data.texts, key.replace("texts.", ""));
  }
  if (key.startsWith("legal.")) {
    return resolveNestedString(data.legal || {}, key.replace("legal.", ""));
  }
  if (key.startsWith("seo.")) {
    return resolveNestedString(data.seo || {}, key.replace("seo.", ""));
  }
  if (key.startsWith("qa.")) {
    return resolveNestedString(data.qa || {}, key.replace("qa.", ""));
  }
  return undefined;
}

export function tServer(lang: string, key: string, params?: TranslationParams): string {
  const result =
    resolveTranslation(SERVER_LANGUAGES[lang], key) ||
    resolveTranslation(SERVER_LANGUAGES[FALLBACK_LANG], key) ||
    fallbackText(key);

  if (typeof result === "string") {
    return formatTranslationText(result, VPN_NAME, params);
  }
  return key;
}

export function getServerLanguageName(code: string): string {
  return SERVER_LANGUAGES[code]?.meta?.name || code;
}

export function getServerLanguages(): string[] {
  return Object.keys(SERVER_LANGUAGES);
}

function getLanguageQuality(params: string[]): number | undefined {
  const qualityParam = params.find((param) => /^\s*q\s*=/i.test(param));
  if (!qualityParam) return 1;

  const quality = Number(qualityParam.slice(qualityParam.indexOf("=") + 1).trim());
  if (!Number.isFinite(quality) || quality <= 0 || quality > 1) return undefined;
  return quality;
}

export function detectLanguage(acceptLanguage?: string): string {
  if (!acceptLanguage?.trim()) return FALLBACK_LANG;

  let bestLanguage = FALLBACK_LANG;
  let bestQuality = 0;

  for (const entry of acceptLanguage.split(",")) {
    const parts = entry.split(";");
    const language = parts[0]?.trim().split(/[-_]/)[0]?.toLowerCase();
    if (!language || !SERVER_LANGUAGES[language]) continue;

    const quality = getLanguageQuality(parts.slice(1));
    if (quality === undefined || quality <= bestQuality) continue;

    bestLanguage = language;
    bestQuality = quality;
  }

  return bestLanguage;
}

export function resolveLanguage(cookieLang?: string, acceptLanguage?: string): string {
  if (cookieLang && SERVER_LANGUAGES[cookieLang]) return cookieLang;
  return detectLanguage(acceptLanguage);
}

export function normalizeServerLanguage(value?: string): string {
  const code = value?.toLowerCase().split(/[-_]/)[0];
  return code && SERVER_LANGUAGES[code] ? code : FALLBACK_LANG;
}

function formatLegalDocument(doc: Partial<LegalDocument>): LegalDocument {
  return {
    title: formatTranslationText(doc.title || "", VPN_NAME),
    subtitle: formatTranslationText(doc.subtitle || "", VPN_NAME),
    effectiveDate: doc.effectiveDate || "",
    sections: Array.isArray(doc.sections)
      ? doc.sections.map((section) => ({
          title: formatTranslationText(section.title || "", VPN_NAME),
          content: formatTranslationText(section.content || "", VPN_NAME).replace(/\r?\n/g, "<br>"),
        }))
      : [],
  };
}

function buildFallbackLegal(): Record<LegalDocumentKey, LegalDocument> {
  const data = SERVER_LANGUAGES[FALLBACK_LANG] || {};
  return {
    tos: formatLegalDocument(data.legal?.tos || {}),
    privacy: formatLegalDocument(data.legal?.privacy || {}),
    offer: formatLegalDocument(data.legal?.offer || {}),
  };
}

const FALLBACK_LEGAL = buildFallbackLegal();

export function getServerLegalDocument(lang: string, key: LegalDocumentKey): LegalDocument {
  const fallback = FALLBACK_LEGAL[key];
  const doc = SERVER_LANGUAGES[lang]?.legal?.[key];
  if (!doc?.title) return fallback;

  const formatted = formatLegalDocument(doc);
  return {
    title: formatted.title || fallback.title,
    subtitle: formatted.subtitle || fallback.subtitle,
    effectiveDate: formatted.effectiveDate || fallback.effectiveDate,
    sections: formatted.sections.length > 0 ? formatted.sections : fallback.sections,
  };
}

export function getServerSiteCopy(language?: string): SiteCopy {
  const lang = normalizeServerLanguage(language);
  const data = SERVER_LANGUAGES[lang] || SERVER_LANGUAGES[FALLBACK_LANG];
  const fallbackData = SERVER_LANGUAGES[FALLBACK_LANG];

  const pick = (key: string): string => {
    const value = resolveTranslation(data, key);
    if (value !== undefined) return formatTranslationText(value, VPN_NAME);
    const fallbackValue = resolveTranslation(fallbackData, key);
    return fallbackValue !== undefined ? formatTranslationText(fallbackValue, VPN_NAME) : "";
  };

  return {
    siteDescription: pick("texts.siteDescription"),
    siteTitle: pick("texts.siteTitle"),
    twitterDescription: pick("texts.twitterDescription"),
    legal: {
      tos: getServerLegalDocument(lang, "tos"),
      privacy: getServerLegalDocument(lang, "privacy"),
      offer: getServerLegalDocument(lang, "offer"),
    },
  };
}

export function getServerPageSeo(language: string, page: string): PageSeo {
  const lang = normalizeServerLanguage(language);
  const data = SERVER_LANGUAGES[lang];
  const fallbackData = SERVER_LANGUAGES[FALLBACK_LANG];

  const pick = (suffix: string): string => {
    const key = `seo.${page}.${suffix}`;
    const value = resolveTranslation(data, key);
    if (value !== undefined) return formatTranslationText(value, VPN_NAME);
    const fallbackValue = resolveTranslation(fallbackData, key);
    return fallbackValue !== undefined ? formatTranslationText(fallbackValue, VPN_NAME) : "";
  };

  return {
    title: pick("title"),
    description: pick("description"),
  };
}
