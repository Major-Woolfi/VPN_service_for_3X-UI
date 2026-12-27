import { Constants } from "./constants";
import { formatTranslationText, resolveNestedString, type TranslationParams } from "./i18n-format";
import { LANGUAGES } from "./i18n-generated";
import type { TranslationData } from "./i18n-types";

export { TranslationData };

function getDefaultLanguage(): string {
  const configured = process.env.NEXT_PUBLIC_DEFAULT_LANGUAGE;
  if (configured && LANGUAGES[configured]) return configured;

  if (LANGUAGES[Constants.DEFAULT_LANGUAGE]) return Constants.DEFAULT_LANGUAGE;

  const firstLanguage = Object.keys(LANGUAGES)[0];
  if (!firstLanguage) throw new Error("No languages configured");
  return firstLanguage;
}

const FALLBACK_LANG = getDefaultLanguage();
const VPN_NAME = process.env.NEXT_PUBLIC_VPN_NAME || Constants.FALLBACK_VPN_NAME;
let currentLang = FALLBACK_LANG;

const LANGUAGE_STORAGE_KEY = Constants.LANGUAGE_COOKIE;

function getCookieValue(key: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${key}=`);
    if (parts.length !== 2) return null;
    const rawValue = parts[1]?.split(";")[0];
    if (rawValue === undefined) return null;
    return decodeURIComponent(rawValue);
  } catch {
    return null;
  }
}

function initCurrentLang(): void {
  if (typeof window !== "undefined") {
    const cookieLang = getCookieValue(LANGUAGE_STORAGE_KEY);
    if (cookieLang && LANGUAGES[cookieLang]) {
      currentLang = cookieLang;
      return;
    }
    try {
      const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (stored && LANGUAGES[stored]) {
        currentLang = stored;
      }
    } catch {}
  }
}

initCurrentLang();

export function getCurrentLang(): string {
  return currentLang;
}

export function setCurrentLang(lang: string): boolean {
  if (!LANGUAGES[lang]) return false;

  const changed = currentLang !== lang;
  currentLang = lang;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {}
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LANGUAGE_STORAGE_KEY}=${encodeURIComponent(
      lang,
    )}; path=/; max-age=31536000; samesite=lax${secure}`;

    if (changed) {
      window.dispatchEvent(new CustomEvent(Constants.LANGUAGE_CHANGE_EVENT, { detail: { lang } }));
    }
  }

  return true;
}

export function setsLanguage(lang: string): boolean {
  if (!LANGUAGES[lang]) return false;
  if (typeof window !== "undefined") currentLang = lang;
  return true;
}

export function syncLangFromDb(lang: string): boolean {
  return setCurrentLang(lang);
}

function resolveTranslation(data: TranslationData | undefined, key: string): unknown {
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
    const qaData = data.qa;
    if (!qaData) return undefined;
    const nestedKey = key.replace("qa.", "");
    if (nestedKey === "category") {
      return qaData.category;
    }
    return resolveNestedString(qaData, nestedKey);
  }
  return undefined;
}

export function t(key: string, params?: TranslationParams, langOverride?: string): string {
  const lang = langOverride && LANGUAGES[langOverride] ? langOverride : getCurrentLang();
  const current = resolveTranslation(LANGUAGES[lang], key);
  const fallback = resolveTranslation(LANGUAGES[FALLBACK_LANG], key);

  const result =
    (typeof current === "string" ? current : undefined) ??
    (typeof fallback === "string" ? fallback : undefined) ??
    fallbackText(key);

  return formatTranslationText(result, VPN_NAME, params);
}

function fallbackText(key: string): string {
  return key;
}

export { fallbackText };

export function tObject(key: string, langOverride?: string): unknown {
  const lang = langOverride && LANGUAGES[langOverride] ? langOverride : getCurrentLang();
  const result =
    resolveTranslation(LANGUAGES[lang], key) || resolveTranslation(LANGUAGES[FALLBACK_LANG], key);
  return result;
}

export function tHtml(key: string, params?: TranslationParams, langOverride?: string): string {
  const text = t(key, params, langOverride);
  return text.replace(/\r?\n/g, "<br>");
}

const DAYS_PER_YEAR = Constants.DAYS_PER_MONTH * Constants.MONTHS_PER_YEAR;

function yearPluralKey(years: number, lang: string): string {
  if (lang === "ru" || lang === "be") {
    if (years % 10 === 1 && years % 100 !== 11) return "texts.duration_year_many";
    if (years % 10 >= 2 && years % 10 <= 4 && (years % 100 < 12 || years % 100 > 14)) {
      return "texts.duration_year_many";
    }
    return "texts.duration_year_many";
  }
  if (lang === "pl") {
    if (years === 1) return "texts.duration_year_many";
    if (years % 10 >= 2 && years % 10 <= 4 && (years % 100 < 12 || years % 100 > 14)) {
      return "texts.duration_year_many";
    }
    return "texts.duration_year_many";
  }
  return years === 1 ? "texts.duration_year_many" : "texts.duration_year_many";
}

export function formatTariffDuration(days: number, langOverride?: string): string {
  const lang = langOverride && LANGUAGES[langOverride] ? langOverride : getCurrentLang();
  const totalDays = Math.max(0, Math.trunc(days) || 0);
  if (totalDays > 0 && totalDays % DAYS_PER_YEAR === 0) {
    const years = totalDays / DAYS_PER_YEAR;
    return t(yearPluralKey(years, lang), { years }, lang);
  }
  return t("texts.duration_days", { days: totalDays }, lang);
}

export function formatTariffTraffic(
  value: number,
  perMonth: boolean,
  langOverride?: string,
): string {
  if (value <= 0) return t("texts.unlimited", undefined, langOverride);
  const TB = 1024;
  if (value >= TB && value % TB === 0) {
    const key = perMonth ? "texts.traffic_tb_per_month" : "texts.traffic_tb";
    return t(key, { value: value / TB }, langOverride);
  }
  const key = perMonth ? "texts.traffic_gb_per_month" : "texts.traffic_gb";
  return t(key, { value }, langOverride);
}

export function formatLocalizedDate(value: string, langOverride?: string): string {
  const raw = String(value || "").trim();
  if (!raw) return t("texts.not_specified", undefined, langOverride);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const lang = langOverride && LANGUAGES[langOverride] ? langOverride : getCurrentLang();
  return date.toLocaleDateString(lang);
}

export function formatPercent(value: number, langOverride?: string): string {
  const lang = langOverride && LANGUAGES[langOverride] ? langOverride : getCurrentLang();
  return new Intl.NumberFormat(lang, {
    style: "percent",
    maximumFractionDigits: 2,
  }).format((Number(value) || 0) / 100);
}

export function getLanguageDisplayName(code: string): string {
  const data = LANGUAGES[code];
  return data?.meta?.name || code;
}

export function getAvailableLanguages(): string[] {
  return Object.keys(LANGUAGES);
}
