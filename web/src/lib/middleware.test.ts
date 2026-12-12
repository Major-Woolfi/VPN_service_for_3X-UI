import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "./constants";
import { resetRateLimits } from "./rate-limit";
import { getSiteOrigin } from "./site-url";
import { proxy } from "../proxy";

// Тесты эмулируют запросы за edge-прокси, который выставляет X-Real-IP.
process.env.TRUST_PROXY_COUNT = "1";

function redirectedTarget(next: string): string {
  const url = new URL("http://localhost:2010/login");
  url.searchParams.set("next", next);
  const request = new NextRequest(url, {
    headers: { cookie: `${SESSION_COOKIE_NAME}=token` },
  });
  const response = proxy(request);
  assert.ok(response.status >= 300 && response.status < 400, `status ${response.status}`);
  const location = response.headers.get("location");
  assert.ok(location);
  const target = new URL(location, url);
  assert.equal(target.origin, url.origin);
  return `${target.pathname}${target.search}${target.hash}`;
}

// getSafeNextTarget не экспортируется, поэтому открытый редирект проверяется через proxy.
test("getSafeNextTarget keeps safe internal redirects", () => {
  assert.equal(redirectedTarget("/profile"), "/profile");
  assert.equal(redirectedTarget("/profile?tab=tariffs"), "/profile?tab=tariffs");
  assert.equal(redirectedTarget("/profile#tariffs"), "/profile#tariffs");
  assert.equal(redirectedTarget("/profile?next=//evil.com"), "/profile?next=//evil.com");
});

test("getSafeNextTarget rejects protocol-relative, external and backslash targets", () => {
  const unsafe = [
    "//evil.com",
    "///evil.com",
    "https://evil.com",
    "http://evil.com/path",
    "/\\evil.com",
    "\\evil.com",
    "",
  ];
  for (const next of unsafe) {
    assert.equal(redirectedTarget(next), "/profile", next);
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

test("getSiteOrigin prefers NEXT_PUBLIC_SITE_URL and ignores Host headers", () => {
  const restoreSiteUrl = installSiteUrl("https://example.com/");
  try {
    const request = new NextRequest("http://localhost:2010/profile", {
      headers: {
        host: "evil.com",
        "x-forwarded-host": "evil.com",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(getSiteOrigin(request), "https://example.com");
  } finally {
    restoreSiteUrl();
  }
});

test("getSiteOrigin falls back to the request origin only outside production", () => {
  const restoreSiteUrl = installSiteUrl(undefined);
  try {
    const request = new NextRequest("http://localhost:2010/profile");
    assert.equal(getSiteOrigin(request), request.nextUrl.origin);
    assert.equal(getSiteOrigin(), "");
  } finally {
    restoreSiteUrl();
  }
});

test("proxy rate limits sensitive API requests per client IP", () => {
  resetRateLimits();
  const request = () =>
    new NextRequest("http://localhost:2010/api/bot/auth/login", {
      headers: { "x-real-ip": "203.0.113.50" },
    });

  for (let i = 0; i < 20; i += 1) {
    const response = proxy(request());
    assert.equal(response.status, 200, `request ${i + 1}`);
  }

  const blocked = proxy(request());
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "60");
  assert.equal(blocked.headers.get("x-ratelimit-remaining"), "0");

  const otherClient = proxy(
    new NextRequest("http://localhost:2010/api/bot/auth/login", {
      headers: { "x-real-ip": "203.0.113.51" },
    }),
  );
  assert.equal(otherClient.status, 200);
});

test("proxy does not rate limit the health endpoint", () => {
  resetRateLimits();
  for (let i = 0; i < 300; i += 1) {
    const response = proxy(
      new NextRequest("http://localhost:2010/api/health", {
        headers: { "x-real-ip": "203.0.113.60" },
      }),
    );
    assert.equal(response.status, 200, `request ${i + 1}`);
  }
});

test("proxy fails closed without NEXT_PUBLIC_SITE_URL in production", () => {
  const restoreSiteUrl = installSiteUrl(undefined);
  const restoreNodeEnv = installNodeEnv("production");
  try {
    const request = new NextRequest("http://evil.com/profile", {
      headers: { cookie: "" },
    });
    const response = proxy(request);
    assert.equal(response.status, 500);
    assert.equal(response.headers.get("location"), null);
    assert.equal(getSiteOrigin(request), "");
  } finally {
    restoreNodeEnv();
    restoreSiteUrl();
  }
});
