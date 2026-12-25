import { safePaymentUrl } from "./safe-next";

export interface SbpBank {
  name: string;
  logo: string;
  url: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readString(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function readMembers(value: unknown, depth = 0): unknown[] {
  if (depth > 4) return [];
  if (Array.isArray(value)) {
    const direct = value.filter((item) => {
      const row = asRecord(item);
      return Boolean(row && (row.name || row.Name) && (row.url || row.Url || row.URL));
    });
    if (direct.length) return direct;
    return value.flatMap((item) => readMembers(item, depth + 1));
  }
  const root = asRecord(value);
  if (!root) return [];
  for (const key of ["members", "Members", "model", "Model", "data", "Data", "result", "Result"]) {
    const nested = root[key];
    if (nested === undefined || nested === null) continue;
    const members = readMembers(nested, depth + 1);
    if (members.length) return members;
  }
  return [];
}

function isValidLogo(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "qr.nspk.ru" &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.pathname.startsWith("/proxyapp/logo/") &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export function resolveSbpBankUrl(value: string, paymentUrl: string): string | null {
  const safePayment = safePaymentUrl(paymentUrl);
  if (safePayment === "#" || !value || value.length > 2048) return null;

  let payment: URL;
  try {
    payment = new URL(safePayment);
  } catch {
    return null;
  }

  const templateSuffix = "{QRC_ID}{QUERY_STRING}";
  const hasTemplate = value.endsWith(templateSuffix);
  const templateBase = hasTemplate
    ? value.slice(0, -templateSuffix.length).replace(/\/+$/, "")
    : "";
  const resolved = hasTemplate ? `${templateBase}${payment.pathname}${payment.search}` : value;

  if (resolved.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(resolved)) return null;

  let target: URL;
  try {
    target = new URL(resolved);
  } catch {
    return null;
  }

  if (target.username || target.password || target.port || target.hash) return null;
  const paymentId = payment.pathname.split("/").filter(Boolean).at(-1) ?? "";
  if (!paymentId || !target.pathname.split("/").includes(paymentId)) return null;

  const isBankScheme = /^bank\d{12}:$/.test(target.protocol);
  if (isBankScheme) {
    if (target.hostname !== "qr.nspk.ru") return null;
  } else if (target.protocol !== "https:") {
    return null;
  }

  for (const [key, queryValue] of payment.searchParams) {
    if (!target.searchParams.getAll(key).includes(queryValue)) return null;
  }

  return resolved;
}

export function isValidSbpBankUrl(value: string, paymentUrl: string): boolean {
  return resolveSbpBankUrl(value, paymentUrl) !== null;
}

export function parseSbpBanks(value: unknown, paymentUrl: string): SbpBank[] {
  const banks: SbpBank[] = [];
  const seen = new Set<string>();

  for (const item of readMembers(value)) {
    const row = asRecord(item);
    if (!row) continue;

    const name = readString(row, "name", "Name");
    const logo = readString(row, "logo", "Logo");
    const url = readString(row, "url", "Url", "URL");

    if (!name || name.length > 128 || !isValidLogo(logo)) continue;
    const resolvedUrl = resolveSbpBankUrl(url, paymentUrl);
    if (!resolvedUrl || seen.has(resolvedUrl)) continue;

    seen.add(resolvedUrl);
    banks.push({ name, logo, url: resolvedUrl });
  }

  return banks;
}
