import { NextRequest } from "next/server";

import { Constants } from "@/lib/constants";
import { proxyAdminRequest } from "@/lib/server/admin-proxy";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ user_id: string }> },
) {
  const { user_id: userId } = await params;

  return proxyAdminRequest(
    request,
    `${Constants.API_V1_CO_OWNERS_USERS}/${encodeURIComponent(userId)}/clear-abuse`,
  );
}
