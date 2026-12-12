import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { safeNextPath } from "./safe-next";

const DEV_SIGNING_SECRET = "development-secret";

let warnedMissingSecret = false;

function getSigningSecret(): string | null {
  const secret = process.env.SESSION_SIGNING_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn(
        "[session-expired] SESSION_SIGNING_SECRET не задан: signed redirect отключён. " +
          "Задайте секрет не короче 32 символов.",
      );
    }
    return null;
  }
  return DEV_SIGNING_SECRET;
}

function signNext(next: string): string {
  const secret = getSigningSecret();
  if (!secret) return "";
  return createHmac("sha256", secret).update(next).digest("hex");
}

// Подпись разрешает внутренний редирект даже если браузер пометил переход как cross-site.
// Без подписи такой запрос остаётся запрещённым.
export function createSessionExpiredToken(next: string): string {
  return signNext(safeNextPath(next, "/profile"));
}

export function verifySessionExpiredToken(next: string | null, token: string | null): boolean {
  if (!next || !token) return false;
  const normalized = safeNextPath(next, "");
  if (!normalized) return false;
  const expected = signNext(normalized);
  if (!expected || expected.length !== token.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(token, "hex"));
  } catch {
    return false;
  }
}

export function buildSessionExpiredRedirect(next: string): string {
  const normalized = safeNextPath(next, "/profile");
  const params = new URLSearchParams({
    next: normalized,
    sig: createSessionExpiredToken(normalized),
  });
  return `/api/session/expired?${params.toString()}`;
}
