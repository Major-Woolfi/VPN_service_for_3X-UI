export type CheckoutMethod = "platega_sbp" | "p2p" | "yoomoney" | "lava";

export interface UserSubscription {
  status: "active" | "expired" | "none" | "no_user" | "no_subscription";
  plan_id?: string;
  plan_text?: string;
  traffic_gb?: number;
  extra_sub_gb?: number;
  ip_limit?: number;
  vpn_url?: string;
  plan_servers?: string[];
  used_gb?: number;
  max_expiry?: number;
  expiry_sub_datatime?: string;
}

export interface ExtraSubscription {
  sub_id?: string;
  url?: string;
  json_url?: string;
  expiry?: string;
  used_gb?: number;
  traffic_gb?: number;
}

export interface SanitizedUser {
  user_id: number;
  telegram_id: number;
  web_id?: number | null;
  login?: string | null;
  username?: string | null;
  language?: string;
  token?: string;
  trust_score?: number;
  discount_percent?: number;
  subscription?: UserSubscription | null;
  has_subscription: boolean;
  referral?: {
    ref_code?: string;
    ref_link?: string;
    referrals_count?: number;
    referrals_paid?: number;
  };
  partner?: Record<string, unknown>;
  partner_ref_link?: string;
  is_partner?: boolean;
  is_admin: boolean;
  is_coowner?: boolean;
  is_mate?: boolean;
  coowner_code?: string;
  mate_balance?: number;
  mate_commission_total?: number;
  mate_status?: string;
  mate_followers?: number;
  mate_avg_reach?: number;
  mate_period_months?: number;
  mate_ref_link_code?: string;
  mate_subscription_id?: string;
  mate_expiry?: string;
  admin_subscription?: ExtraSubscription | null;
  partner_subscription?: ExtraSubscription | null;
  pending_partner_application?: boolean;
  has_pending_payment?: boolean;
  trial_used?: boolean;
  join_date?: string;
  web_auth_method?: string | null;
  has_password?: boolean;
  banned?: boolean;
  ban_reason?: string;
}

export interface SubscriptionStatus {
  id: string;
  plan_id: string;
  name: string;
  is_active: boolean;
  status: "active" | "expired" | "none";
  last_updated_at: string | null;
  expires_at: number | null;
  left_days: number;
  hours: number;
  minutes: number;
  seconds: number;
  total_seconds: number;
  traffic_limit_gb: number;
  traffic_used_gb: number;
  traffic_remaining_gb: number;
  ip_limit: number;
  ip_used: number;
  link: string;
  json_link?: string;
  web_login?: string;
  site_url?: string;
}

export interface AuthUser {
  id: number;
  web_login: string;
  telegram_id: number | null;
  telegram_linked: boolean;
  language: string;
  ref_code: string;
  trust_score: number;
  has_subscription: boolean;
  is_partner: boolean;
  is_coowner?: boolean;
  partner_is_active: boolean;
  partner_has_telegram_link?: boolean;
  partner_can_manage_channels: boolean;
  partner_channel_bonus_percent?: number;
  partner_code?: string | null;
  discount_percent: number;
  partner_application_status?:
    "not_submitted" | "pending" | "approved" | "rejected" | "revoked" | "none";
  partner_application_submitted_at?: string | null;
  partner_application_reviewed_at?: string | null;
  partner_application_rejection_reason?: string | null;
  can_submit_partner_application?: boolean;
  show_partner_offer?: boolean;
  partner_notice?: string | null;
}

export interface PartnerPublicInfo {
  partner_code: string;
  public_name: string;
  telegram: string;
  site: string;
}

export interface LoginResponse {
  user_id: number;
  web_id?: number | null;
  token?: string;
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: AuthUser;
  subscription?: SubscriptionStatus | null;
}

export interface RegisterRequest {
  web_login: string;
  password: string;
  ref_code?: string;
}

export interface RegisterResponse {
  user_id: number;
  web_id?: number | null;
  token?: string;
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: AuthUser;
}

export interface ChangePasswordRequest {
  old_password: string;
  new_password: string;
}

export interface SubscriptionResponse {
  subscription: SubscriptionStatus | null;
}

export interface CheckoutRequest {
  plan_id: string;
  method?: CheckoutMethod;
  email?: string;
  custom_plan?: {
    name?: string;
    price_rub?: number;
    traffic_gb: number;
    ip_limit: number;
    duration_days: number;
    servers?: string[];
  };
}

export interface CheckoutResponse {
  checkout_url?: string;
  payment_id: string;
  payment_method?: CheckoutMethod;
  session_token?: string;
  amount_rub: number;
  original_amount_rub: number;
  discount_percent: number;
  payment_details?: string | null;
  payment_url?: string;
  qr_data_url?: string;
  provider_transaction_id?: string;
  provider_status?: string;
  expires_at?: string | null;
  code?: string;
  params?: Record<string, string | number>;
}

export interface SubscriptionPurchaseResponse {
  message?: string;
  code?: string;
  params?: Record<string, string | number>;
  plan_id: string;
  plan_name?: string;
  ip_limit?: number;
  traffic_gb?: number;
  duration_days?: number;
  sub_url?: string;
  url?: string;
  vpn_url?: string;
  json_sub_url?: string;
  json_url?: string;
  web_login?: string;
  expires_at?: string;
}

export interface TrialSubscriptionResponse extends SubscriptionPurchaseResponse {
  trial?: boolean;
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
  telegram_chat_url?: string;
  telegram_bot_username?: string;
  telegram_channel_username?: string;
}

export interface FeaturesResponse {
  payment_methods: CheckoutMethod[];
  panel_types: { main: boolean; json: boolean };
  features: ConfigFeatures;
  public_links: PublicLinks;
}

export interface ConfigFeatures {
  partner: boolean;
  partner_new_auto_mode: boolean;
  custom_tariff: boolean;
  telegram_login: boolean;
  main_panel: boolean;
  json_panel: boolean;
  tariff_mode: "old" | "new";
  card_payment: boolean;
  yoomoney_payment: boolean;
  platega_sbp_payment: boolean;
  lava_payment: boolean;
  trust_score: boolean;
}

export interface Tariff {
  id: string;
  name: string;
  price_rub: number;
  traffic_gb: number;
  ip_limit: number;
  duration_days: number;
  locations: string[];
  is_trial?: boolean;
  active?: boolean;
  servers?: string[];
  description?: string;
}

export interface Location {
  code: string;
  label: string;
  emoji?: string;
  name?: string;
  flag?: string;
  price_per_day_rub?: number;
}

export interface CustomTariffParams {
  min_gb: number;
  max_gb: number;
  min_days: number;
  max_days: number;
  min_ip: number;
  max_ip: number;
  base_price: number;
  gb_coef: number;
  ip_day_coef: number;
  locations: Location[];
}

export interface TariffsResponse {
  tariffs: Tariff[];
  tariff_mode?: "old" | "new";
  load_error?: boolean;
}

export interface MessageResponse {
  message: string;
  [key: string]: unknown;
}

export interface AdminUser {
  user_id: number;
  telegram_id: number;
  username: string;
  join_date: string;
  plan_text: string;
  subscription_id: string;
  vpn_url: string;
  expiry_sub_datatime: string;
  ref_by: number;
  co_owner_ref_by: number;
  is_coowner: number;
  has_subscription: number;
  is_mate: number;
  language: string;
  trust_score: number;
  abuse_status: string | null;
  daily_traffic_usage?: unknown;
}

export interface UserListResponse {
  users: AdminUser[];
  total: number;
  page?: number;
  limit?: number;
  co_owners?: AdminUser[];
}

export interface CustomTariffResponse {
  price_rub: number;
  total_price: number;
  traffic_gb: number;
  ip_limit: number;
  duration_days: number;
  servers: string[];
  name: string;
}

export interface StatsOverviewResponse {
  total_users: number;
  active_subscriptions: number;
  subscriptions?: number;
  as_of?: string;
}

export interface StatsResponse {
  users: number;
  active_subscriptions: number;
  subscriptions: number;
  banned_users?: number;
  as_of: string;
}

export interface AdminPanelStatusResponse {
  status: string;
  version?: string;
  panel: {
    panel_version: string;
    xray_version: string;
    url?: string;
  };
  server_status: Record<string, unknown>;
  nodes: Record<string, unknown>[];
}

export interface HealthResponse {
  status: string;
  version?: string;
  uptime_sec?: number;
}

export interface AdminHealthResponse {
  status: string;
  users: {
    total: number;
    banned: number;
    active_subscriptions: number;
    partners: number;
  };
  payments: {
    pending: number;
    processing: number;
    total_stored: number;
  };
  partner_operations: {
    pending: number;
  };
  tech_work_mode?: boolean;
}

export interface TelegramLoginStartResponse {
  url: string;
  login_url?: string;
  state: string;
  expires_in?: number;
}

export interface TelegramLoginStatusResponse {
  status: "pending" | "completed" | "expired" | "not_found" | "linked" | "timeout";
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: AuthUser;
  subscription?: SubscriptionStatus | null;
}

export interface TelegramLinkStartResponse {
  url: string;
  link_url?: string;
  state: string;
  expires_in?: number;
}

export interface TelegramLinkStatusResponse {
  status: "pending" | "linked" | "expired" | "not_found" | "completed" | "timeout";
  telegram_id?: number;
}

export interface CheckoutSessionInfo {
  token: string;
  plan_name: string;
  amount_rub: number;
  original_amount_rub?: number;
  discount_percent?: number;
  status: string;
  expires_at: string | null;
  payment_id: string | null;
  payment_url?: string | null;
  qr_data_url?: string | null;
  provider_status?: string | null;
  payment_status?: string | null;
  server_time?: string | null;
}

export type LavaSessionInfo = CheckoutSessionInfo;

export type PlategaSessionInfo = CheckoutSessionInfo;

export interface LavaFingerprintCollectRequest {
  token: string;
  fingerprint: Record<string, unknown>;
}

export interface LavaFingerprintCollectResponse {
  visitor_id: string;
}

export interface LavaSubmitRequest {
  token: string;
  email: string;
  visitor_id: string;
}

export interface LavaSubmitResponse {
  payment_id: string;
  status: string;
  payment_method: "lava";
  payment_url: string;
  qr_data_url: string;
  provider_status: string;
  expires_at: string | null;
}

export interface PaymentStatusResponse {
  payment_id: string;
  status: string;
  payment_method: CheckoutMethod;
  payment_details?: unknown;
  provider_status?: string;
  paid_at?: string | null;
  qr_data_url?: string;
  payment_url?: string;
  expires_at?: string | null;
  amount?: number;
  plan_name?: string;
  provider_transaction_id?: string;
  created_at?: string | null;
  return_url?: string;
  failure_reason?: string;
}

export interface SubscriptionlinkResponse {
  subscription_id: string;
  vpn_url: string;
  json_vpn_url: string;
  plan_text: string;
  traffic_gb: number;
  ip_limit: number;
  plan_servers: string[];
}

export interface PartnerPublicInfoResponse {
  commission_percent: number;
  min_followers: number;
  min_avg_reach: number;
  required_socials: string;
  terms_url: string;
  min_period_months: number;
  max_period_months: number;
  bonus_days_min: number;
  bonus_days_max: number;
  trust_points_min: number;
  trust_points_max: number;
}

export interface PartnerProfileResponse {
  status?: string;
  balance: number;
  commission_total: number;
  referrals_count: number;
  referrals_paid: number;
  conversion_rate: number;
  avg_commission_per_paid: number;
  period_months: number;
  subscription_id: string;
  expiry: string;
  ref_link_code: string;
  ref_link: string;
}

export interface PartnerStatsResponse {
  total_refs: number;
  paid_refs: number;
  unpaid_refs: number;
  balance: number;
  commission_total: number;
  conversion_rate: number;
  avg_commission_per_paid: number;
}

export interface ReferralStatsResponse {
  ref_code: string;
  ref_link: string;
  total_refs: number;
  paid_refs: number;
  unpaid_refs: number;
  conversion_rate: number;
  bonus_days_per_paid: number;
}

export interface CoOwnerProfileResponse {
  uid: number;
  nickname: string;
  telegram_id: number;
  ref_code: string;
  telegram_link: string;
  web_link: string;
  subscription_id: string;
  vpn_url: string;
  expiry: string;
  commission_percent: number;
}

export interface CoOwnerUserListItem {
  user_id: number;
  telegram_id: number;
  join_date: string;
  username: string;
  has_subscription: boolean;
  subscription_id: string;
  vpn_url: string;
  expiry_sub_datatime: string;
  ref_by: number;
}

export type PaymentUiStatus = "pending" | "rejected" | "accepted";

export interface PaymentCardItem {
  payment_id: string;
  uid: number;
  amount: number;
  timestamp: string;
  plan_name: string;
  status: string;
  ui_status: PaymentUiStatus;
}

export interface PaymentCardsResponse {
  payments: PaymentCardItem[];
  total: number;
}

export interface CoOwnerStatsResponse {
  total_invited: number;
  active_subscriptions: number;
  paid_users: number;
  revenue: number;
  commission: number;
  commission_percent: number;
  max_depth: number;
  traffic_gb: number;
  newest_join_date: string;
}

export interface CoOwnerUsersResponse {
  users: CoOwnerUserListItem[];
  total: number;
}

export interface CoOwnerLinkResponse {
  ref_code: string;
  telegram_link: string;
  web_link: string;
}

export interface CsvImportItem {
  uid?: number;
  row?: number;
  code?: string;
  params?: Record<string, string | number>;
}

export interface CsvImportResponse {
  code?: string;
  uid?: number;
  telegram_link?: string;
  web_link?: string;
  updated: number;
  created: number;
  items: CsvImportItem[];
  errors: CsvImportItem[];
  error_count: number;
}
