import type {
  UserSession,
  WebRegisterRequest,
  WebLoginRequest,
  WebPasswordChangeRequest,
  SanitizedUser,
  SubscriptionlinkResponse,
  TrialSubscriptionResponse,
  TariffsResponse,
  FeaturesResponse,
  ReferralStatsResponse,
  PartnerStatsResponse,
  PartnerProfileResponse,
  PartnerPublicInfoResponse,
  PartnerApplyRequest,
  PartnerApplyResponse,
  PartnerRenewRequest,
  PartnerRenewResponse,
  PartnerChannelList,
  PartnerChannelAddRequest,
  PartnerChannelVerifyResult,
  CoOwnerProfileResponse,
  CoOwnerLinkResponse,
  CoOwnerUsersResponse,
  CoOwnerCsvImportResponse,
  CoOwnerPaymentsResponse,
  CoOwnerStatsResponse,
  AutopostRequest,
  AutopostResult,
  Location,
  LocationsResponse,
  AdminHealthResponse,
  UserListResponse,
  AbuseUsersResponse,
  ManagedUserDetail,
  ManagedUserActionResponse,
  PanelStatusResponse,
  CreateCheckoutRequest,
  CheckoutResponse,
  TestSubscriptionRequest,
  PaymentStatusResponse,
  TestSubscriptionResponse,
  CustomTariffParams,
  CustomTariffGenerateResponse,
} from "./types";
import { CSV_IMPORT_TIMEOUT_MS } from "./constants";
import { t } from "./i18n";

export const API_BASE_URL = "/api/bot";
export const REQUEST_TIMEOUT_MS = 15_000;
export const HEALTH_POLL_INTERVAL_MS = 10_000;
export const PANEL_STATUS_POLL_INTERVAL_MS = 5_000;
export const TELEGRAM_POLL_INTERVAL_MS = 1_500;
export const TELEGRAM_POLL_TIMEOUT_MS = 120_000;

export const SESSION_HOST_EVENT = "vpn:session-host";

// Локальные лимиты и кулдауны в localStorage - только UX, а не защита API:
// пользователь может изменить их в браузере, поэтому частоту проверяет сервер.
const RATE_LIMIT_STORAGE_KEY = "vpn_rate_limits";

function readRateLimits(): Record<string, number> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(RATE_LIMIT_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeRateLimits(limits: Record<string, number>): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(limits));
  } catch {}
}

function rateLimit(key: string, minIntervalMs: number): boolean {
  const now = Date.now();
  const limits = readRateLimits();
  const last = limits[key] || 0;
  if (now - last < minIntervalMs) return false;
  limits[key] = now;
  writeRateLimits(limits);
  return true;
}

const COOLDOWN_STORAGE_PREFIX = "vpn_cooldown:";

function readEndpointCooldown(path: string): number {
  if (typeof localStorage === "undefined") return 0;
  try {
    const value = Number(localStorage.getItem(COOLDOWN_STORAGE_PREFIX + path));
    if (!value) return 0;
    if (value <= Date.now()) {
      localStorage.removeItem(COOLDOWN_STORAGE_PREFIX + path);
      return 0;
    }
    return value;
  } catch {
    return 0;
  }
}

function setEndpointCooldown(path: string, ms: number): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(COOLDOWN_STORAGE_PREFIX + path, String(Date.now() + ms));
  } catch {}
}

function clearEndpointCooldown(path: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(COOLDOWN_STORAGE_PREFIX + path);
  } catch {}
}

function notifySessionHost(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(SESSION_HOST_EVENT));
  } catch {}
}

function normalizeApiCode(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.replace(/^texts\./, "").toLowerCase();
  return /^[a-z0-9_]+$/.test(code) ? code : undefined;
}

const TOP_LEVEL_PARAM_ALIASES: Record<string, string> = {
  error_count: "count",
  plan_id: "plan_id",
  plan_name: "plan_name",
  url: "url",
  row: "row",
  email: "email",
  columns: "columns",
  limit: "limit",
  value: "value",
  status: "status",
};

function apiParams(payload: Record<string, unknown>): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [payloadKey, paramKey] of Object.entries(TOP_LEVEL_PARAM_ALIASES)) {
    const value = payload[payloadKey];
    if (typeof value === "string" || typeof value === "number") result[paramKey] = value;
  }
  const raw = payload.params;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" || typeof value === "number") result[key] = value;
  }
  return result;
}

function extractErrorMessage(payload: Record<string, unknown>, status: number): string {
  const code =
    normalizeApiCode(payload.code) ??
    normalizeApiCode(payload.Error) ??
    normalizeApiCode(payload.error);
  if (code) {
    const key = `texts.api_${code}`;
    const message = t(key, apiParams(payload));
    if (message !== key) return message;
  }
  if (Array.isArray(payload.detail)) {
    return t("texts.api_validation_error", { count: payload.detail.length });
  }
  return t("texts.api_unexpected_error", { status });
}

interface CombinedSignal {
  signal: AbortSignal;
  dispose: () => void;
}

function combineSignals(signals: AbortSignal[]): CombinedSignal {
  if (typeof AbortSignal.any === "function") {
    return { signal: AbortSignal.any(signals), dispose: () => {} };
  }

  const controller = new AbortController();
  const cleanups: Array<() => void> = [];
  const abort = (reason?: unknown): void => {
    controller.abort(reason);
    for (const cleanup of cleanups) cleanup();
  };
  for (const signal of signals) {
    if (signal.aborted) {
      abort(signal.reason);
      break;
    }
    const listener = (): void => abort(signal.reason);
    signal.addEventListener("abort", listener, { once: true });
    cleanups.push(() => signal.removeEventListener("abort", listener));
  }
  return {
    signal: controller.signal,
    dispose: () => {
      for (const cleanup of cleanups) cleanup();
    },
  };
}

function retryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly authExpired: boolean;
  readonly payload: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = "unexpected_error",
    authExpired = false,
    payload: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.authExpired = authExpired;
    this.payload = payload;
  }
}

interface FetchJsonOptions extends RequestInit {
  timeoutMs?: number;
  ignoreAuthExpiry?: boolean;
}

export async function fetchJson<T>(path: string, options: FetchJsonOptions = {}): Promise<T> {
  const { timeoutMs = REQUEST_TIMEOUT_MS, ignoreAuthExpiry = false, ...requestOptions } = options;
  const target = path.startsWith("/")
    ? path.startsWith("/api/")
      ? path
      : `${API_BASE_URL}${path}`
    : `${API_BASE_URL}/${path}`;

  const blockedUntil = readEndpointCooldown(target);
  if (blockedUntil > 0) {
    throw new ApiError(t("texts.rate_limited"), 429, "rate_limited", false);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = requestOptions.signal
    ? combineSignals([requestOptions.signal, timeoutSignal])
    : null;
  const signal = combined?.signal ?? timeoutSignal;

  let res: Response;
  try {
    res = await fetch(target, {
      ...requestOptions,
      cache: "no-store",
      credentials: "same-origin",
      headers,
      signal,
    });
  } catch {
    if (requestOptions.signal?.aborted) {
      throw new ApiError(t("texts.api_unavailable"), 499, "aborted", false);
    }
    const timedOut = timeoutSignal.aborted;
    // AbortSignal вызывающего означает отмену операции, а не сбой upstream.
    // Остальные сетевые ошибки должны давать backoff даже при внешнем signal
    // (polling иначе будет долбить api каждый тик).
    setEndpointCooldown(target, timedOut ? 5_000 : 1_500);
    throw new ApiError(
      timedOut ? t("texts.api_timeout") : t("texts.api_unavailable"),
      timedOut ? 504 : 503,
      timedOut ? "timeout" : "network",
      false,
    );
  } finally {
    combined?.dispose();
  }

  const parsed: unknown = await res.json().catch(() => null);
  const payload =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};

  if (!res.ok) {
    const authExpired = payload.auth_expired === true && !ignoreAuthExpiry;
    const message = extractErrorMessage(payload, res.status);
    const code =
      normalizeApiCode(payload.code) ?? normalizeApiCode(payload.Error) ?? "unexpected_error";
    const retryAfter = retryAfterMs(res.headers.get("retry-after"));

    if (authExpired) {
      clearStoredUser();
      notifySessionHost();
    }
    if (res.status === 429) {
      setEndpointCooldown(target, retryAfter ?? 15_000);
    }
    if (res.status >= 500) {
      setEndpointCooldown(target, retryAfter ?? 3_000);
    }

    throw new ApiError(message, res.status, code, authExpired, payload);
  }

  if (parsed !== payload) {
    throw new ApiError(t("texts.api_bot_response_invalid"), 502, "invalid_response", false);
  }

  clearEndpointCooldown(target);

  const result = { ...payload };
  delete result.auth_expired;
  return result as T;
}

export async function getPartnerPublicInfo(): Promise<PartnerPublicInfoResponse> {
  return fetchJson<PartnerPublicInfoResponse>(`${API_BASE_URL}/partner/public-info`);
}

export async function getHealth() {
  if (!rateLimit("health", 2000)) {
    throw new ApiError(t("texts.rate_limited"), 429, "rate_limited");
  }
  return fetchJson<{ status: string; version: string }>(`${API_BASE_URL}/health`);
}

export async function getFeatures(): Promise<FeaturesResponse> {
  return fetchJson<FeaturesResponse>(`${API_BASE_URL}/config/features`);
}

export async function startTelegramAuth(): Promise<{
  url: string;
  state: string;
}> {
  return fetchJson(`${API_BASE_URL}/auth/telegram/start`, {
    method: "POST",
    ignoreAuthExpiry: true,
  });
}

export async function pollTelegramAuth(
  state: string,
  signal?: AbortSignal,
): Promise<{ status: string }> {
  return fetchJson<{ status: string }>(
    `${API_BASE_URL}/auth/telegram/status/${encodeURIComponent(state)}`,
    { ignoreAuthExpiry: true, signal },
  );
}

export async function startTelegramLink(): Promise<{
  url: string;
  state: string;
}> {
  return fetchJson(`${API_BASE_URL}/auth/telegram/link-start`, {
    method: "POST",
  });
}

export async function getTariffs(): Promise<TariffsResponse> {
  const data = await fetchJson<TariffsResponse>(`${API_BASE_URL}/tariffs`);
  return { tariffs: data.tariffs || [], tariff_mode: data.tariff_mode };
}

export async function getLocations(): Promise<Location[]> {
  const data = await fetchJson<LocationsResponse>(`${API_BASE_URL}/locations`);
  return data.locations || [];
}

export async function getPanelStatus(): Promise<PanelStatusResponse> {
  if (!rateLimit("panel-status", 2000)) {
    throw new ApiError(t("texts.rate_limited"), 429, "rate_limited");
  }
  return fetchJson<PanelStatusResponse>(`${API_BASE_URL}/stats/panel-status`);
}

export async function registerUser(req: WebRegisterRequest): Promise<UserSession> {
  return fetchJson<UserSession>(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    body: JSON.stringify(req),
    ignoreAuthExpiry: true,
  });
}

export async function loginUser(req: WebLoginRequest): Promise<UserSession> {
  return fetchJson<UserSession>(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    body: JSON.stringify(req),
    ignoreAuthExpiry: true,
  });
}

export async function getMe(signal?: AbortSignal): Promise<SanitizedUser> {
  return fetchJson<SanitizedUser>(`${API_BASE_URL}/profile`, { signal });
}

export async function getPartnerPendingStatus(): Promise<{
  has_pending_application: boolean;
}> {
  return fetchJson(`${API_BASE_URL}/partner/pending-status`);
}

export async function logoutUser(): Promise<void> {
  // Ошибка не подавляется: вызывающий решает, инвалидировать сессию принудительно
  // или оставить пользователя авторизованным.
  await fetchJson(`${API_BASE_URL}/auth/logout`, { method: "POST" });
}

export async function changePassword(req: WebPasswordChangeRequest) {
  return fetchJson(`${API_BASE_URL}/auth/change-password`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function changeLanguage(language: string) {
  return fetchJson(`${API_BASE_URL}/profile/language`, {
    method: "PATCH",
    body: JSON.stringify({ language }),
  });
}

export async function trialSubscription(signal?: AbortSignal): Promise<TrialSubscriptionResponse> {
  return fetchJson<TrialSubscriptionResponse>(`${API_BASE_URL}/subscription/trial`, {
    method: "POST",
    signal,
  });
}

export async function getSubscriptionLink(signal?: AbortSignal): Promise<SubscriptionlinkResponse> {
  return fetchJson<SubscriptionlinkResponse>(`${API_BASE_URL}/subscription/link`, {
    signal,
  });
}

export async function createCheckout(
  req: CreateCheckoutRequest,
  signal?: AbortSignal,
): Promise<CheckoutResponse> {
  const body = { ...req, email: req.email?.trim() || "" };
  return fetchJson<CheckoutResponse>(`${API_BASE_URL}/payments/create-checkout`, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

export async function getPaymentStatus(paymentId: string): Promise<PaymentStatusResponse> {
  return fetchJson<PaymentStatusResponse>(
    `${API_BASE_URL}/payments/${encodeURIComponent(paymentId)}/status`,
  );
}

export async function createTestSubscription(
  req: TestSubscriptionRequest,
  signal?: AbortSignal,
): Promise<TestSubscriptionResponse> {
  return fetchJson<TestSubscriptionResponse>(`${API_BASE_URL}/subscription/test`, {
    method: "POST",
    body: JSON.stringify(req),
    signal,
  });
}

export async function getReferralStats(): Promise<ReferralStatsResponse> {
  return fetchJson<ReferralStatsResponse>(`${API_BASE_URL}/referrals/stats`);
}

export async function getPartnerProfile(): Promise<PartnerProfileResponse> {
  return fetchJson<PartnerProfileResponse>(`${API_BASE_URL}/partner/profile`);
}

export async function getPartnerStats(): Promise<PartnerStatsResponse> {
  return fetchJson<PartnerStatsResponse>(`${API_BASE_URL}/partner/stats`);
}

export async function getCoOwnerProfile(): Promise<CoOwnerProfileResponse> {
  return fetchJson<CoOwnerProfileResponse>(`${API_BASE_URL}/co-owners/profile`);
}

export async function getCoOwnerStats(): Promise<CoOwnerStatsResponse> {
  return fetchJson<CoOwnerStatsResponse>(`${API_BASE_URL}/co-owners/stats`);
}

export async function getCoOwnerUsers(search = ""): Promise<CoOwnerUsersResponse> {
  const query = search.trim().slice(0, 64);
  const suffix = query ? `?search=${encodeURIComponent(query)}` : "";
  return fetchJson<CoOwnerUsersResponse>(`${API_BASE_URL}/co-owners/users${suffix}`);
}

export async function getCoOwnerPayments(): Promise<CoOwnerPaymentsResponse> {
  return fetchJson<CoOwnerPaymentsResponse>(`${API_BASE_URL}/co-owners/payments`);
}

export async function rotateCoOwnerLink(): Promise<CoOwnerLinkResponse> {
  return fetchJson<CoOwnerLinkResponse>(`${API_BASE_URL}/co-owners/link/rotate`, {
    method: "POST",
  });
}

export async function importCoOwnerCsv(file: File): Promise<CoOwnerCsvImportResponse> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return fetchJson<CoOwnerCsvImportResponse>(`${API_BASE_URL}/co-owners/csv/import`, {
    method: "POST",
    body: JSON.stringify({ filename: file.name, content_base64: btoa(binary) }),
    timeoutMs: CSV_IMPORT_TIMEOUT_MS,
  });
}

export async function partnerApply(req: PartnerApplyRequest): Promise<PartnerApplyResponse> {
  return fetchJson<PartnerApplyResponse>(`${API_BASE_URL}/partner/apply`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function partnerRenew(req: PartnerRenewRequest): Promise<PartnerRenewResponse> {
  return fetchJson<PartnerRenewResponse>(`${API_BASE_URL}/partner/renew`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function generateCustomTariff(req: {
  traffic_gb: number;
  ip_limit: number;
  duration_days: number;
  servers?: string[];
}): Promise<CustomTariffGenerateResponse> {
  return fetchJson<CustomTariffGenerateResponse>(`${API_BASE_URL}/tariffs/custom/generate`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function getCustomTariffParams(): Promise<CustomTariffParams> {
  return fetchJson<CustomTariffParams>(`${API_BASE_URL}/tariffs/custom/params`);
}

export async function partnerWithdraw(req: {
  amount: number;
  fio: string;
  phone: string;
  bank: string;
}) {
  return fetchJson(`${API_BASE_URL}/partner/withdraw`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function getPartnerChannels(): Promise<PartnerChannelList> {
  return fetchJson<PartnerChannelList>(`${API_BASE_URL}/partner/channels`);
}

export async function addPartnerChannel(req: PartnerChannelAddRequest) {
  return fetchJson<PartnerChannelList>(`${API_BASE_URL}/partner/channels`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function removePartnerChannel(channel_id: number) {
  return fetchJson(`${API_BASE_URL}/partner/channels/${encodeURIComponent(String(channel_id))}`, {
    method: "DELETE",
  });
}

export async function verifyPartnerChannels(): Promise<PartnerChannelVerifyResult> {
  return fetchJson<PartnerChannelVerifyResult>(`${API_BASE_URL}/partner/channels/verify`, {
    method: "POST",
  });
}

export async function partnerAutopost(req: AutopostRequest) {
  return fetchJson<AutopostResult>(`${API_BASE_URL}/partner/autopost`, {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function getAdminHealth(): Promise<AdminHealthResponse> {
  if (!rateLimit("admin-health", 2000)) {
    throw new ApiError(t("texts.rate_limited"), 429, "rate_limited");
  }
  return fetchJson<AdminHealthResponse>(`/api/admin/health`);
}

export async function getAdminPanelStatus(): Promise<PanelStatusResponse> {
  if (!rateLimit("admin-panel-status", 2000)) {
    throw new ApiError(t("texts.rate_limited"), 429, "rate_limited");
  }
  return fetchJson<PanelStatusResponse>(`/api/admin/panel-status`);
}

export async function getUsers(
  page = 1,
  limit = 50,
  search = "",
  coOwner = false,
): Promise<UserListResponse> {
  let url = `/api/admin/users?page=${page}&limit=${limit}`;
  if (search) {
    url += `&search=${encodeURIComponent(search)}`;
  }
  if (coOwner) {
    url += "&co_owner=1";
  }
  return fetchJson<UserListResponse>(url);
}

export interface PublicLinks {
  site_url?: string;
  support_url?: string;
  qna_url?: string;
  privacy_policy_url?: string;
  public_offer_url?: string;
  tiktok_url?: string;
  youtube_url?: string;
  telegram_url?: string;
  terms_of_service_url?: string;
  telegram_bot_username?: string;
  telegram_channel_username?: string;
  telegram_chat_url?: string;
  email_url?: string;
}

export function getPublicLinksFromFeatures(features: FeaturesResponse | null): PublicLinks {
  const links: Record<string, string> = features?.public_links ?? {};
  const get = (key: string): string | undefined => {
    const v = links[key];
    return typeof v === "string" && v.trim() ? v : undefined;
  };
  return {
    site_url: get("site_url") || process.env.NEXT_PUBLIC_SITE_URL,
    support_url: get("support_url"),
    qna_url: get("qna_url") || "/qa",
    privacy_policy_url: get("privacy_policy_url") || "/privacy",
    public_offer_url: get("public_offer_url") || "/offer",
    tiktok_url: get("tiktok_url"),
    youtube_url: get("youtube_url"),
    telegram_url: get("telegram_url"),
    terms_of_service_url: get("terms_of_service_url") || "/tos",
    telegram_bot_username: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || undefined,
    telegram_channel_username: process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_USERNAME || undefined,
    telegram_chat_url: process.env.NEXT_PUBLIC_TELEGRAM_CHAT || undefined,
    email_url: process.env.NEXT_PUBLIC_EMAIL_URL || undefined,
  };
}

export async function getAbuseUsers(): Promise<AbuseUsersResponse> {
  return fetchJson<AbuseUsersResponse>(`/api/admin/abuse-users`);
}

export async function clearAbuse(userId: number) {
  return fetchJson(`/api/admin/users/${userId}/clear-abuse`, {
    method: "POST",
  });
}

export type ManagedUserScope = "admin" | "co-owner";

function managedUserUrl(scope: ManagedUserScope, userId: number, action: string): string {
  const base =
    scope === "admin" ? `/api/admin/users/${userId}` : `${API_BASE_URL}/co-owners/users/${userId}`;
  return `${base}/${action}`;
}

async function managedUserAction(
  scope: ManagedUserScope,
  userId: number,
  action: string,
  body?: Record<string, unknown>,
): Promise<ManagedUserActionResponse> {
  return fetchJson<ManagedUserActionResponse>(managedUserUrl(scope, userId, action), {
    method: "POST",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export async function getManagedUserDetail(
  userId: number,
  scope: ManagedUserScope = "admin",
): Promise<ManagedUserDetail> {
  return fetchJson<ManagedUserDetail>(managedUserUrl(scope, userId, "detail"));
}

export async function deleteManagedUser(userId: number, scope: ManagedUserScope = "admin") {
  return managedUserAction(scope, userId, "delete");
}

export async function messageManagedUser(
  userId: number,
  text: string,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "message", { text });
}

export async function changeManagedUserIpLimit(
  userId: number,
  ipLimit: number,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "ip-limit", { ip_limit: ipLimit });
}

export async function banManagedUser(
  userId: number,
  reason: string,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "ban", { reason });
}

export async function unbanManagedUser(
  userId: number,
  reason: string,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "unban", { reason });
}

export async function resetManagedUserTrial(userId: number, scope: ManagedUserScope = "admin") {
  return managedUserAction(scope, userId, "reset-trial");
}

export async function resetManagedUserReferral(userId: number, scope: ManagedUserScope = "admin") {
  return managedUserAction(scope, userId, "reset-referral");
}

export async function addManagedUserTraffic(
  userId: number,
  gb: number,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "add-traffic", { gb });
}

export async function deleteManagedUserSubscription(
  userId: number,
  scope: ManagedUserScope = "admin",
) {
  return managedUserAction(scope, userId, "delete-subscription");
}

const USER_KEY = "vpn_user";

export function writeStoredUser(value: unknown): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(value));
  } catch {}
}

export function clearStoredUser(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(RATE_LIMIT_STORAGE_KEY);
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(COOLDOWN_STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
}
