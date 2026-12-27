import { NextRequest } from "next/server";

import { Constants } from "@/lib/constants";
import { proxyAdminRequest } from "@/lib/server/admin-proxy";

export async function GET(request: NextRequest) {
  return proxyAdminRequest(request, Constants.API_V1_CO_OWNERS_ABUSE_USERS);
}
