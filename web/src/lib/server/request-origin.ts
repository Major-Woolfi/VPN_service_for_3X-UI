import "server-only";

import type { NextRequest } from "next/server";

import { getConfiguredSiteOrigin } from "../site-url";

const ALLOWED_FETCH_SITES = new Set(["same-origin", "same-site", "none"]);

function matchesSiteOrigin(value: string, request: NextRequest): boolean {
  try {
    const origin = new URL(value).origin;

    return origin === getConfiguredSiteOrigin() || origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export function hasCrossSiteOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && !matchesSiteOrigin(origin, request));
}

export function isCrossSiteRequest(request: NextRequest): boolean {
  if (hasCrossSiteOrigin(request)) return true;

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && !ALLOWED_FETCH_SITES.has(fetchSite.trim().toLowerCase())) return true;

  if (!fetchSite) {
    const referer = request.headers.get("referer");
    if (referer && !matchesSiteOrigin(referer, request)) return true;
  }

  return false;
}
