import type { NextRequest } from "next/server";

function parseOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getConfiguredSiteOrigin(): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return configured ? parseOrigin(configured) : null;
}

export function getSiteOrigin(request?: NextRequest): string {
  const configured = getConfiguredSiteOrigin();
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production" && request) return request.nextUrl.origin;
  return "";
}

export async function getServerSiteOrigin(): Promise<string> {
  return getConfiguredSiteOrigin() ?? "";
}

export function buildSiteUrl(origin: string, path: string): string {
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedOrigin}${normalizedPath}`;
}
