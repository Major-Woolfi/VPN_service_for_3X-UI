import { NextRequest } from "next/server";

import { Constants, HttpHeaders } from "@/lib/constants";
import { proxyAdminRequest } from "@/lib/server/admin-proxy";
import { readJsonBody } from "@/lib/server/json-body";

export async function POST(request: NextRequest) {
  const { body, error } = await readJsonBody(request);
  if (error) return error;

  return proxyAdminRequest(request, Constants.API_V1_CO_OWNERS_PAYMENTS_CREATE_LINK, {
    method: "POST",
    headers: { [HttpHeaders.CONTENT_TYPE]: Constants.CONTENT_TYPE_JSON },
    body: JSON.stringify(body ?? null),
  });
}
