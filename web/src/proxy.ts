import { NextResponse, type NextRequest } from "next/server";
import { ApiCodes, Constants, HttpHeaders, Routes, SESSION_COOKIE_NAME } from "@/lib/constants";
import {
  consumeRateLimit,
  getApiRateLimit,
  getClientIp,
  type RateLimitResult,
} from "@/lib/rate-limit";
import { getSiteOrigin } from "@/lib/site-url";
import { safeNextPath } from "@/lib/safe-next";

const PROTECTED_ROOTS = [
  Routes.PROFILE,
  Routes.SETTINGS,
  Routes.SUBSCRIBE,
  Routes.SUBSCRIPTION,
  Routes.PAYMENT,
  Routes.CLIENT,
  Routes.REFERRAL,
  Routes.CO_OWNERS,
  Routes.ADMIN,
];

const GUEST_ONLY_PATHS = [Routes.LOGIN, Routes.REGISTER];
const IS_DEV = process.env.NODE_ENV !== "production";

function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function buildContentSecurityPolicy(nonce: string): string {
  const scriptSrc = `'self' 'nonce-${nonce}'${IS_DEV ? " 'unsafe-eval'" : ""}`;
  const connectSrc = IS_DEV ? "'self' ws: wss:" : "'self'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    ...(IS_DEV ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function applyRateLimitHeaders(response: NextResponse, result: RateLimitResult): void {
  response.headers.set(HttpHeaders.X_RATE_LIMIT_LIMIT, String(result.limit));
  response.headers.set(HttpHeaders.X_RATE_LIMIT_REMAINING, String(result.remaining));
  if (!result.allowed) {
    response.headers.set(HttpHeaders.RETRY_AFTER, String(result.retryAfterSec));
  }
}

function handleApiRequest(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const limit = getApiRateLimit(pathname);
  if (!limit) {
    return NextResponse.next();
  }

  const clientIp = getClientIp(request.headers);
  const result = consumeRateLimit(`${limit.scope}:${clientIp}`, limit.rule);

  if (!result.allowed) {
    const response = NextResponse.json(
      { code: ApiCodes.RATE_LIMITED, retry_after: result.retryAfterSec },
      { status: 429 },
    );
    response.headers.set(HttpHeaders.CACHE_CONTROL, "no-store");
    applyRateLimitHeaders(response, result);
    return response;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(HttpHeaders.X_CLIENT_IP, clientIp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  applyRateLimitHeaders(response, result);
  return response;
}

function withCsp(response: NextResponse, csp: string): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

function hasSessionCookie(request: NextRequest): boolean {
  const value = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return Boolean(value && value.trim());
}

function buildLoginUrl(request: NextRequest): URL | null {
  const origin = getSiteOrigin(request);
  if (!origin) return null;
  const url = new URL(Routes.LOGIN, origin);
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (next && next !== Routes.HOME) {
    url.searchParams.set(Constants.NEXT_QUERY, next);
  }
  const reason = request.nextUrl.searchParams.get(Constants.LOGIN_REASON_QUERY);
  if (reason) {
    url.searchParams.set(Constants.LOGIN_REASON_QUERY, reason);
  }
  return url;
}

function getSafeNextTarget(request: NextRequest): string {
  return safeNextPath(request.nextUrl.searchParams.get(Constants.NEXT_QUERY), Routes.PROFILE);
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return handleApiRequest(request);
  }

  const authenticated = hasSessionCookie(request);
  const nonce = createNonce();
  const csp = buildContentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(HttpHeaders.X_PATHNAME, pathname);
  requestHeaders.set(HttpHeaders.X_SEARCH, request.nextUrl.search);
  requestHeaders.set(HttpHeaders.X_NONCE, nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const isProtected = PROTECTED_ROOTS.some(
    (root) => pathname === root || pathname.startsWith(`${root}/`),
  );

  if (isProtected && !authenticated) {
    const loginUrl = buildLoginUrl(request);
    if (!loginUrl) return new NextResponse(null, { status: 500 });
    return withCsp(NextResponse.redirect(loginUrl), csp);
  }

  const isGuestOnly = GUEST_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (isGuestOnly && authenticated) {
    const reason = request.nextUrl.searchParams.get(Constants.LOGIN_REASON_QUERY);
    if (reason === Constants.SESSION_EXPIRED_REASON || reason === Constants.BANNED_REASON) {
      return withCsp(NextResponse.next({ request: { headers: requestHeaders } }), csp);
    }
    const origin = getSiteOrigin(request);
    if (!origin) return new NextResponse(null, { status: 500 });
    return withCsp(NextResponse.redirect(new URL(getSafeNextTarget(request), origin)), csp);
  }

  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }), csp);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/data|favicon.ico|icon.jpg|icon-512.jpg|robots.txt|sitemap.xml|manifest.json|translations).*)",
  ],
};
