import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { Constants, Routes } from "./constants";
import { safeNextPath } from "./safe-next";

const DEV_SIGNING_SECRET = Constants.DEV_SIGNING_SECRET;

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

export function createSessionExpiredToken(next: string): string {
  return signNext(safeNextPath(next, Routes.PROFILE));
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
  const normalized = safeNextPath(next, Routes.PROFILE);
  const params = new URLSearchParams({
    next: normalized,
    sig: createSessionExpiredToken(normalized),
  });
  return `/api/session/expired?${params.toString()}`;
}
