import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "../constants";
import { proxyAdminRequest } from "./admin-proxy";

process.env.BOT_API_URL = "http://localhost:2005/api/v1";

type FetchHandler = (input: RequestInfo | URL) => Response;

function installFetch(handler: FetchHandler): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input) => handler(input)) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function adminProfile(): Response {
  return jsonResponse({
    user_id: 1,
    telegram_id: 1,
    is_admin: true,
    has_subscription: false,
  });
}

function adminRequest(token = "token"): NextRequest {
  return new NextRequest("http://localhost:2010/api/admin/health", {
    headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
  });
}

test("proxyAdminRequest maps an upstream failure to Bot API unavailable", async () => {
  const restore = installFetch((input) => {
    if (String(input).includes("/api/v1/profile")) return adminProfile();
    throw new Error("connection refused");
  });
  try {
    const response = await proxyAdminRequest(adminRequest("upstream-down"), "/api/v1/admin/health");
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { code: "bot_api_unavailable" });
  } finally {
    restore();
  }
});

test("proxyAdminRequest maps an upstream timeout to a gateway timeout", async () => {
  const restore = installFetch((input) => {
    if (String(input).includes("/api/v1/profile")) return adminProfile();
    throw new DOMException("timeout", "TimeoutError");
  });
  try {
    const response = await proxyAdminRequest(
      adminRequest("upstream-timeout"),
      "/api/v1/admin/health",
    );
    assert.equal(response.status, 504);
    assert.deepEqual(await response.json(), { code: "bot_api_timeout" });
  } finally {
    restore();
  }
});

test("proxyAdminRequest maps an unavailable profile check to Bot API unavailable", async () => {
  const restore = installFetch(() => {
    throw new Error("profile check unavailable");
  });
  try {
    const response = await proxyAdminRequest(adminRequest("profile-down"), "/api/v1/admin/health");
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { code: "bot_api_unavailable" });
  } finally {
    restore();
  }
});

test("proxyAdminRequest rejects requests without a session token", async () => {
  const request = new NextRequest("http://localhost:2010/api/admin/health");
  const response = await proxyAdminRequest(request, "/api/v1/admin/health");
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { code: "unauthorized" });
});
