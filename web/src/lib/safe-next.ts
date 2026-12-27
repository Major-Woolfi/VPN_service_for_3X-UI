import { Constants } from "./constants";

const SAFE_NEXT_BASE = Constants.SAFE_NEXT_BASE;
const SFP_PAYMENT_HOST = Constants.SFP_PAYMENT_HOST;
const SFP_PAYMENT_QUERY_KEYS = new Set<string>(Constants.SFP_PAYMENT_QUERY_KEYS);
const SFP_PAYMENT_QUERY_VALUE = Constants.SFP_PAYMENT_QUERY_VALUE;
const MAX_RAW_INPUT_LENGTH = 2048;

function isUnsafeRawInput(value: string): boolean {
  return value.includes("\\") || /%5c/i.test(value) || /[\u0000-\u001f\u007f]/.test(value);
}

export function safeHref(value: string | null | undefined, fallback = "#"): string {
  if (!value || value.length > MAX_RAW_INPUT_LENGTH) return fallback;
  if (isUnsafeRawInput(value)) return fallback;
  if (value.startsWith("/")) return value.startsWith("//") ? fallback : value;

  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return value;
  } catch {
    return fallback;
  }
  return fallback;
}

export function safePaymentUrl(value: string | null | undefined): string {
  if (!value || value.length > MAX_RAW_INPUT_LENGTH) return "#";
  if (isUnsafeRawInput(value)) return "#";

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "#";
  }
  if (url.protocol !== "https:" || url.hostname !== SFP_PAYMENT_HOST) return "#";
  if (url.username || url.password || url.port || url.hash) return "#";

  const authority = value.slice(value.indexOf("//") + 2).split(/[/?#]/, 1)[0] ?? "";
  if (authority.includes(":")) return "#";

  for (const [key, paramValue] of url.searchParams) {
    if (!SFP_PAYMENT_QUERY_KEYS.has(key) || !SFP_PAYMENT_QUERY_VALUE.test(paramValue)) {
      return "#";
    }
  }
  for (const key of SFP_PAYMENT_QUERY_KEYS) {
    if (!url.searchParams.has(key)) return "#";
  }
  return value;
}

export function safeExternalUrl(value: string | null | undefined): string {
  if (!value || value.length > MAX_RAW_INPUT_LENGTH) return "";
  if (isUnsafeRawInput(value)) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return value;
  } catch {
    return "";
  }
}

export function safePaymentLink(value: string | null | undefined): string {
  const strict = safePaymentUrl(value);
  return strict === "#" ? safeExternalUrl(value) : strict;
}

export function safeNextPath(value: string | null, fallback: string): string {
  if (!value || value.length > MAX_RAW_INPUT_LENGTH) return fallback;
  if (isUnsafeRawInput(value)) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;

  try {
    const url = new URL(value, SAFE_NEXT_BASE);
    if (url.origin !== SAFE_NEXT_BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
