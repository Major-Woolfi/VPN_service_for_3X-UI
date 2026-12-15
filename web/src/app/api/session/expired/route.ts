import { NextResponse, type NextRequest } from "next/server";

import { ApiCodes, Constants, HttpHeaders, Routes, SESSION_COOKIE_NAME } from "@/lib/constants";
import { safeNextPath } from "@/lib/safe-next";
import { verifySessionExpiredToken } from "@/lib/session-expired";
import { getSiteOrigin } from "@/lib/site-url";
import { UPSTREAM_TIMEOUT_MS, getBotApiBase } from "@/lib/server/bot-proxy";
import { isCrossSiteRequest } from "@/lib/server/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawNext = request.nextUrl.searchParams.get(Constants.NEXT_QUERY);
  const signature = request.nextUrl.searchParams.get("sig");
  const internalRedirect = verifySessionExpiredToken(rawNext, signature);
  if (isCrossSiteRequest(request) && !internalRedirect) {
    return NextResponse.json({ code: ApiCodes.FORBIDDEN }, { status: 403 });
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    try {
      await fetch(`${getBotApiBase()}${Constants.API_V1_AUTH_LOGOUT}`, {
        method: "POST",
        headers: { [HttpHeaders.AUTHORIZATION]: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch {}
  }

  const origin = getSiteOrigin(request);
  if (!origin) return new NextResponse(null, { status: 500 });

  const loginUrl = new URL(Routes.LOGIN, origin);
  loginUrl.searchParams.set(Constants.LOGIN_REASON_QUERY, Constants.SESSION_EXPIRED_REASON);
  if (rawNext)
    loginUrl.searchParams.set(Constants.NEXT_QUERY, safeNextPath(rawNext, Routes.PROFILE));

  const response = NextResponse.redirect(loginUrl);
  response.headers.set(HttpHeaders.CACHE_CONTROL, Constants.CACHE_CONTROL_NO_STORE);

  response.cookies.set(SESSION_COOKIE_NAME, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  response.cookies.set(Constants.CLEAR_CACHE_COOKIE, "1", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60,
  });

  return response;
}
