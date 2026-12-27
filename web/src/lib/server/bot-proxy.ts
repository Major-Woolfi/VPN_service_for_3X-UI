import "server-only";

import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import type { SanitizedUser } from "../types";
import { ApiCodes, Constants, HttpHeaders, SESSION_COOKIE_NAME } from "../constants";
import { getClientIp } from "../rate-limit";
import { isCrossSiteRequest } from "./request-origin";
import { getPurchaseRestrictionCode } from "../purchase-access";

export { SESSION_COOKIE_NAME };
export const UPSTREAM_TIMEOUT_MS = Constants.UPSTREAM_TIMEOUT_MS;
export const DEFAULT_SESSION_MAX_AGE = Constants.DEFAULT_SESSION_MAX_AGE_SEC;
export const MAX_REQUEST_BODY_BYTES = Constants.MAX_REQUEST_BODY_BYTES;
const MAX_UPSTREAM_RESPONSE_BYTES = Constants.MAX_UPSTREAM_RESPONSE_BYTES;
const PROFILE_CACHE_TTL_MS = Constants.PROFILE_CACHE_TTL_MS;
const PROFILE_CACHE_MAX_ENTRIES = Constants.PROFILE_CACHE_MAX_ENTRIES;
const LOCAL_BOT_HOSTS = new Set<string>(Constants.LOCAL_BOT_HOSTS);
// Только создание платежей и сессий зависит от роли.
// Оплата по одноразовому токену (/payments/lava/fingerprint, /payments/lava/checkout)
// работает без авторизации и вне зависимости от роли текущего пользователя.
const RESTRICTED_PURCHASE_PATHS = new Set([
  "/payments/create-checkout",
  "/payments/lava/session",
  "/subscription/trial",
]);

export function isTimeoutError(err: unknown): boolean {
  return err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
}

function isLocalBotHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (LOCAL_BOT_HOSTS.has(host)) return true;
  return !host.includes(".") && !host.includes(":");
}

export function getBotApiBase(): string {
  const configured = process.env.BOT_API_URL?.trim();
  if (!configured) return "";
  try {
    const url = new URL(configured);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (
      process.env.NODE_ENV === "production" &&
      url.protocol === "http:" &&
      !isLocalBotHost(url.hostname)
    ) {
      return "";
    }
    return configured.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
  } catch {
    return "";
  }
}

export function sanitizeApiPath(segments: string[]): string {
  const starts: string[] = [];
  for (const raw of segments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      continue;
    }
    const segment = decoded.replace(/[^A-Za-z0-9_.\-~]/g, "").replace(/\.{2,}/g, ".");
    if (segment && segment !== "." && segment !== "..") {
      starts.push(segment);
    }
  }
  return `/${starts.join("/")}`;
}

export function readSessionToken(request: NextRequest): string | null {
  const value = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return value && value.trim() ? value : null;
}

export function setSessionCookie(response: NextResponse, token: string, maxAge: number): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

function splitSetCookieHeader(value: string): string[] {
  return value.split(/,(?=\s*[!#$%&'*+\-.^_`|~0-9A-Za-z]+\s*=)/);
}

function readUpstreamSetCookies(response: Response): string[] {
  if (typeof response.headers.getSetCookie === "function") {
    return response.headers.getSetCookie() || [];
  }
  const combined = response.headers.get(HttpHeaders.SET_COOKIE);
  return combined ? splitSetCookieHeader(combined) : [];
}

function extractUpstreamSession(
  response: Response,
): { token: string; maxAge: number } | { clear: true } | null {
  const sessionCookie = readUpstreamSetCookies(response).find((entry) => {
    const separator = entry.indexOf("=");
    return separator > 0 && entry.slice(0, separator).trim() === SESSION_COOKIE_NAME;
  });
  if (!sessionCookie) return null;

  const separator = sessionCookie.indexOf("=");
  let value: string;
  try {
    value = decodeURIComponent(sessionCookie.slice(separator + 1).split(";")[0] || "").trim();
  } catch {
    return { clear: true };
  }
  if (!value) return { clear: true };

  const maxAgeMatch = /(?:^|;)\s*max-age\s*=\s*(-?\d+)/i.exec(sessionCookie);
  const rawMaxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : DEFAULT_SESSION_MAX_AGE;
  if (rawMaxAge <= 0) return { clear: true };

  return { token: value, maxAge: rawMaxAge || DEFAULT_SESSION_MAX_AGE };
}

export async function readCappedResponseText(response: Response): Promise<string | null> {
  const declared = Number(response.headers.get(HttpHeaders.CONTENT_LENGTH));
  if (Number.isFinite(declared) && declared > MAX_UPSTREAM_RESPONSE_BYTES) {
    return null;
  }
  const body = response.body;
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_UPSTREAM_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

async function readUpstreamBody(response: Response): Promise<{
  data: unknown;
  isJson: boolean;
  malformed: boolean;
}> {
  const contentType = response.headers.get(HttpHeaders.CONTENT_TYPE) || "";
  const text = await readCappedResponseText(response);
  if (text === null) {
    return { data: { code: ApiCodes.BOT_RESPONSE_TOO_LARGE }, isJson: true, malformed: true };
  }
  if (contentType.includes(Constants.CONTENT_TYPE_JSON)) {
    let data: unknown = null;
    let malformed = true;
    try {
      data = text ? JSON.parse(text) : null;
      malformed = data === null;
    } catch {
      data = null;
    }
    return { data, isJson: true, malformed };
  }
  return {
    data: { code: ApiCodes.BOT_RESPONSE_INVALID },
    isJson: false,
    malformed: true,
  };
}

export interface ProxyOptions {
  segments: string[];
  method: string;
  search: string;
  body: ArrayBuffer | undefined;
  contentType: string | null;
}

export interface ProxyResult {
  response: NextResponse;
  sessionHost: boolean;
  sessionRefreshed: boolean;
}

export async function proxyBotRequest(
  request: NextRequest,
  options: ProxyOptions,
): Promise<ProxyResult> {
  if (isCrossSiteRequest(request)) {
    return {
      response: NextResponse.json({ code: ApiCodes.FORBIDDEN }, { status: 403 }),
      sessionHost: false,
      sessionRefreshed: false,
    };
  }

  const path = sanitizeApiPath(options.segments);
  const method = options.method.toUpperCase();
  const token = readSessionToken(request);
  if (method === "POST" && RESTRICTED_PURCHASE_PATHS.has(path) && token) {
    const profile = await fetchServerProfileResult(token, true);
    if (profile.status >= 500 || (profile.status === 200 && !profile.user)) {
      return {
        response: NextResponse.json({ code: ApiCodes.BOT_API_UNAVAILABLE }, { status: 503 }),
        sessionHost: false,
        sessionRefreshed: false,
      };
    }

    if (profile.status === 200 && profile.user) {
      const code = getPurchaseRestrictionCode(profile.user);

      if (code) {
        return {
          response: NextResponse.json({ code }, { status: 403 }),
          sessionHost: false,
          sessionRefreshed: false,
        };
      }
    }
  }

  const timeoutMs = UPSTREAM_TIMEOUT_MS;
  if (token && method !== "GET") invalidateProfileCache(token);

  const headers: Record<string, string> = { [HttpHeaders.ACCEPT]: Constants.CONTENT_TYPE_JSON };
  if (token) headers[HttpHeaders.AUTHORIZATION] = `Bearer ${token}`;
  if (options.contentType) headers[HttpHeaders.CONTENT_TYPE] = options.contentType;

  const clientIp = getClientIp(request.headers);
  if (clientIp !== "unknown") {
    headers[HttpHeaders.X_REAL_IP] = clientIp;
    headers[HttpHeaders.X_FORWARDED_FOR] = clientIp;
  }

  let upstream: Response;
  try {
    const base = getBotApiBase();
    if (!base) throw new Error("BOT_API_URL is not configured");
    upstream = await fetch(`${base}/api/v1${path}${options.search}`, {
      method: options.method,
      headers,
      body: options.body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timedOut = isTimeoutError(err);
    return {
      response: NextResponse.json(
        {
          code: timedOut ? ApiCodes.BOT_API_TIMEOUT : ApiCodes.BOT_API_UNAVAILABLE,
          auth_expired: false,
        },
        { status: timedOut ? 504 : 503 },
      ),
      sessionHost: false,
      sessionRefreshed: false,
    };
  }

  let body: Awaited<ReturnType<typeof readUpstreamBody>>;
  try {
    body = await readUpstreamBody(upstream);
  } catch (err) {
    const timedOut = isTimeoutError(err);
    return {
      response: NextResponse.json(
        {
          code: timedOut ? ApiCodes.BOT_API_TIMEOUT : ApiCodes.BOT_API_UNAVAILABLE,
          auth_expired: false,
        },
        { status: timedOut ? 504 : 503 },
      ),
      sessionHost: false,
      sessionRefreshed: false,
    };
  }

  const { data, isJson, malformed } = body;
  const upstreamSession = extractUpstreamSession(upstream);
  const sessionRefreshed = upstreamSession !== null && "token" in upstreamSession;
  const sessionHost = upstream.status === 401 && Boolean(token) && !sessionRefreshed;
  const responseStatus = malformed ? 502 : upstream.status;

  const payload =
    isJson && data !== null && typeof data === "object" && !Array.isArray(data)
      ? {
          ...(data as Record<string, unknown>),
          ...(sessionHost ? { auth_expired: true } : {}),
        }
      : data;

  const response = NextResponse.json(payload, { status: responseStatus });

  if (upstreamSession && "token" in upstreamSession) {
    setSessionCookie(response, upstreamSession.token, upstreamSession.maxAge);
    return {
      response,
      sessionHost,
      sessionRefreshed: true,
    };
  }

  if (upstreamSession || sessionHost) {
    clearSessionCookie(response);
  }

  return { response, sessionHost, sessionRefreshed: false };
}

export interface ServerProfileResult {
  user: SanitizedUser | null;
  status: number;
  banReason: string;
}

const profileCache = new Map<string, { expires: number; result: ServerProfileResult }>();

function parseBanReason(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const reason = (payload as { ban_reason?: unknown }).ban_reason;
  return typeof reason === "string" ? reason : "";
}

function isSanitizedUser(value: unknown): value is SanitizedUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SanitizedUser>;
  return (
    typeof candidate.user_id === "number" &&
    typeof candidate.telegram_id === "number" &&
    typeof candidate.is_admin === "boolean" &&
    typeof candidate.has_subscription === "boolean"
  );
}

export function invalidateProfileCache(token: string): void {
  const key = createHash("sha256").update(token).digest("hex");
  profileCache.delete(key);
}

export async function fetchServerProfileResult(
  token: string,
  bypassCache = false,
): Promise<ServerProfileResult> {
  const key = createHash("sha256").update(token).digest("hex");
  if (!bypassCache) {
    const cached = profileCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;
  }

  const unavailable: ServerProfileResult = { user: null, status: 503, banReason: "" };
  try {
    const base = getBotApiBase();
    if (!base) throw new Error("BOT_API_URL is not configured");
    const response = await fetch(`${base}${Constants.API_V1_PROFILE}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const text = await readCappedResponseText(response);
    if (text === null) return unavailable;
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return unavailable;
    }
    const user = response.ok && isSanitizedUser(payload) ? payload : null;
    const result: ServerProfileResult = {
      user,
      status: response.status,
      banReason: response.status === 403 ? parseBanReason(payload) : "",
    };
    if (profileCache.size >= PROFILE_CACHE_MAX_ENTRIES) {
      const now = Date.now();
      for (const [cacheKey, entry] of profileCache) {
        if (entry.expires <= now) profileCache.delete(cacheKey);
      }
    }
    profileCache.set(key, { expires: Date.now() + PROFILE_CACHE_TTL_MS, result });
    return result;
  } catch {
    return unavailable;
  }
}

export async function fetchServerProfile(token: string): Promise<SanitizedUser | null> {
  return (await fetchServerProfileResult(token)).user;
}
