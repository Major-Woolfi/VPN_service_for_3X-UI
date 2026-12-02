import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { safeNextPath } from "@/lib/safe-next";
import { verifySessionExpiredToken } from "@/lib/session-expired";
import { getSiteOrigin } from "@/lib/site-url";
import { UPSTREAM_TIMEOUT_MS, getBotApiBase } from "@/lib/server/bot-proxy";
import { isCrossSiteRequest } from "@/lib/server/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  // Это навигация после истечения сессии: блокируем чужой Origin и cross-site.
  // Внутренний редирект из layout несёт подписанный next и проходит проверку.
  const rawNext = request.nextUrl.searchParams.get("next");
  const signature = request.nextUrl.searchParams.get("sig");
  const internalRedirect = verifySessionExpiredToken(rawNext, signature);
  if (isCrossSiteRequest(request) && !internalRedirect) {
    return NextResponse.json({ code: "forbidden" }, { status: 403 });
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    try {
      await fetch(`${getBotApiBase()}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch {
      // Сессия и так считается истёкшей - очищаем cookie в любом случае.
    }
  }

  const origin = getSiteOrigin(request);
  if (!origin) return new NextResponse(null, { status: 500 });

  const loginUrl = new URL("/login", origin);
  loginUrl.searchParams.set("reason", "session_expired");
  if (rawNext) loginUrl.searchParams.set("next", safeNextPath(rawNext, "/profile"));

  const response = NextResponse.redirect(loginUrl);
  response.headers.set("Cache-Control", "no-store");

  response.cookies.set(SESSION_COOKIE_NAME, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  response.cookies.set("vpn_clear_cache", "1", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60,
  });

  return response;
}
