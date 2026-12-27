import { NextRequest, NextResponse } from "next/server";

import { safePaymentUrl } from "@/lib/safe-next";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NSPK_MEMBERS_URL = "https://qr.nspk.ru/proxyapp/c2bmembers.json";
const MAX_BODY_BYTES = 8_192;
const MAX_RESPONSE_BYTES = 1_048_576;
const REQUEST_TIMEOUT_MS = 10_000;

// Кэш справочника НСПК на 12 часов
let nspkCache: { banks: SfpBankInfo[]; fetchedAt: number } | null = null;
const NSPK_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface SfpBankInfo {
  name: string;
  logo: string;
  url: string; // полная ссылка на оплату (с подставленным webClientUrl или исходный qr.nspk.ru)
  webClientUrl: string;
  webClientActive: boolean;
}

function jsonError(code: string, status: number): NextResponse {
  return NextResponse.json(
    { code },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function readResponseBody(response: Response): Promise<string | null> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) return null;

  const reader = response.body?.getReader();
  if (!reader) return null;

  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(body);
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

function readBoolean(row: Record<string, unknown>, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      const v = value.trim().toLowerCase();
      if (v === "true" || v === "1") return true;
      if (v === "false" || v === "0") return false;
    }
    if (typeof value === "number") return value !== 0;
  }
  return false;
}

function readMembers(value: unknown, depth = 0): unknown[] {
  if (depth > 4) return [];
  if (Array.isArray(value)) {
    const direct = value.filter((item) => {
      const row = asRecord(item);
      return Boolean(row && (row.name || row.Name));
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
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}

/**
 * Строит ссылку на оплату для банка.
 * Заменяет префикс "https://qr.nspk.ru" на webClientUrl банка.
 * Остаток ссылки (QRCID + query) остаётся байт-в-байт, query не пересобирается.
 */
function buildBankPaymentUrl(bankWebClientUrl: string, paymentUrl: string): string | null {
  if (!bankWebClientUrl || !paymentUrl) return null;

  try {
    const payment = new URL(paymentUrl);
    const paymentStr = payment.toString();
    const prefix = "https://qr.nspk.ru";

    if (!paymentStr.startsWith(prefix)) return null;

    const remainder = paymentStr.slice(prefix.length);
    let bankUrl = bankWebClientUrl.trim();
    // Убираем завершающий слэш у банковского домена, чтобы не было двойного //
    while (bankUrl.endsWith("/")) bankUrl = bankUrl.slice(0, -1);

    return `${bankUrl}${remainder}`;
  } catch {
    return null;
  }
}

async function fetchNspkMembers(): Promise<SfpBankInfo[]> {
  try {
    const response = await fetch(NSPK_MEMBERS_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return [];

    const raw = await readResponseBody(response);
    if (raw === null) return [];

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }

    const banks: SfpBankInfo[] = [];
    for (const item of readMembers(data)) {
      const row = asRecord(item);
      if (!row) continue;

      const name = readString(row, "name", "Name");
      const logo = readString(row, "logo", "Logo");
      const webClientUrl = readString(row, "webClientUrl", "WebClientUrl", "web_client_url");
      const webClientActive = readBoolean(row, "isWebClientActive", "IsWebClientActive", "is_web_client_active");

      if (!name || !isValidLogo(logo)) continue;

      banks.push({
        name,
        logo,
        url: "", // заполнится ниже
        webClientUrl,
        webClientActive,
      });
    }

    return banks;
  } catch {
    return [];
  }
}

async function getNspkBanks(): Promise<SfpBankInfo[]> {
  const now = Date.now();
  if (nspkCache && now - nspkCache.fetchedAt < NSPK_CACHE_TTL_MS) {
    return nspkCache.banks;
  }

  const banks = await fetchNspkMembers();
  nspkCache = { banks, fetchedAt: now };
  return banks;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return jsonError("origin_not_allowed", 403);
      }
    } catch {
      return jsonError("origin_not_allowed", 403);
    }
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonError("invalid_content_type", 415);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonError("request_too_large", 413);
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return jsonError("request_too_large", 413);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonError("invalid_request", 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("invalid_request", 400);
  }

  const fields = body as Record<string, unknown>;
  const paymentUrl = typeof fields.paymentUrl === "string" ? fields.paymentUrl : "";
  const safePayment = safePaymentUrl(paymentUrl);

  if (safePayment === "#") return jsonError("invalid_payment_url", 400);

  try {
    const nspkBanks = await getNspkBanks();

    const banks = nspkBanks.map((bank) => {
      const url = bank.webClientUrl && bank.webClientActive
        ? buildBankPaymentUrl(bank.webClientUrl, safePayment) ?? ""
        : "";

      return {
        name: bank.name,
        logo: bank.logo,
        url,
        webClientUrl: bank.webClientUrl,
        webClientActive: bank.webClientActive,
      };
    }).filter((b) => b.url);

    return NextResponse.json(
      { banks },
      { headers: { "Cache-Control": "no-store, private", Vary: "Origin" } },
    );
  } catch {
    return jsonError("sfp_provider_unavailable", 502);
  }
}
