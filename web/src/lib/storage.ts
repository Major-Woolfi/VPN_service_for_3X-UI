import { Constants } from "./constants";

const OMIT_KEYS = new Set<string>(Constants.STORAGE_OMIT_KEYS);

type Sanitizable = Record<string, unknown>;

function isRecord(value: unknown): value is Sanitizable {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeStoredValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeStoredValue(item));
  }
  if (!isRecord(value)) {
    return value;
  }
  const result: Sanitizable = {};
  for (const [key, item] of Object.entries(value)) {
    if (OMIT_KEYS.has(key) || key === "url") {
      continue;
    }
    result[key] = sanitizeStoredValue(item);
  }
  return result;
}

export function getStoredToken(): string | null {
  const user = getStoredUser();
  const token = user?.token;
  return typeof token === "string" && token ? token : null;
}

export function getStoredUser(): Sanitizable | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(Constants.USER_STORAGE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredUser(user: unknown): void {
  if (typeof localStorage === "undefined") return;
  const sanitized = sanitizeStoredValue(user);
  localStorage.setItem(Constants.USER_STORAGE_KEY, JSON.stringify(sanitized));
}

export function clearStoredUser(): void {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(Constants.USER_STORAGE_KEY);
}
