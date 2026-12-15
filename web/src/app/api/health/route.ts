import { NextResponse } from "next/server";

import { Constants, HttpHeaders } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(): NextResponse {
  return NextResponse.json(
    {
      status: "ok",
      uptime_sec: Math.round(process.uptime()),
    },
    {
      headers: {
        [HttpHeaders.CACHE_CONTROL]: Constants.CACHE_CONTROL_NO_STORE,
      },
    },
  );
}
