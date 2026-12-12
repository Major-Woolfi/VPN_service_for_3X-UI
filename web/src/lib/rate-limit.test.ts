import assert from "node:assert/strict";
import test from "node:test";

import { consumeRateLimit, getApiRateLimit, getClientIp, resetRateLimits } from "./rate-limit";

function headers(values: Record<string, string>): Headers {
  return new Headers(values);
}

test("getClientIp prefers a validated real IP from a trusted proxy", () => {
  assert.equal(getClientIp(headers({ "x-real-ip": "203.0.113.7" }), 1), "203.0.113.7");
  assert.equal(getClientIp(headers({ "x-real-ip": "203.0.113.7:8443" }), 1), "203.0.113.7");
  assert.equal(getClientIp(headers({ "x-real-ip": "[2001:db8::1]:443" }), 1), "2001:db8::1");
  assert.equal(getClientIp(headers({ "x-real-ip": "::ffff:203.0.113.7" }), 1), "203.0.113.7");
  // Полный IPv6 без "::" не должен терять последнюю группу как мнимый порт.
  assert.equal(
    getClientIp(headers({ "x-real-ip": "2001:db8:0:0:0:0:0:1" }), 1),
    "2001:db8:0:0:0:0:0:1",
  );
});

test("getClientIp ignores client-controlled headers without a trusted proxy", () => {
  assert.equal(getClientIp(headers({ "x-real-ip": "203.0.113.7" }), 0), "unknown");
  assert.equal(getClientIp(headers({ "x-forwarded-for": "203.0.113.7" }), 0), "unknown");
  assert.equal(getClientIp(headers({ "cf-connecting-ip": "203.0.113.7" }), 0), "unknown");
});

test("getClientIp walks the forwarded chain from the trusted edge", () => {
  const chained = headers({
    "x-forwarded-for": "198.51.100.4, 203.0.113.9, 10.0.0.2",
  });
  assert.equal(getClientIp(chained, 1), "10.0.0.2");
  assert.equal(getClientIp(chained, 2), "203.0.113.9");
  assert.equal(getClientIp(chained, 3), "198.51.100.4");
});

test("getClientIp rejects malformed addresses and falls back to unknown", () => {
  assert.equal(getClientIp(headers({ "x-real-ip": "999.1.1.1" }), 1), "unknown");
  assert.equal(getClientIp(headers({ "x-real-ip": "not-an-ip" }), 1), "unknown");
});

test("getApiRateLimit applies stricter limits to sensitive routes", () => {
  assert.equal(getApiRateLimit("/api/health"), null);
  assert.equal(getApiRateLimit("/api/bot/auth/login")?.scope, "auth");
  assert.equal(getApiRateLimit("/api/bot/payments/create-checkout")?.scope, "payments");
  assert.equal(getApiRateLimit("/api/admin/users")?.scope, "admin");
  assert.equal(getApiRateLimit("/api/bot/profile")?.scope, "default");
});

test("consumeRateLimit blocks requests over the window limit and reports retry", () => {
  resetRateLimits();
  const rule = { limit: 2, windowMs: 60_000 };
  const now = 1_000_000;

  assert.equal(consumeRateLimit("ip:1", rule, now).allowed, true);
  assert.equal(consumeRateLimit("ip:1", rule, now + 1).allowed, true);

  const blocked = consumeRateLimit("ip:1", rule, now + 2);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 60);
  assert.equal(blocked.remaining, 0);

  assert.equal(consumeRateLimit("ip:1", rule, now + 60_000).allowed, true);
});

test("consumeRateLimit tracks keys independently", () => {
  resetRateLimits();
  const rule = { limit: 1, windowMs: 10_000 };
  assert.equal(consumeRateLimit("ip:1", rule, 1_000).allowed, true);
  assert.equal(consumeRateLimit("ip:2", rule, 1_000).allowed, true);
  assert.equal(consumeRateLimit("ip:1", rule, 2_000).allowed, false);
});
