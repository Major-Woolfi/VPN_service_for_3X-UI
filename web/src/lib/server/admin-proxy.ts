import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  fetchServerProfileResult,
  getBotApiBase,
  invalidateProfileCache,
  isTimeoutError,
  readCappedResponseText,
} from "./bot-proxy";
import { SESSION_COOKIE_NAME } from "../constants";
import { getClientIp } from "../rate-limit";
import { isCrossSiteRequest } from "./request-origin";

const REQUEST_TIMEOUT_MS = 10_000;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function sanitizePath(path: string): string {
  const cleaned = path
    .replace(/\.\./g, "")
    .replace(/\/+/g, "/")
    .replace(/[	\n\r]/g, "");
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

function extractSessionToken(request: NextRequest): string | null {
  const value = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return value && value.trim() ? value : null;
}

function isMutating(method: string | undefined): boolean {
  return MUTATING_METHODS.has((method || "").toUpperCase());
}

async function readUpstreamResponse(
  response: Response,
): Promise<{ data: unknown; malformed: boolean }> {
  const contentType = response.headers.get("content-type") || "";
  const text = await readCappedResponseText(response);
  if (text === null) return { data: { code: "bot_response_too_large" }, malformed: true };
  if (contentType.includes("application/json")) {
    try {
      const data: unknown = text ? JSON.parse(text) : null;
      return { data, malformed: data === null };
    } catch {
      return { data: null, malformed: true };
    }
  }
  return { data: { code: "bot_response_invalid" }, malformed: true };
}

interface VerifyAdminResult {
  isAdmin: boolean;
  status: number;
}

async function verifyAdmin(token: string): Promise<VerifyAdminResult> {
  try {
    // Для админ-доступа кэш профиля не используем: после снятия прав пользователь
    // не должен дорабатывать окно TTL. Проверка прав остаётся на боте и здесь.
    const result = await fetchServerProfileResult(token, true);
    const user = result.user;
    return {
      isAdmin:
        result.status === 200 &&
        !!user &&
        typeof user.is_admin === "boolean" &&
        user.is_admin === true,
      status: result.status,
    };
  } catch {
    return { isAdmin: false, status: 503 };
  }
}

function adminDeniedResponse(status: number): NextResponse {
  if (status === 401) {
    return NextResponse.json({ code: "unauthorized", auth_expired: true }, { status: 401 });
  }
  if (status >= 500) {
    return NextResponse.json({ code: "bot_api_unavailable" }, { status: 503 });
  }
  return NextResponse.json({ code: "forbidden" }, { status: 403 });
}

export async function proxyAdminRequest(
  request: NextRequest,
  path: string,
  init: RequestInit = {},
): Promise<NextResponse> {
  const token = extractSessionToken(request);
  const mutation = isMutating(init.method || request.method);

  if (!token) {
    return NextResponse.json({ code: "unauthorized" }, { status: 401 });
  }

  // Кросс-сайтные мутации отклоняются до обращения к боту.
  if (mutation && isCrossSiteRequest(request)) {
    return NextResponse.json({ code: "forbidden" }, { status: 403 });
  }

  const authorization = `Bearer ${token}`;

  try {
    const { isAdmin, status } = await verifyAdmin(token);

    if (!isAdmin) {
      return adminDeniedResponse(status);
    }

    const sanitized = sanitizePath(path);
    const headers = new Headers(init.headers);
    headers.set("Authorization", authorization);
    const clientIp = getClientIp(request.headers);
    if (clientIp !== "unknown") {
      headers.set("X-Real-IP", clientIp);
      headers.set("X-Forwarded-For", clientIp);
    }

    const response = await fetch(`${getBotApiBase()}${sanitized}`, {
      ...init,
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const { data, malformed } = await readUpstreamResponse(response);
    if (mutation && response.ok) invalidateProfileCache(token);

    const responseStatus = malformed ? 502 : response.status;
    return NextResponse.json(data, { status: responseStatus });
  } catch (err) {
    const isTimeout = isTimeoutError(err);

    return NextResponse.json(
      {
        code: isTimeout ? "bot_api_timeout" : "bot_api_unavailable",
      },
      { status: isTimeout ? 504 : 503 },
    );
  }
}
