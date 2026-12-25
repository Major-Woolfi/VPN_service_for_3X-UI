import { Constants, HttpHeaders } from "./constants";

export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
}

interface RateLimitWindow {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_KEYS = Constants.MAX_TRACKED_KEYS;

const DEFAULT_TRUST_PROXY_COUNT = Constants.DEFAULT_TRUST_PROXY_COUNT;
const IPV4_PATTERN = Constants.IPV4_PATTERN;
const IPV6_PATTERN = Constants.IPV6_PATTERN;

export interface ApiRateLimit {
  scope: string;
  rule: RateLimitRule;
}

const API_RULES: Array<{ prefix: string; scope: string; rule: RateLimitRule }> = [
  { prefix: "/api/sbp/", scope: "sbp", rule: { limit: 30, windowMs: 60_000 } },
  { prefix: Constants.API_ADMIN_PREFIX, scope: "admin", rule: { limit: 120, windowMs: 60_000 } },
  {
    prefix: `${Constants.API_BOT_PREFIX}/auth/`,
    scope: "auth",
    rule: { limit: 20, windowMs: 60_000 },
  },
  {
    prefix: `${Constants.API_BOT_PREFIX}/payments/`,
    scope: "payments",
    rule: { limit: 30, windowMs: 60_000 },
  },
  {
    prefix: `${Constants.API_BOT_PREFIX}/subscription/`,
    scope: "subscription",
    rule: { limit: 30, windowMs: 60_000 },
  },
  { prefix: Constants.API_SESSION_PREFIX, scope: "session", rule: { limit: 30, windowMs: 60_000 } },
];

const DEFAULT_API_RULE: ApiRateLimit = {
  scope: "default",
  rule: { limit: 240, windowMs: 60_000 },
};
const BYPASS_PATHS = new Set<string>([Constants.API_HEALTH_PATH, Constants.API_BOT_HEALTH_PATH]);

const windows = new Map<string, RateLimitWindow>();

function pruneExpired(now: number): void {
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key);
  }
}

function trackWindow(key: string, now: number): RateLimitWindow {
  if (windows.size >= MAX_TRACKED_KEYS) {
    pruneExpired(now);
    if (windows.size >= MAX_TRACKED_KEYS) {
      const overflow = windows.size - MAX_TRACKED_KEYS + 1;
      let removed = 0;
      for (const key of windows.keys()) {
        windows.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }
  const created: RateLimitWindow = { count: 0, resetAt: now };
  windows.set(key, created);
  return created;
}

function isValidIpv4(candidate: string): boolean {
  if (!IPV4_PATTERN.test(candidate)) return false;
  return candidate.split(".").every((part) => Number(part) <= 255);
}

function normalizeIp(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const bracketed = /^\[([0-9a-f:.]+)\](?::\d+)?$/i.exec(trimmed);
  let candidate = bracketed ? bracketed[1] : trimmed;

  const ipv4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(candidate);
  if (ipv4WithPort) candidate = ipv4WithPort[1];

  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(candidate);
  if (mapped) candidate = mapped[1];

  if (isValidIpv4(candidate)) return candidate;
  if (candidate.includes(":") && IPV6_PATTERN.test(candidate)) {
    return candidate.toLowerCase();
  }
  return "";
}

let warnedMissingTrustProxy = false;

export function getTrustProxyCount(): number {
  const rawValue = process.env.TRUST_PROXY_COUNT;
  const raw = Number(rawValue);
  if (rawValue === undefined || rawValue.trim() === "" || !Number.isInteger(raw) || raw < 0) {
    if (process.env.NODE_ENV === "production" && !warnedMissingTrustProxy) {
      warnedMissingTrustProxy = true;
      console.warn(
        "[rate-limit] TRUST_PROXY_COUNT не задан: все клиенты делят один бакет. " +
          "За nginx задайте TRUST_PROXY_COUNT=1.",
      );
    }
    return DEFAULT_TRUST_PROXY_COUNT;
  }
  return raw;
}

export function getClientIp(headers: Headers, trustProxyCount = getTrustProxyCount()): string {
  if (trustProxyCount <= 0) return "unknown";

  const forwarded = (headers.get(HttpHeaders.X_FORWARDED_FOR.toLowerCase()) || "")
    .split(",")
    .map((part) => normalizeIp(part))
    .filter(Boolean);
  if (forwarded.length >= trustProxyCount) {
    return forwarded[forwarded.length - trustProxyCount];
  }

  const realIp = normalizeIp(headers.get(HttpHeaders.X_REAL_IP.toLowerCase()) || "");
  if (realIp) return realIp;

  return normalizeIp(headers.get("cf-connecting-ip") || "") || "unknown";
}

export function getApiRateLimit(pathname: string): ApiRateLimit | null {
  if (BYPASS_PATHS.has(pathname)) return null;
  for (const entry of API_RULES) {
    if (pathname.startsWith(entry.prefix)) {
      return { scope: entry.scope, rule: entry.rule };
    }
  }
  return DEFAULT_API_RULE;
}

export function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  now = Date.now(),
): RateLimitResult {
  let window = windows.get(key);
  if (!window || window.resetAt <= now) {
    window = trackWindow(key, now);
    window.resetAt = now + rule.windowMs;
  }

  if (window.count >= rule.limit) {
    return {
      allowed: false,
      limit: rule.limit,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((window.resetAt - now) / 1000)),
    };
  }

  window.count += 1;
  return {
    allowed: true,
    limit: rule.limit,
    remaining: Math.max(0, rule.limit - window.count),
    retryAfterSec: 0,
  };
}

export function resetRateLimits(): void {
  windows.clear();
}
