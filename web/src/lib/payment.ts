import { Constants, Routes } from "./constants";
import { safePaymentUrl } from "./safe-next";

const INLINE_EMAIL_METHODS: ReadonlySet<string> = new Set(["platega_sfp"]);
const POLLING_METHODS: ReadonlySet<string> = new Set(["platega_sfp"]);
const AUTO_CONFIRM_METHODS: ReadonlySet<string> = new Set(["platega_sfp", "lava"]);
const SUCCESS_STATUSES: ReadonlySet<string> = new Set([
  "accepted",
  "paid",
  "provider_paid",
  "confirmed",
]);
const FINAL_STATUSES: ReadonlySet<string> = new Set([
  "provider_canceled",
  "provider_rejected",
  "disputed",
  "partially_refunded",
  "chargebacked",
  "canceled",
  "expired",
  "rejected",
  "provider_error",
]);
const INTERNAL_CHECKOUT_PATHS: ReadonlySet<string> = new Set([Routes.LAVA, Routes.PLATEGA]);
const METHOD_LABEL_KEYS: Readonly<Record<string, string>> = {
  platega_sfp: "buttons.platega_sfp",
  lava: "buttons.lava",
  p2p: "texts.p2p",
  yoomoney: "buttons.payment_method_yoomoney",
};

function normalizeStatus(status: string): string {
  return status.trim().toLowerCase();
}

export function isValidPaymentEmail(value: string): boolean {
  return Constants.EMAIL_PATTERN.test(value);
}

export function requiresPaymentEmail(method: string): boolean {
  return INLINE_EMAIL_METHODS.has(method);
}

export function shouldPollPayment(method: string | undefined): boolean {
  return Boolean(method && POLLING_METHODS.has(method));
}

export function singlePaymentMethod<T extends string>(methods: readonly T[]): T | "" {
  return methods.length === 1 ? methods[0] : "";
}

export function isAutoConfirmedPayment(method: string | undefined): boolean {
  return Boolean(method && AUTO_CONFIRM_METHODS.has(method));
}

function internalCheckoutPath(value: string | undefined): string {
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("//")) {
    const path = value.split("?", 1)[0] ?? "";
    return INTERNAL_CHECKOUT_PATHS.has(path) ? value : "";
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !INTERNAL_CHECKOUT_PATHS.has(url.pathname)) return "";
    if (!url.searchParams.has("token")) return "";
    return `${url.pathname}${url.search}`;
  } catch {
    return "";
  }
}

export function isSbpPaymentLink(value: string | null | undefined): boolean {
  return safePaymentUrl(value) !== "#";
}

export function checkoutTimeLeftSeconds(
  expiresAt: string | null,
  serverTime: string | null,
): number {
  if (!expiresAt) return 0;
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(end)) return 0;
  const clientNow = Date.now();
  const serverNow = serverTime ? Date.parse(serverTime) : Number.NaN;
  const offset = Number.isFinite(serverNow) ? serverNow - clientNow : 0;
  return Math.max(0, Math.ceil((end - clientNow - offset) / 1000));
}

export function formatCheckoutCountdown(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function isInternalCheckoutUrl(value: string | undefined): boolean {
  return Boolean(internalCheckoutPath(value));
}

export function checkoutRedirectPath(value: string | undefined): string {
  return internalCheckoutPath(value);
}

export function isSuccessfulPaymentStatus(status: string): boolean {
  return SUCCESS_STATUSES.has(normalizeStatus(status));
}

export function isFinalPaymentStatus(status: string): boolean {
  return FINAL_STATUSES.has(normalizeStatus(status));
}

export function paymentMethodLabelKey(method: string | undefined): string {
  return (method && METHOD_LABEL_KEYS[method]) || "texts.payment_methods";
}
