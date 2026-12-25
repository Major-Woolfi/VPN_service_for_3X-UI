import { NextRequest, NextResponse } from "next/server";

import { parseSbpBanks } from "@/lib/sbp-banks";
import { safePaymentUrl } from "@/lib/safe-next";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SBP_WIDGET_URL = "https://widget.cbrpay.ru/v1/members";
const SBP_WIDGET_QR_URL = "https://widget.cbrpay.ru/v1/members/qr";
const SBP_WIDGET_CLIENT = "www.phantom.syberia.network";
const MAX_BODY_BYTES = 8_192;
const MAX_RESPONSE_BYTES = 1_048_576;
const REQUEST_TIMEOUT_MS = 10_000;

const PLATFORMS = new Set(["android", "ios", "desktop"]);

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
  const platform = typeof fields.platform === "string" ? fields.platform : "";
  const safePayment = safePaymentUrl(paymentUrl);

  if (safePayment === "#") return jsonError("invalid_payment_url", 400);
  if (!PLATFORMS.has(platform)) return jsonError("invalid_platform", 400);

  try {
    const headers = {
      Accept: "application/json",
      "X-CLIENT": SBP_WIDGET_CLIENT,
      "X-PLATFORM": platform,
    };
    const endpoints = [
      { url: SBP_WIDGET_URL, payload: safePayment },
      { url: SBP_WIDGET_QR_URL, payload: "" },
    ];
    let banks: ReturnType<typeof parseSbpBanks> = [];

    for (const endpoint of endpoints) {
      try {
        const requestHeaders = new Headers(headers);
        if (endpoint.payload) requestHeaders.set("X-PAYLOAD", endpoint.payload);
        const response = await fetch(endpoint.url, {
          method: "GET",
          headers: requestHeaders,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!response.ok) continue;
        const raw = await readResponseBody(response);
        if (raw === null) continue;
        let providerData: unknown;
        try {
          providerData = JSON.parse(raw);
        } catch {
          continue;
        }
        banks = parseSbpBanks(providerData, safePayment);
        if (banks.length) break;
      } catch {
        continue;
      }
    }

    if (!banks.length) return jsonError("sbp_banks_unavailable", 502);

    return NextResponse.json(
      { banks },
      { headers: { "Cache-Control": "no-store, private", Vary: "Origin" } },
    );
  } catch {
    return jsonError("sbp_provider_unavailable", 502);
  }
}
