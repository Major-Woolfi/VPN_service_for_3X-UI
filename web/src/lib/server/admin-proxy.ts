import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  fetchServerProfileResult,
  getBotApiBase,
  invalidateProfileCache,
  isTimeoutError,
  readCappedResponseText,
} from "./bot-proxy";
import { ApiCodes, Constants, HttpHeaders, SESSION_COOKIE_NAME } from "../constants";
import { getClientIp } from "../rate-limit";
import { isCrossSiteRequest } from "./request-origin";

const REQUEST_TIMEOUT_MS = Constants.ADMIN_REQUEST_TIMEOUT_MS;
const MUTATING_METHODS = new Set<string>(Constants.MUTATING_METHODS);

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
  const contentType = response.headers.get(HttpHeaders.CONTENT_TYPE) || "";
  const text = await readCappedResponseText(response);
  if (text === null) {
    return { data: { code: ApiCodes.BOT_RESPONSE_TOO_LARGE }, malformed: true };
  }
  if (contentType.includes(Constants.CONTENT_TYPE_JSON)) {
    try {
      const data: unknown = text ? JSON.parse(text) : null;
      return { data, malformed: data === null };
    } catch {
      return { data: null, malformed: true };
    }
  }
  return { data: { code: ApiCodes.BOT_RESPONSE_INVALID }, malformed: true };
}

interface VerifyAdminResult {
  isAdmin: boolean;
  status: number;
}

async function verifyAdmin(token: string): Promise<VerifyAdminResult> {
  try {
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
    return NextResponse.json({ code: ApiCodes.UNAUTHORIZED, auth_expired: true }, { status: 401 });
  }
  if (status >= 500) {
    return NextResponse.json({ code: ApiCodes.BOT_API_UNAVAILABLE }, { status: 503 });
  }
  return NextResponse.json({ code: ApiCodes.FORBIDDEN }, { status: 403 });
}

export async function proxyAdminRequest(
  request: NextRequest,
  path: string,
  init: RequestInit = {},
): Promise<NextResponse> {
  const token = extractSessionToken(request);
  const mutation = isMutating(init.method || request.method);

  if (!token) {
    return NextResponse.json({ code: ApiCodes.UNAUTHORIZED }, { status: 401 });
  }

  if (mutation && isCrossSiteRequest(request)) {
    return NextResponse.json({ code: ApiCodes.FORBIDDEN }, { status: 403 });
  }

  const authorization = `Bearer ${token}`;

  try {
    const { isAdmin, status } = await verifyAdmin(token);

    if (!isAdmin) {
      return adminDeniedResponse(status);
    }

    const sanitized = sanitizePath(path);
    const headers = new Headers(init.headers);
    headers.set(HttpHeaders.AUTHORIZATION, authorization);
    const clientIp = getClientIp(request.headers);
    if (clientIp !== "unknown") {
      headers.set(HttpHeaders.X_REAL_IP, clientIp);
      headers.set(HttpHeaders.X_FORWARDED_FOR, clientIp);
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
    return NextResponse.json(data, {
      status: responseStatus,
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (err) {
    const isTimeout = isTimeoutError(err);

    return NextResponse.json(
      {
        code: isTimeout ? ApiCodes.BOT_API_TIMEOUT : ApiCodes.BOT_API_UNAVAILABLE,
      },
      { status: isTimeout ? 504 : 503 },
    );
  }
}
