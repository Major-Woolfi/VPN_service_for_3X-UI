import { NextRequest, NextResponse } from "next/server";

import { proxyAdminRequest } from "@/lib/server/admin-proxy";
import { readJsonBody } from "@/lib/server/json-body";

const GET_ACTIONS = new Set(["detail"]);
const POST_ACTIONS = new Set([
  "ban",
  "unban",
  "delete",
  "reset-trial",
  "reset-referral",
  "add-traffic",
  "delete-subscription",
]);
const BODY_ACTIONS = new Set(["ban", "unban", "add-traffic"]);

function resolveAction(value: string): string | null {
  return POST_ACTIONS.has(value) || GET_ACTIONS.has(value) ? value : null;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ user_id: string; action: string }> },
) {
  const { user_id: userId, action } = await params;
  if (!GET_ACTIONS.has(action)) {
    return NextResponse.json({ code: "method_not_allowed" }, { status: 405 });
  }

  return proxyAdminRequest(request, `/api/v1/admin/users/${encodeURIComponent(userId)}/${action}`);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ user_id: string; action: string }> },
) {
  const { user_id: userId, action } = await params;
  const resolved = resolveAction(action);
  if (!resolved || !POST_ACTIONS.has(resolved)) {
    return NextResponse.json({ code: "method_not_allowed" }, { status: 405 });
  }

  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (BODY_ACTIONS.has(resolved)) {
    const parsed = await readJsonBody(request);
    if (parsed.error) return parsed.error;
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(parsed.body ?? {});
  }

  return proxyAdminRequest(
    request,
    `/api/v1/admin/users/${encodeURIComponent(userId)}/${resolved}`,
    {
      method: "POST",
      ...(body === undefined ? {} : { body }),
      ...(Object.keys(headers).length ? { headers } : {}),
    },
  );
}
