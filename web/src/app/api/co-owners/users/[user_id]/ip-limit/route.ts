import { NextRequest } from "next/server";

import { Constants, HttpHeaders } from "@/lib/constants";
import { proxyAdminRequest } from "@/lib/server/admin-proxy";
import { readJsonBody } from "@/lib/server/json-body";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ user_id: string }> },
) {
  const { body, error } = await readJsonBody(request);
  if (error) return error;

  const { user_id: userId } = await params;

  return proxyAdminRequest(
    request,
    `${Constants.API_V1_CO_OWNERS_USERS}/${encodeURIComponent(userId)}/ip-limit`,
    {
      method: "POST",
      headers: { [HttpHeaders.CONTENT_TYPE]: Constants.CONTENT_TYPE_JSON },
      body: JSON.stringify(body ?? null),
    },
  );
}
