import { Constants } from "./constants";
import { t } from "./i18n";
import { clearStoredUser, getStoredToken } from "./storage";
import type {
  AdminHealthResponse,
  AdminPanelStatusResponse,
  ChangePasswordRequest,
  CheckoutRequest,
  CheckoutResponse,
  CoOwnerLinkResponse,
  CoOwnerProfileResponse,
  CoOwnerStatsResponse,
  CoOwnerUsersResponse,
  CsvImportResponse,
  CustomTariffParams,
  CustomTariffResponse,
  FeaturesResponse,
  HealthResponse,
  LavaFingerprintCollectRequest,
  LavaFingerprintCollectResponse,
  LavaSessionInfo,
  LavaSubmitRequest,
  LavaSubmitResponse,
  Location,
  LoginResponse,
  MessageResponse,
  PartnerProfileResponse,
  PartnerPublicInfoResponse,
  PartnerStatsResponse,
  PaymentCardsResponse,
  PaymentStatusResponse,
  PlategaSessionInfo,
  PublicLinks,
  ReferralStatsResponse,
  RegisterRequest,
  RegisterResponse,
  SanitizedUser,
  SubscriptionlinkResponse,
  TelegramLoginStartResponse,
  TelegramLoginStatusResponse,
  TelegramLinkStartResponse,
  TelegramLinkStatusResponse,
  TrialSubscriptionResponse,
  TariffsResponse,
  UserListResponse,
} from "./types";

export { type PublicLinks } from "./types";

export const API_BASE_URL = Constants.API_BASE_URL;
export const HEALTH_POLL_INTERVAL_MS = Constants.HEALTH_POLL_INTERVAL_MS;
export const PANEL_STATUS_POLL_INTERVAL_MS = Constants.PANEL_STATUS_POLL_INTERVAL_MS;
export const SESSION_HOST_EVENT = Constants.SESSION_HOST_EVENT;
export const TELEGRAM_POLL_INTERVAL_MS = Constants.TELEGRAM_POLL_INTERVAL_MS;
export const TELEGRAM_POLL_TIMEOUT_MS = Constants.TELEGRAM_POLL_TIMEOUT_MS;

export { clearStoredUser, getStoredUser, getStoredToken, writeStoredUser } from "./storage";

const BOT = Constants.API_BASE_URL;
const ADMIN = Constants.API_ADMIN_PREFIX;
const HEALTH = Constants.API_BOT_HEALTH_PATH;

type TranslationParams = Record<string, string | number>;

interface FetchOptions extends RequestInit {
  timeoutMs?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readParams(value: unknown): TranslationParams {
  if (!isRecord(value)) return {};
  const result: TranslationParams = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" || typeof item === "number") {
      result[key] = item;
    }
  }
  return result;
}

function defaultCode(status: number): string {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "too_many_attempts";
  if (status >= 500) return "internal_server_error";
  return "request_failed";
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly authExpired: boolean;
  readonly payload: Record<string, unknown>;

  constructor(
    payload: Record<string, unknown>,
    status: number,
    code?: string,
    message?: string,
    authExpired = false,
  ) {
    super(message ?? t(`texts.api_${code ?? defaultCode(status)}`, readParams(payload.params)));
    this.name = "ApiError";
    this.status = status;
    this.code = code ?? (typeof payload.code === "string" ? payload.code : defaultCode(status));
    this.authExpired = authExpired || payload.auth_expired === true;
    this.payload = payload;
  }
}

function errorFromPayload(payload: Record<string, unknown>, status: number): ApiError {
  const authExpired = payload.auth_expired === true;
  const detail = payload.detail;
  if (Array.isArray(detail)) {
    return new ApiError(
      payload,
      status,
      "validation_error",
      t("texts.api_validation_error", { count: detail.length }),
      authExpired,
    );
  }
  const code = typeof payload.code === "string" ? payload.code : defaultCode(status);
  return new ApiError(payload, status, code, undefined, authExpired);
}

function notifySessionExpired(): void {
  clearStoredUser();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_HOST_EVENT));
  }
}

export async function fetchJson<T>(
  url: string,
  options: FetchOptions = {},
  auth = false,
): Promise<T> {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onAbort = (): void => controller.abort(externalSignal?.reason);
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (externalSignal) {
    if (externalSignal.aborted) onAbort();
    else externalSignal.addEventListener("abort", onAbort, { once: true });
  }
  if (options.timeoutMs && options.timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);
  }

  const { timeoutMs, ...init } = options;
  void timeoutMs;
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body !== undefined) {
    headers.set("Content-Type", Constants.CONTENT_TYPE_JSON);
  }
  if (auth) {
    const token = getStoredToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    const response = await fetch(url, { ...init, headers, signal: controller.signal });
    const data: unknown = await response.json().catch(() => ({}));
    const payload: Record<string, unknown> = isRecord(data) ? data : {};
    if (!response.ok) {
      const error = errorFromPayload(payload, response.status);
      if (error.authExpired) notifySessionExpired();
      throw error;
    }
    if (isRecord(data)) delete data.auth_expired;
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (externalSignal?.aborted) throw err;
    if (timedOut || (err instanceof DOMException && err.name === "TimeoutError")) {
      throw new ApiError({}, 504, "timeout", t("texts.api_timeout"));
    }
    throw new ApiError({}, 503, "network", t("texts.api_unavailable"));
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
}

async function getJson<T>(path: string, options: FetchOptions = {}, auth = true): Promise<T> {
  return fetchJson<T>(path, options, auth);
}

async function sendJson<T>(
  path: string,
  body: unknown,
  options: FetchOptions = {},
  auth = true,
): Promise<T> {
  return fetchJson<T>(path, { ...options, method: "POST", body: JSON.stringify(body) }, auth);
}

export async function getMe(signal?: AbortSignal): Promise<SanitizedUser> {
  return getJson<SanitizedUser>(`${BOT}/profile`, { signal });
}

export async function loginUser(data: {
  web_login: string;
  password: string;
}): Promise<LoginResponse> {
  return sendJson<LoginResponse>(`${BOT}/auth/login`, data, {}, false);
}

export async function registerUser(data: RegisterRequest): Promise<RegisterResponse> {
  return sendJson<RegisterResponse>(`${BOT}/auth/register`, data, {}, false);
}

export async function logoutUser(): Promise<MessageResponse> {
  return sendJson<MessageResponse>(`${BOT}/auth/logout`, {});
}

export async function changePassword(data: ChangePasswordRequest): Promise<MessageResponse> {
  return sendJson<MessageResponse>(`${BOT}/auth/change-password`, data);
}

export async function changeLanguage(language: string): Promise<MessageResponse> {
  return fetchJson<MessageResponse>(
    `${BOT}/profile/language`,
    { method: "PATCH", body: JSON.stringify({ language }) },
    true,
  );
}

export async function startTelegramAuth(): Promise<TelegramLoginStartResponse> {
  return sendJson<TelegramLoginStartResponse>(`${BOT}/auth/telegram/start`, {}, {}, false);
}

export async function startTelegramLink(): Promise<TelegramLinkStartResponse> {
  return sendJson<TelegramLinkStartResponse>(`${BOT}/auth/telegram/link-start`, {});
}

export async function pollTelegramAuth(
  state: string,
  signal?: AbortSignal,
): Promise<TelegramLoginStatusResponse | TelegramLinkStatusResponse> {
  return getJson<TelegramLoginStatusResponse | TelegramLinkStatusResponse>(
    `${BOT}/auth/telegram/status/${encodeURIComponent(state)}`,
    { signal },
    false,
  );
}

export async function getHealth(
  signal?: AbortSignal,
): Promise<{ status: string; version: string }> {
  const data = await getJson<HealthResponse>(HEALTH, { signal }, false);
  return { status: data.status, version: data.version ?? "" };
}

export async function getAdminHealth(signal?: AbortSignal): Promise<AdminHealthResponse> {
  return getJson<AdminHealthResponse>(`${ADMIN}health`, { signal });
}

export async function getAdminPanelStatus(signal?: AbortSignal): Promise<AdminPanelStatusResponse> {
  return getJson<AdminPanelStatusResponse>(`${ADMIN}panel-status`, { signal });
}

export async function getFeatures(signal?: AbortSignal): Promise<FeaturesResponse> {
  return getJson<FeaturesResponse>(`${BOT}/config/features`, { signal }, false);
}

export function getPublicLinksFromFeatures(features: FeaturesResponse | null): PublicLinks {
  const links = features?.public_links ?? {};
  return {
    ...links,
    telegram_bot_username:
      process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || links.telegram_bot_username || "",
    telegram_channel_username:
      process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_USERNAME || links.telegram_channel_username || "",
    telegram_chat_url: links.telegram_chat_url || process.env.NEXT_PUBLIC_TELEGRAM_CHAT || "",
  };
}

export async function getTariffs(signal?: AbortSignal): Promise<TariffsResponse> {
  return getJson<TariffsResponse>(`${BOT}/tariffs`, { signal }, false);
}

export async function getLocations(signal?: AbortSignal): Promise<Location[]> {
  const response = await getJson<{ locations: Location[] }>(`${BOT}/locations`, { signal }, false);
  return response.locations ?? [];
}

export async function getCustomTariffParams(signal?: AbortSignal): Promise<CustomTariffParams> {
  return getJson<CustomTariffParams>(`${BOT}/tariffs/custom/params`, { signal }, false);
}

export async function generateCustomTariff(
  params: {
    traffic_gb: number;
    ip_limit: number;
    duration_days: number;
    servers: string[];
  },
  signal?: AbortSignal,
): Promise<CustomTariffResponse> {
  return sendJson<CustomTariffResponse>(
    `${BOT}/tariffs/custom/generate`,
    params,
    { signal },
    false,
  );
}

export async function getSubscriptionLink(signal?: AbortSignal): Promise<SubscriptionlinkResponse> {
  return getJson<SubscriptionlinkResponse>(`${BOT}/subscription/link`, { signal });
}

export async function trialSubscription(signal?: AbortSignal): Promise<TrialSubscriptionResponse> {
  return sendJson<TrialSubscriptionResponse>(`${BOT}/subscription/trial`, {}, { signal });
}

export async function createCheckout(
  data: CheckoutRequest,
  signal?: AbortSignal,
): Promise<CheckoutResponse> {
  return sendJson<CheckoutResponse>(`${BOT}/payments/create-checkout`, data, { signal });
}

export async function getPaymentStatus(
  paymentId: string,
  signal?: AbortSignal,
): Promise<PaymentStatusResponse> {
  return getJson<PaymentStatusResponse>(`${BOT}/payments/${encodeURIComponent(paymentId)}/status`, {
    signal,
  });
}

export async function getPlategaCheckoutSession(token: string): Promise<PlategaSessionInfo> {
  return getJson<PlategaSessionInfo>(
    `${BOT}/payments/platega/session/${encodeURIComponent(token)}`,
    {},
    false,
  );
}

export async function getLavaCheckoutSession(token: string): Promise<LavaSessionInfo> {
  return getJson<LavaSessionInfo>(
    `${BOT}/payments/lava/session/${encodeURIComponent(token)}`,
    {},
    false,
  );
}

export async function collectLavaFingerprint(
  data: LavaFingerprintCollectRequest,
): Promise<LavaFingerprintCollectResponse> {
  return sendJson<LavaFingerprintCollectResponse>(
    `${BOT}/payments/lava/fingerprint`,
    data,
    {},
    false,
  );
}

export async function submitLavaCheckout(req: LavaSubmitRequest): Promise<LavaSubmitResponse> {
  return sendJson<LavaSubmitResponse>(`${BOT}/payments/lava/checkout`, req, {}, false);
}

export async function getUsers(
  page: number,
  limit: number,
  search: string,
  coOwner = false,
): Promise<UserListResponse> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set("search", search);
  if (coOwner) params.set("co_owner", "1");
  return getJson<UserListResponse>(`${ADMIN}users?${params.toString()}`);
}

export async function getReferralStats(signal?: AbortSignal): Promise<ReferralStatsResponse> {
  return getJson<ReferralStatsResponse>(`${BOT}/referrals/stats`, { signal });
}

export async function getPartnerPublicInfo(
  signal?: AbortSignal,
): Promise<PartnerPublicInfoResponse> {
  return getJson<PartnerPublicInfoResponse>(`${BOT}/partner/public-info`, { signal });
}

export async function getPartnerProfile(signal?: AbortSignal): Promise<PartnerProfileResponse> {
  return getJson<PartnerProfileResponse>(`${BOT}/partner/profile`, { signal });
}

export async function getPartnerStats(signal?: AbortSignal): Promise<PartnerStatsResponse> {
  return getJson<PartnerStatsResponse>(`${BOT}/partner/stats`, { signal });
}

export async function partnerApply(data: {
  followers: number;
  social_links: string;
  nickname: string;
  period_months: number;
  bonus_type: string;
  bonus_value: number;
}): Promise<MessageResponse> {
  return sendJson<MessageResponse>(`${BOT}/partner/apply`, data);
}

export async function partnerRenew(data: { months: number }): Promise<MessageResponse> {
  return sendJson<MessageResponse>(`${BOT}/partner/renew`, data);
}

export async function partnerWithdraw(data: {
  amount: number;
  fio: string;
  phone: string;
  bank: string;
}): Promise<MessageResponse> {
  return sendJson<MessageResponse>(`${BOT}/partner/withdraw`, data);
}

export async function getCoOwnerProfile(signal?: AbortSignal): Promise<CoOwnerProfileResponse> {
  return getJson<CoOwnerProfileResponse>(`${BOT}/co-owners/profile`, { signal });
}

export async function getCoOwnerUsers(
  search?: string,
  signal?: AbortSignal,
): Promise<CoOwnerUsersResponse> {
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  return getJson<CoOwnerUsersResponse>(`${BOT}/co-owners/users${query}`, { signal });
}

export async function getCoOwnerStats(signal?: AbortSignal): Promise<CoOwnerStatsResponse> {
  return getJson<CoOwnerStatsResponse>(`${BOT}/co-owners/stats`, { signal });
}

export async function getPartnerPaymentCards(signal?: AbortSignal): Promise<PaymentCardsResponse> {
  return getJson<PaymentCardsResponse>(`${BOT}/partner/payments`, { signal });
}

export async function getCoOwnerPaymentCards(signal?: AbortSignal): Promise<PaymentCardsResponse> {
  return getJson<PaymentCardsResponse>(`${BOT}/co-owners/payments`, { signal });
}

export async function getAdminPaymentCards(signal?: AbortSignal): Promise<PaymentCardsResponse> {
  return getJson<PaymentCardsResponse>(`${ADMIN}payments`, { signal });
}

export async function rotateCoOwnerLink(): Promise<CoOwnerLinkResponse> {
  return sendJson<CoOwnerLinkResponse>(`${BOT}/co-owners/link/rotate`, {});
}

export async function importCoOwnerCsv(
  filename: string,
  contentBase64: string,
): Promise<CsvImportResponse> {
  return sendJson<CsvImportResponse>(`${BOT}/co-owners/csv/import`, {
    filename,
    content_base64: contentBase64,
  });
}
