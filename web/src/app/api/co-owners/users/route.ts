import { NextRequest, NextResponse } from "next/server";

import { ApiCodes, Constants } from "@/lib/constants";
import { proxyAdminRequest } from "@/lib/server/admin-proxy";

function parsePageParam(value: string | null, fallback: number, max: number): number | null {
  if (!value) return fallback;
  if (!/^\d+$/.test(value.trim()) || Number(value) < 1) return null;
  return Math.min(Number(value), max);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const page = parsePageParam(searchParams.get("page"), 1, 10_000);
  const limit = parsePageParam(searchParams.get("limit"), 50, 200);
  if (page === null || limit === null) {
    return NextResponse.json({ code: ApiCodes.INVALID_QUERY_PARAM }, { status: 400 });
  }
  const search = searchParams.get("search")?.trim() || "";
  const coOwner = searchParams.get("co_owner") === "1";

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search) {
    params.set("search", search);
  }
  if (coOwner) {
    params.set("co_owner", "true");
  }

  return proxyAdminRequest(req, `${Constants.API_V1_CO_OWNERS_USERS}?${params.toString()}`);
}
