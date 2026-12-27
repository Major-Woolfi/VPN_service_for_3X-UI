import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { GET as getExpiredSession } from "../../app/api/session/expired/route";
import { createSessionExpiredToken } from "../session-expired";
import {
  fetchServerProfileResult,
  getBotApiBase,
  proxyBotRequest,
  sanitizeApiPath,
  SESSION_COOKIE_NAME,
} from "./bot-proxy";

test("sanitizeApiPath removes traversal segments", () => {
  assert.equal(sanitizeApiPath(["api", "v1", "users", "..", "profile"]), "/api/v1/users/profile");
  assert.equal(sanitizeApiPath(["api", "v1", "..", "..", "admin"]), "/api/v1/admin");
  assert.equal(sanitizeApiPath(["api", "v1", "%2e%2e", "admin"]), "/api/v1/admin");
  assert.equal(sanitizeApiPath(["api", "v1", "...", "admin"]), "/api/v1/admin");
});

test("sanitizeApiPath rejects encoded separators and malformed sequences", () => {
  const result = sanitizeApiPath(["api", "v1", "%2e%2e%2f%2e%2e%2fadmin", "%E0%A4%A"]);
  assert.equal(result, "/api/v1/.admin");
  assert.ok(!result.includes(".."));
  assert.ok(!result.includes("//"));
});

test("sanitizeApiPath strips control characters and keeps safe characters", () => {
  assert.equal(sanitizeApiPath(["api", "v1", "user\n_id"]), "/api/v1/user_id");
  assert.equal(sanitizeApiPath(["api", "v1", "a/b"]), "/api/v1/ab");
  assert.equal(sanitizeApiPath(["api-v1_2.3~x"]), "/api-v1_2.3~x");
  assert.equal(sanitizeApiPath([]), "/");
});

const PROXY_BASE = "http://localhost:2005";

const proxyOptions = {
  segments: ["api", "v1", "health"],
  method: "GET",
  search: "",
  body: undefined,
  contentType: null,
};

type FetchHandler = (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>;

function installBotApiUrl(value: string | undefined): () => void {
  const previous = process.env.BOT_API_URL;
  if (value === undefined) {
    delete process.env.BOT_API_URL;
  } else {
    process.env.BOT_API_URL = value;
  }
  return () => {
    if (previous === undefined) {
      delete process.env.BOT_API_URL;
    } else {
      process.env.BOT_API_URL = previous;
    }
  };
}

function installFetch(handler: FetchHandler): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => handler(input, init)) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function botRequest(token?: string): NextRequest {
  const headers = token ? { cookie: `${SESSION_COOKIE_NAME}=${token}` } : undefined;
  return new NextRequest("http://localhost:2010/api/bot/health", { headers });
}

test("proxyBotRequest returns a valid upstream JSON response", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    return jsonResponse({ code: "ok" });
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { code: "ok" });
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest blocks partner checkout before reaching the payment endpoint", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  const requestedUrls: string[] = [];
  const restoreFetch = installFetch((input) => {
    const url = String(input);
    requestedUrls.push(url);
    return jsonResponse({
      user_id: 7,
      telegram_id: 70,
      is_admin: false,
      is_partner: true,
      is_coowner: false,
      has_subscription: false,
    });
  });

  try {
    const { response } = await proxyBotRequest(botRequest("partner-session"), {
      ...proxyOptions,
      segments: ["payments", "create-checkout"],
      method: "POST",
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { code: "partners_cannot_purchase" });
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].endsWith("/api/v1/profile"));
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest blocks co-owner trial requests", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  const requestedUrls: string[] = [];
  const restoreFetch = installFetch((input) => {
    const url = String(input);
    requestedUrls.push(url);
    return jsonResponse({
      user_id: 8,
      telegram_id: 80,
      is_admin: false,
      is_partner: false,
      is_coowner: true,
      has_subscription: false,
    });
  });

  try {
    const { response } = await proxyBotRequest(botRequest("coowner-session"), {
      ...proxyOptions,
      segments: ["subscription", "trial"],
      method: "POST",
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { code: "co_owners_cannot_purchase" });
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].endsWith("/api/v1/profile"));
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest allows token-bound lava checkout regardless of session role", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  const requestedUrls: string[] = [];
  const restoreFetch = installFetch((input) => {
    const url = String(input);
    requestedUrls.push(url);
    return jsonResponse({ code: "ok" });
  });

  try {
    for (const endpoint of ["payments/lava/fingerprint", "payments/lava/checkout"]) {
      requestedUrls.length = 0;
      const { response } = await proxyBotRequest(botRequest("coowner-session"), {
        ...proxyOptions,
        segments: ["api", "v1", ...endpoint.split("/")],
        method: "POST",
      });
      assert.equal(response.status, 200);
      assert.equal(requestedUrls.length, 1);
      assert.ok(requestedUrls[0].endsWith(`/api/v1/${endpoint}`));
    }
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest blocks co-owner lava session creation", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  const requestedUrls: string[] = [];
  const restoreFetch = installFetch((input) => {
    requestedUrls.push(String(input));
    return jsonResponse({
      user_id: 8,
      telegram_id: 80,
      is_admin: false,
      is_partner: false,
      is_coowner: true,
      has_subscription: false,
    });
  });

  try {
    const { response } = await proxyBotRequest(botRequest("coowner-session"), {
      ...proxyOptions,
      segments: ["payments", "lava", "session"],
      method: "POST",
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { code: "co_owners_cannot_purchase" });
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].endsWith("/api/v1/profile"));
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest rejects a non-JSON upstream response", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ code: "ok" }), {
      status: 200,
      headers: { "content-type": "text/html" },
    });
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code: "bot_response_invalid" });
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest rejects malformed upstream JSON", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    return new Response("{broken", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    assert.equal(response.status, 502);
    assert.equal(await response.json(), null);
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest rejects an oversized upstream response", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ code: "ok" }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "content-length": String(6 * 1024 * 1024),
      },
    });
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code: "bot_response_too_large" });
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest maps an upstream timeout to a gateway timeout", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    throw new DOMException("Timeout", "TimeoutError");
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    const body = (await response.json()) as Record<string, unknown>;
    assert.equal(response.status, 504);
    assert.equal(body.code, "bot_api_timeout");
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("proxyBotRequest does not fetch with an invalid BOT_API_URL", async () => {
  const restoreEnv = installBotApiUrl("javascript:alert(1)");
  let calls = 0;
  const restoreFetch = installFetch(() => {
    calls += 1;
    throw new Error("unexpected fetch");
  });

  try {
    assert.equal(getBotApiBase(), "");
    const { response } = await proxyBotRequest(botRequest(), proxyOptions);
    const body = (await response.json()) as Record<string, unknown>;
    assert.equal(response.status, 503);
    assert.equal(body.code, "bot_api_unavailable");
    assert.equal(calls, 0);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("getBotApiBase allows an internal docker hostname over http in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const previousNodeEnv = env.NODE_ENV;
  const restoreEnv = installBotApiUrl("http://bot:2005/api/v1");
  env.NODE_ENV = "production";

  try {
    assert.equal(getBotApiBase(), "http://bot:2005");
  } finally {
    if (previousNodeEnv === undefined) {
      delete env.NODE_ENV;
    } else {
      env.NODE_ENV = previousNodeEnv;
    }
    restoreEnv();
  }
});

test("getBotApiBase rejects a public http upstream in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const previousNodeEnv = env.NODE_ENV;
  const restoreEnv = installBotApiUrl("http://api.example.com/api/v1");
  env.NODE_ENV = "production";

  try {
    assert.equal(getBotApiBase(), "");
  } finally {
    if (previousNodeEnv === undefined) {
      delete env.NODE_ENV;
    } else {
      env.NODE_ENV = previousNodeEnv;
    }
    restoreEnv();
  }
});

test("proxyBotRequest marks an upstream 401 with a session as expired", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  let requestedUrl = "";
  const restoreFetch = installFetch((input) => {
    requestedUrl = String(input);
    return jsonResponse({ code: "unauthorized" }, 401);
  });

  try {
    const base = `${getBotApiBase()}/api/v1`;
    const { response, sessionHost } = await proxyBotRequest(
      botRequest("session-token"),
      proxyOptions,
    );
    assert.equal(response.status, 401);
    assert.equal(sessionHost, true);
    assert.deepEqual(await response.json(), { code: "unauthorized", auth_expired: true });
    assert.ok(requestedUrl.startsWith(base), requestedUrl);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

function installSiteUrl(value: string | undefined): () => void {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  if (value === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = value;
  }
  return () => {
    if (previous === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = previous;
    }
  };
}

function installNodeEnv(value: string): () => void {
  const env = process.env as Record<string, string | undefined>;
  const previous = env.NODE_ENV;
  env.NODE_ENV = value;
  return () => {
    if (previous === undefined) {
      delete env.NODE_ENV;
    } else {
      env.NODE_ENV = previous;
    }
  };
}

test("expired session route blocks cross-site navigation but allows same-origin and none", async () => {
  const restoreSiteUrl = installSiteUrl("https://example.com");
  try {
    const blocked = await getExpiredSession(
      new NextRequest("https://example.com/api/session/expired", {
        headers: { "sec-fetch-site": "cross-site" },
      }),
    );
    assert.equal(blocked.status, 403);

    for (const fetchSite of ["same-origin", "none", undefined]) {
      const headers = new Headers();
      if (fetchSite) headers.set("sec-fetch-site", fetchSite);
      const response = await getExpiredSession(
        new NextRequest("https://example.com/api/session/expired", { headers }),
      );
      assert.equal(response.status, 307, fetchSite);
      assert.equal(
        response.headers.get("location"),
        "https://example.com/login?reason=session_expired",
      );
    }
  } finally {
    restoreSiteUrl();
  }
});

test("expired session route fails closed without NEXT_PUBLIC_SITE_URL in production", async () => {
  const restoreSiteUrl = installSiteUrl(undefined);
  const restoreNodeEnv = installNodeEnv("production");
  try {
    const response = await getExpiredSession(
      new NextRequest("https://evil.com/api/session/expired", {
        headers: { host: "evil.com" },
      }),
    );
    assert.equal(response.status, 500);
    assert.equal(response.headers.get("location"), null);
  } finally {
    restoreNodeEnv();
    restoreSiteUrl();
  }
});

test("expired session route accepts a signed internal redirect and keeps next", async () => {
  const restoreSiteUrl = installSiteUrl("https://example.com");
  const restoreBotApiUrl = installBotApiUrl(PROXY_BASE);
  try {
    const next = "/profile?tab=tariffs";
    const url = new URL("https://example.com/api/session/expired");
    url.searchParams.set("next", next);
    url.searchParams.set("sig", createSessionExpiredToken(next));
    const response = await getExpiredSession(
      new NextRequest(url, { headers: { "sec-fetch-site": "cross-site" } }),
    );
    assert.equal(response.status, 307);
    const location = new URL(response.headers.get("location") || "", "https://example.com");
    assert.equal(location.pathname, "/login");
    assert.equal(location.searchParams.get("reason"), "session_expired");
    assert.equal(location.searchParams.get("next"), next);
  } finally {
    restoreBotApiUrl();
    restoreSiteUrl();
  }
});

test("fetchServerProfileResult rejects a structurally invalid profile", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  const restoreFetch = installFetch(() => jsonResponse({ is_admin: true }));
  try {
    assert.deepEqual(await fetchServerProfileResult("invalid-shape-token", true), {
      user: null,
      status: 200,
      banReason: "",
    });
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

test("fetchServerProfileResult treats oversized and malformed responses as unavailable", async () => {
  const restoreEnv = installBotApiUrl(PROXY_BASE);
  try {
    const restoreFetch = installFetch(() => {
      return new Response("{}", {
        status: 200,
        headers: {
          "content-type": "application/json",
          "content-length": String(6 * 1024 * 1024),
        },
      });
    });
    try {
      assert.deepEqual(await fetchServerProfileResult("oversize-profile-token", true), {
        user: null,
        status: 503,
        banReason: "",
      });
    } finally {
      restoreFetch();
    }

    const restoreBrokenFetch = installFetch(() => {
      return new Response("{broken", {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    try {
      assert.deepEqual(await fetchServerProfileResult("broken-profile-token", true), {
        user: null,
        status: 503,
        banReason: "",
      });
    } finally {
      restoreBrokenFetch();
    }
  } finally {
    restoreEnv();
  }
});
