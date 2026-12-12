"use client";

export const dynamic = "force-dynamic";

import Header from "@/components/Header";
import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeHref, safePaymentUrl } from "@/lib/safe-next";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useTariffs } from "@/contexts/TariffsContext";
import { formatTariffDuration, formatTariffTraffic } from "@/lib/i18n";
import {
  ApiError,
  createCheckout,
  createTestSubscription,
  generateCustomTariff,
  getLocations,
  trialSubscription,
  getCustomTariffParams,
  getPaymentStatus,
} from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { MAX_PAYMENT_AMOUNT_RUB } from "@/lib/constants";
import type {
  Tariff,
  Location,
  CustomTariffParams,
  CheckoutResponse,
  TestSubscriptionResponse,
  TrialSubscriptionResponse,
  CheckoutMethod,
} from "@/lib/types";
import TariffGrid from "@/components/TariffGrid";
import { SafeHTML } from "@/components/SafeHTML";
import { CopyableUrl } from "@/components/CopyableUrl";
import { useCopyToClipboard } from "@/app/hooks/useCopyToClipboard";

type Step = "select" | "offer" | "method" | "payment" | "custom" | "success";

const PLATEGA_FINAL_STATUSES = new Set([
  "provider_canceled",
  "disputed",
  "partially_refunded",
  "chargebacked",
]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

function roundHalfToEven(value: number): number {
  const rounded = Math.round(value);
  const fraction = value - Math.floor(value);
  return fraction === 0.5 && rounded % 2 !== 0 ? rounded - 1 : rounded;
}

function clampToRange(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getFinalPaymentAmount(priceRub: number, discountPercent: number): number {
  return discountPercent ? roundHalfToEven(priceRub * (1 - discountPercent / 100)) : priceRub;
}

function isPaymentAmountOverLimit(priceRub: number, discountPercent: number): boolean {
  return getFinalPaymentAmount(priceRub, discountPercent) > MAX_PAYMENT_AMOUNT_RUB;
}

export default function SubscribePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { t, lang } = useLanguage();
  const { features, loading: featuresLoading } = useFeatures();
  const { tariffs, tariffMode, error: tariffsError, reload: reloadTariffs } = useTariffs();
  const [step, setStep] = useState<Step>("select");
  const [selectedTariff, setSelectedTariff] = useState<Tariff | null>(null);
  const [urlSelectionDismissed, setUrlSelectionDismissed] = useState(false);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResponse | null>(null);
  const [plategaEmail, setPlategaEmail] = useState("");
  const [plategaStatus, setPlategaStatus] = useState("");
  const [pollingPaymentId, setPollingPaymentId] = useState("");
  const [testResult, setTestResult] = useState<TestSubscriptionResponse | null>(null);
  const { copy, copied } = useCopyToClipboard();
  const [trialDone, setTrialDone] = useState(false);
  const [trialResult, setTrialResult] = useState<TrialSubscriptionResponse | null>(null);
  const [customTraffic, setCustomTraffic] = useState(10);
  const [customIp, setCustomIp] = useState(1);
  const [customDays, setCustomDays] = useState(30);
  const [customPriceState, setCustomPriceState] = useState<{
    key: string;
    value: number | null;
    loading: boolean;
  }>({ key: "", value: null, loading: false });
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [customTariffParams, setCustomTariffParams] = useState<CustomTariffParams | null>(null);
  const customRequestRef = useRef(0);
  const trialRequestRef = useRef(false);
  const trialAbortRef = useRef<AbortController | null>(null);
  const plategaPollInFlightRef = useRef(false);
  const checkoutRequestRef = useRef(false);
  const checkoutAbortRef = useRef<AbortController | null>(null);
  const adminTestRequestRef = useRef(false);
  const adminTestAbortRef = useRef<AbortController | null>(null);

  const customParamsKey = [customTraffic, customIp, customDays, selectedLocations].join("|");
  const customPriceMatches = customPriceState.key === customParamsKey;
  const customPrice = customPriceMatches ? customPriceState.value : null;
  const customPriceLoading = customPriceMatches && customPriceState.loading;
  const clearCustomPrice = () => {
    setCustomPriceState({ key: customParamsKey, value: null, loading: false });
    setError("");
  };

  const requestedTariffId = searchParams.get("tariff");
  const availableMethods = features?.payment_methods || [];
  const hasUser = Boolean(user);
  const customTariffEnabled = Boolean(features?.features?.custom_tariff);
  const isPartner = Boolean(user?.is_partner);
  const hasPendingPartnerApplication = Boolean(user?.pending_partner_application);
  const hasPendingPayment = Boolean(user?.has_pending_payment);
  const isAdmin = Boolean(user?.is_admin);
  const telegramLinked = Boolean(user?.telegram_id && user.telegram_id > 0);

  // Тарифы приходят с сервера через TariffsProvider; запрашиваем только локации.
  useEffect(() => {
    let cancelled = false;

    getLocations()
      .then((locationData) => {
        if (!cancelled) setLocations(locationData);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!customTariffEnabled || !hasUser) return;
    let cancelled = false;

    getCustomTariffParams()
      .then((params) => {
        if (!cancelled) {
          setCustomTariffParams(params);
          setCustomTraffic((value) =>
            clampToRange(value, params.min_gb || 1, params.max_gb || 1000),
          );
          setCustomIp((value) => clampToRange(value, params.min_ip || 1, params.max_ip || 15));
          setCustomDays((value) =>
            clampToRange(value, params.min_days || 1, params.max_days || 365),
          );
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, [customTariffEnabled, hasUser]);

  // Любое изменение параметров делает предыдущий расчёт неактуальным.
  useEffect(() => {
    customRequestRef.current += 1;
  }, [customTraffic, customIp, customDays, selectedLocations]);

  useEffect(
    () => () => {
      trialAbortRef.current?.abort();
      checkoutAbortRef.current?.abort();
      adminTestAbortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!pollingPaymentId) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      if (plategaPollInFlightRef.current) return;
      plategaPollInFlightRef.current = true;
      void (async () => {
        try {
          const status = await getPaymentStatus(pollingPaymentId);
          if (cancelled) return;
          setPlategaStatus(status.status || "awaiting_provider");
          if (status.status === "accepted") {
            await refreshUser().catch(() => null);
            if (cancelled) return;
            setStep("success");
            setPollingPaymentId("");
          } else if (PLATEGA_FINAL_STATUSES.has(status.status)) {
            setPollingPaymentId("");
          }
        } catch {
          // Ошибка опроса не меняет экран: следующий тик повторит запрос.
        } finally {
          if (!cancelled) plategaPollInFlightRef.current = false;
        }
      })();
    }, 3000);

    return () => {
      cancelled = true;
      plategaPollInFlightRef.current = false;
      window.clearInterval(timer);
    };
  }, [pollingPaymentId, refreshUser]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      const next = requestedTariffId
        ? `/subscribe?tariff=${encodeURIComponent(requestedTariffId)}`
        : "/subscribe";
      router.replace(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
  }, [authLoading, user, router, requestedTariffId]);

  const userSubscriptionStatus = useMemo(() => user?.subscription?.status ?? "", [user]);
  const trialUsed = useMemo(() => Boolean(user?.trial_used), [user]);
  const hasSubscription = useMemo(() => Boolean(user?.has_subscription), [user]);
  const userDiscountPercent = useMemo(() => user?.discount_percent || 0, [user]);
  const userTrustScore = useMemo(() => user?.trust_score || 0, [user]);
  const paymentLimitMessage = t("texts.api_payment_amount_exceeds_limit", {
    max_amount: MAX_PAYMENT_AMOUNT_RUB,
  });

  const isSubscribed = userSubscriptionStatus === "active";
  const eligibleForTrial =
    !trialUsed &&
    !isSubscribed &&
    !hasSubscription &&
    !hasPendingPayment &&
    !isAdmin &&
    telegramLinked;
  const canBuy = !isSubscribed && !hasSubscription && !hasPendingPayment;

  const canSelect = isAdmin || canBuy;
  const visibleTariffs = useMemo(
    () => tariffs.filter((t) => t.active && (!t.is_trial || eligibleForTrial)),
    [tariffs, eligibleForTrial],
  );

  const preselectedTariff = useMemo(
    () =>
      requestedTariffId ? (visibleTariffs.find((t) => t.id === requestedTariffId) ?? null) : null,
    [requestedTariffId, visibleTariffs],
  );
  const activeTariff: Tariff | null = selectedTariff ?? preselectedTariff;
  const activeAmountOverLimit = Boolean(
    !isAdmin &&
    activeTariff &&
    !activeTariff.is_trial &&
    !checkoutResult &&
    isPaymentAmountOverLimit(activeTariff.price_rub, userDiscountPercent),
  );
  const customAmountOverLimit =
    !isAdmin && customPrice !== null && isPaymentAmountOverLimit(customPrice, userDiscountPercent);
  const trialNeedsTelegram = Boolean(activeTariff?.is_trial) && !telegramLinked;
  const blockedKey = hasPendingPartnerApplication
    ? "texts.partner_application_pending_block"
    : !canSelect
      ? "texts.purchase_blocked_wait_admin"
      : trialNeedsTelegram
        ? "texts.trial_requires_telegram"
        : "";
  const urlPreselectActive =
    preselectedTariff !== null && !urlSelectionDismissed && !blockedKey && !isAdmin;

  const activeStep: Step = step !== "select" ? step : urlPreselectActive ? "offer" : "select";
  const limitError =
    activeStep === "select" && customAmountOverLimit
      ? paymentLimitMessage
      : activeAmountOverLimit
        ? paymentLimitMessage
        : "";
  const activeError = limitError || error || (step === "select" && blockedKey ? t(blockedKey) : "");
  const trialHref = safeHref(trialResult?.vpn_url ?? "", "");
  const paymentMethodLabel = (method: CheckoutMethod | string | undefined): string => {
    if (method === "p2p") return t("texts.p2p");
    if (method === "yoomoney") return t("texts.yoomoney");
    return t("buttons.platega_sbp");
  };
  const isPlategaCheckout = checkoutResult?.payment_method === "platega_sbp";
  const plategaPaymentHref = isPlategaCheckout
    ? safePaymentUrl(checkoutResult?.payment_url ?? "")
    : "#";
  const manualPaymentHref = !isPlategaCheckout
    ? safeHref(checkoutResult?.checkout_url ?? "", "")
    : "";
  const paymentStatusText =
    plategaStatus === "accepted"
      ? t("texts.platega_payment_confirmed")
      : PLATEGA_FINAL_STATUSES.has(plategaStatus)
        ? t("texts.platega_payment_canceled")
        : isPlategaCheckout
          ? t("texts.platega_waiting_provider")
          : t("texts.payment_request_received");

  const renderTariffsError = () =>
    tariffsError ? (
      <div className="card error-message" role="alert">
        <span>{tariffsError}</span>
        <button type="button" className="link-button" onClick={() => void reloadTariffs()}>
          {t("buttons.retry")}
        </button>
      </div>
    ) : null;

  const handleSelectTariff = (tariff: Tariff) => {
    if (processing) return;
    if (hasPendingPartnerApplication) {
      setError(t("texts.partner_application_pending_block"));
      return;
    }
    if (tariff.is_trial && !isAdmin && !eligibleForTrial) {
      setError(
        t(
          !telegramLinked
            ? "texts.trial_requires_telegram"
            : "texts.api_trial_already_used_or_has_subscription",
        ),
      );
      return;
    }
    if (!canSelect) {
      setError(t("texts.purchase_blocked_wait_admin"));
      return;
    }
    if (
      !isAdmin &&
      !tariff.is_trial &&
      isPaymentAmountOverLimit(tariff.price_rub, userDiscountPercent)
    ) {
      setError(paymentLimitMessage);
      return;
    }
    if (!isAdmin && !tariff.is_trial && availableMethods.length === 0) {
      setError(t("texts.no_payment_methods"));
      return;
    }
    if (isAdmin) {
      void handleAdminTestPlan(tariff);
      return;
    }
    setUrlSelectionDismissed(true);
    setSelectedTariff(tariff);
    setStep("offer");
    setError("");
  };

  const handleBackToSelect = () => {
    setSelectedTariff(null);
    setUrlSelectionDismissed(true);
    setStep("select");
    setError("");
  };

  const handleAcceptOffer = async () => {
    if (processing || !activeTariff) return;
    if (isAdmin) {
      await handleAdminTestPlan(activeTariff);
      return;
    }
    if (
      !activeTariff.is_trial &&
      isPaymentAmountOverLimit(activeTariff.price_rub, userDiscountPercent)
    ) {
      setError(paymentLimitMessage);
      return;
    }
    if (activeTariff.is_trial) {
      if (!eligibleForTrial) {
        setError(
          t(
            !telegramLinked
              ? "texts.trial_requires_telegram"
              : "texts.api_trial_already_used_or_has_subscription",
          ),
        );
        return;
      }
      await handleTrial();
      return;
    }
    setSelectedTariff(activeTariff);
    setUrlSelectionDismissed(true);
    setStep("method");
    setError("");
  };

  const handleAdminTestPlan = async (tariff: Tariff) => {
    if (adminTestRequestRef.current) return;
    const controller = new AbortController();
    adminTestAbortRef.current = controller;
    adminTestRequestRef.current = true;
    setProcessing(true);
    setError("");
    setUrlSelectionDismissed(true);
    try {
      const result = await createTestSubscription(
        {
          plan_id: tariff.id,
          ...(tariff.id === "custom"
            ? {
                custom_plan: {
                  name: tariff.name,
                  price_rub: tariff.price_rub,
                  traffic_gb: tariff.traffic_gb,
                  ip_limit: tariff.ip_limit,
                  duration_days: tariff.duration_days,
                  servers: tariff.servers,
                },
              }
            : {}),
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setTestResult(result);
    } catch (err) {
      if (!controller.signal.aborted) setError(getErrorMessage(err));
    } finally {
      adminTestAbortRef.current = null;
      adminTestRequestRef.current = false;
      if (!controller.signal.aborted) setProcessing(false);
    }
  };

  const handleTrial = async () => {
    if (trialRequestRef.current) return;
    const controller = new AbortController();
    trialAbortRef.current = controller;
    trialRequestRef.current = true;
    setProcessing(true);
    setError("");
    try {
      const fresh = await refreshUser(controller.signal);
      if (controller.signal.aborted) return;
      if (
        !fresh ||
        fresh.trial_used ||
        fresh.has_subscription ||
        fresh.has_pending_payment ||
        fresh.subscription?.status === "active" ||
        fresh.telegram_id <= 0 ||
        fresh.is_admin
      ) {
        setError(t("texts.api_trial_already_used_or_has_subscription"));
        return;
      }
      const result = await trialSubscription(controller.signal);
      if (controller.signal.aborted) return;
      if (!result.vpn_url) {
        setError(t("texts.api_failed_to_create_trial_subscription"));
        return;
      }
      await refreshUser(controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      setTrialResult(result);
      setTrialDone(true);
      setStep("success");
    } catch (err) {
      if (!controller.signal.aborted) setError(getErrorMessage(err));
    } finally {
      trialAbortRef.current = null;
      trialRequestRef.current = false;
      if (!controller.signal.aborted) setProcessing(false);
    }
  };

  const createPaymentFor = async (method: CheckoutMethod) => {
    if (checkoutRequestRef.current || !user || !activeTariff) return;
    if (
      !activeTariff.is_trial &&
      isPaymentAmountOverLimit(activeTariff.price_rub, userDiscountPercent)
    ) {
      setError(paymentLimitMessage);
      return;
    }
    if (!availableMethods.includes(method)) {
      setError(t("texts.no_payment_methods"));
      return;
    }
    const email = method === "platega_sbp" ? plategaEmail.trim() : "";
    if (method === "platega_sbp") {
      if (!email) {
        setError(t("texts.platega_email_required"));
        return;
      }
      if (!isValidEmail(email)) {
        setError(t("texts.platega_email_invalid"));
        return;
      }
    }
    if (isPartner && userSubscriptionStatus === "active") {
      setError(t("texts.active_partner_subscription_guard"));
      return;
    }

    const controller = new AbortController();
    checkoutAbortRef.current = controller;
    checkoutRequestRef.current = true;
    setPollingPaymentId("");
    setPlategaStatus("");
    setProcessing(true);
    setError("");

    try {
      const result = await createCheckout(
        {
          plan_id: activeTariff.id,
          method,
          ...(method === "platega_sbp" ? { email } : {}),
          ...(activeTariff.id === "custom"
            ? {
                custom_plan: {
                  name: activeTariff.name,
                  price_rub: activeTariff.price_rub,
                  traffic_gb: activeTariff.traffic_gb,
                  ip_limit: activeTariff.ip_limit,
                  duration_days: activeTariff.duration_days,
                  servers: activeTariff.servers,
                },
              }
            : {}),
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setCheckoutResult(result);
      if (method === "platega_sbp") {
        if (result.payment_id) setPollingPaymentId(result.payment_id);
        setPlategaStatus("awaiting_provider");
        setPlategaEmail("");
      }
      setStep("payment");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        err.code === "payment_pending_block" &&
        typeof err.payload.payment_id === "string" &&
        err.payload.payment_id
      ) {
        const existingId = err.payload.payment_id;
        const existingMethod: CheckoutMethod =
          (err.payload.payment_method as CheckoutMethod | undefined) ?? method;
        setCheckoutResult({
          checkout_url:
            typeof err.payload.checkout_url === "string" ? err.payload.checkout_url : "",
          payment_id: existingId,
          payment_method: existingMethod,
          amount_rub:
            typeof err.payload.amount_rub === "number"
              ? err.payload.amount_rub
              : activeTariff.price_rub,
          original_amount_rub:
            typeof err.payload.original_amount_rub === "number"
              ? err.payload.original_amount_rub
              : activeTariff.price_rub,
          discount_percent:
            typeof err.payload.discount_percent === "number" ? err.payload.discount_percent : 0,
          payment_details:
            typeof err.payload.payment_details === "string" ? err.payload.payment_details : null,
          payment_url:
            typeof err.payload.payment_url === "string" ? err.payload.payment_url : undefined,
          qr_data_url:
            typeof err.payload.qr_data_url === "string" ? err.payload.qr_data_url : undefined,
          provider_transaction_id:
            typeof err.payload.provider_transaction_id === "string"
              ? err.payload.provider_transaction_id
              : undefined,
          provider_status:
            typeof err.payload.provider_status === "string"
              ? err.payload.provider_status
              : undefined,
          expires_at: typeof err.payload.expires_at === "string" ? err.payload.expires_at : null,
        });
        if (existingMethod === "platega_sbp") {
          setPollingPaymentId(existingId);
          setPlategaStatus("awaiting_provider");
        } else {
          setPlategaStatus("pending");
        }
        setStep("payment");
        return;
      }
      setError(getErrorMessage(err));
    } finally {
      checkoutAbortRef.current = null;
      checkoutRequestRef.current = false;
      if (!controller.signal.aborted) setProcessing(false);
    }
  };

  const handleCustomTariffChange = async () => {
    if (!user || customPriceLoading) return;
    if (selectedLocations.length < 1) {
      setError(t("texts.custom_tariff_no_locations"));
      return;
    }
    setError("");
    const requestId = ++customRequestRef.current;
    const requestKey = customParamsKey;
    try {
      setCustomPriceState({ key: requestKey, value: null, loading: true });
      const result = await generateCustomTariff({
        traffic_gb: customTraffic,
        ip_limit: customIp,
        duration_days: customDays,
        servers: selectedLocations,
      });
      if (requestId === customRequestRef.current) {
        setCustomPriceState({ key: requestKey, value: result.total_price, loading: false });
        if (!isAdmin && isPaymentAmountOverLimit(result.total_price, userDiscountPercent)) {
          setError(paymentLimitMessage);
        }
      }
    } catch (err) {
      if (requestId === customRequestRef.current) {
        setCustomPriceState({ key: requestKey, value: null, loading: false });
        setError(getErrorMessage(err));
      }
    } finally {
      if (requestId === customRequestRef.current) {
        setCustomPriceState((prev) =>
          prev.key === requestKey ? { ...prev, loading: false } : prev,
        );
      }
    }
  };

  const handleSelectCustomTariff = () => {
    if (hasPendingPartnerApplication) {
      setError(t("texts.partner_application_pending_block"));
      return;
    }
    if (!canSelect) {
      setError(t("texts.purchase_blocked_wait_admin"));
      return;
    }
    if (selectedLocations.length < 1) {
      setError(t("texts.custom_tariff_no_locations"));
      return;
    }
    if (customPrice === null) {
      setError(t("texts.custom_tariff_error"));
      return;
    }
    if (!isAdmin && isPaymentAmountOverLimit(customPrice, userDiscountPercent)) {
      setError(paymentLimitMessage);
      return;
    }
    const customTariff: Tariff = {
      id: "custom",
      name: `${t("texts.custom_tariff")} ${formatTariffTraffic(customTraffic, false, lang)} / ${customIp} ${t("texts.ip_label", {}, lang)} / ${formatTariffDuration(customDays, lang)}`,
      price_rub: customPrice,
      traffic_gb: customTraffic,
      ip_limit: customIp,
      duration_days: customDays,
      servers: selectedLocations,
      active: true,
      locations: selectedLocations,
    };
    setUrlSelectionDismissed(true);
    if (isAdmin) {
      void handleAdminTestPlan(customTariff);
      return;
    }
    setSelectedTariff(customTariff);
    setStep("offer");
    setError("");
  };

  const amountInfo = useMemo(() => {
    if (!activeTariff) return null;
    if (checkoutResult) {
      return {
        original: checkoutResult.original_amount_rub,
        discounted: checkoutResult.amount_rub,
        percent: checkoutResult.discount_percent,
      };
    }
    const original = activeTariff.price_rub;
    const percent = userDiscountPercent || 0;
    const discounted = getFinalPaymentAmount(original, percent);
    return { original, discounted, percent };
  }, [checkoutResult, activeTariff, userDiscountPercent]);

  if (authLoading || featuresLoading || !user) {
    return (
      <>
        <Header currentPage="/subscribe" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.loading")}</h1>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (
    availableMethods.length === 0 &&
    !isAdmin &&
    !visibleTariffs.some((tariff) => tariff.is_trial)
  ) {
    return (
      <>
        <Header currentPage="/subscribe" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.buy_title")}</h1>
                <p className="profile-username">{t("texts.tariffs")}</p>
              </div>
            </div>
            {visibleTariffs.length > 0 ? (
              <div className="pinned-section fade-in">
                <h2>{t("texts.tariffs")}</h2>
                <div className="pinned-content">
                  {renderTariffsError()}
                  {!canSelect && (
                    <div
                      className="card"
                      style={{
                        marginBottom: "16px",
                        background: "var(--accent-glow)",
                        border: "1px solid var(--accent)",
                        color: "var(--text-primary)",
                        fontSize: "14px",
                        lineHeight: "1.5",
                      }}
                    >
                      {t("texts.purchase_blocked_wait_admin")}
                    </div>
                  )}
                  <TariffGrid tariffs={visibleTariffs} tariffMode={tariffMode} disabled />
                  <div
                    className="card"
                    style={{
                      marginTop: "16px",
                      background: "var(--accent-glow)",
                      border: "1px solid var(--accent)",
                      color: "var(--text-primary)",
                      fontSize: "14px",
                      lineHeight: "1.5",
                    }}
                  >
                    {t("texts.no_payment_methods")}
                  </div>
                </div>
              </div>
            ) : (
              <div className="pinned-section fade-in">
                <div className="pinned-content">
                  {renderTariffsError()}
                  <p
                    style={{
                      color: "var(--text-secondary)",
                      textAlign: "center",
                      marginTop: "16px",
                    }}
                  >
                    {t("texts.no_tariffs_available")}
                  </p>
                </div>
              </div>
            )}
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header currentPage="/subscribe" />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.buy_title")}</h1>
              <p className="profile-username">
                {activeStep === "select" && t("texts.tariffs")}
                {activeStep === "offer" && t("texts.offer_title")}
                {activeStep === "payment" && t("texts.payment_title")}
              </p>
            </div>
          </div>

          {activeError && (
            <div className="error-message" role="alert" aria-live="assertive">
              {activeError}
            </div>
          )}
          {renderTariffsError()}

          {activeStep === "select" && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.tariffs")}</h2>
              <div className="pinned-content">
                {isAdmin && (
                  <div
                    className="card"
                    style={{
                      marginBottom: "16px",
                      background: "var(--accent-glow)",
                      border: "1px solid var(--accent)",
                      color: "var(--text-primary)",
                      fontSize: "14px",
                      lineHeight: "1.5",
                    }}
                  >
                    {t("texts.admin_test_mode_hint")}
                  </div>
                )}
                {visibleTariffs.length === 0 ? (
                  <p style={{ color: "var(--text-secondary)" }}>
                    {t("texts.no_tariffs_available")}
                  </p>
                ) : (
                  <TariffGrid
                    tariffs={visibleTariffs}
                    tariffMode={tariffMode}
                    onSelect={handleSelectTariff}
                    disabled={processing}
                  />
                )}
              </div>
            </div>
          )}

          {activeStep === "select" && features?.features?.custom_tariff && (
            <div className="pinned-section fade-in delay-1">
              <h2>{t("texts.custom_tariff")}</h2>
              <div className="pinned-content">
                <div
                  className="card"
                  style={{
                    marginTop: "16px",
                    background: "var(--accent-glow)",
                    border: "1px solid var(--accent)",
                  }}
                >
                  <p
                    className="text-secondary"
                    style={{
                      fontSize: "13px",
                      lineHeight: "1.5",
                      marginBottom: "8px",
                    }}
                  >
                    {t("texts.custom_tariff_description", {
                      min_gb: customTariffParams?.min_gb || 1,
                      max_gb: customTariffParams?.max_gb || 1000,
                      min_ip: customTariffParams?.min_ip || 1,
                      max_ip: customTariffParams?.max_ip || 15,
                      min_days: customTariffParams?.min_days || 1,
                      max_days: customTariffParams?.max_days || 365,
                    })}
                  </p>
                  {customTariffParams && (
                    <div
                      style={{
                        marginTop: "12px",
                        paddingTop: "12px",
                        borderTop: "1px solid var(--border-color)",
                      }}
                    >
                      <div
                        style={{
                          padding: "10px",
                          background: "var(--bg-primary)",
                          borderRadius: "var(--radius-sm)",
                          fontFamily: "monospace",
                          fontSize: "12px",
                          lineHeight: "1.4",
                          marginBottom: "12px",
                          textAlign: "center",
                        }}
                      >
                        <SafeHTML html={t("texts.custom_tariff_formula")} />
                      </div>
                      <p
                        style={{
                          fontSize: "12px",
                          fontWeight: "600",
                          color: "var(--text-primary)",
                          marginBottom: "6px",
                        }}
                      >
                        {t("texts.custom_tariff_formula_params")}
                      </p>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--text-secondary)",
                          lineHeight: "1.6",
                        }}
                      >
                        <div>
                          <SafeHTML html={t("texts.custom_tariff_param_gb")} />
                        </div>
                        <div>
                          <SafeHTML html={t("texts.custom_tariff_param_ip")} />
                        </div>
                        <div>
                          <SafeHTML html={t("texts.custom_tariff_param_days")} />
                        </div>
                        <div style={{ marginTop: "4px" }}>
                          <SafeHTML html={t("texts.custom_tariff_param_locations")} />
                        </div>
                        {customTariffParams.locations.length > 0 ? (
                          <div style={{ marginLeft: "12px", marginTop: "2px" }}>
                            {customTariffParams.locations.map((loc) => (
                              <div key={loc.code}>
                                <SafeHTML
                                  html={t("texts.custom_tariff_location_price_line", {
                                    label: loc.label || loc.code.toUpperCase(),
                                    price: loc.price_per_day_rub || 0,
                                  })}
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ marginLeft: "12px", marginTop: "2px" }}>
                            <SafeHTML html={t("texts.custom_tariff_no_locations")} />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {!showCustomForm ? (
                  <button
                    onClick={() => setShowCustomForm(true)}
                    className="button"
                    style={{ width: "100%", marginTop: "16px" }}
                  >
                    {t("buttons.custom_tariff_collect")}
                  </button>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                      marginTop: "16px",
                    }}
                  >
                    <div className="content-grid">
                      <div>
                        <label
                          htmlFor="custom-traffic"
                          style={{
                            fontSize: "12px",
                            color: "var(--text-secondary)",
                            marginBottom: "4px",
                            display: "block",
                          }}
                        >
                          {t("texts.traffic")}
                        </label>
                        <div className="number-input-wrapper">
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomTraffic(
                                Math.max(customTariffParams?.min_gb || 1, customTraffic - 1),
                              );
                              clearCustomPrice();
                            }}
                          >
                            -
                          </button>
                          <input
                            id="custom-traffic"
                            type="number"
                            min={customTariffParams?.min_gb || 1}
                            max={customTariffParams?.max_gb || 1000}
                            value={customTraffic}
                            onChange={(e) => {
                              setCustomTraffic(parseInt(e.target.value) || 1);
                              clearCustomPrice();
                            }}
                          />
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomTraffic(
                                Math.min(customTariffParams?.max_gb || 1000, customTraffic + 1),
                              );
                              clearCustomPrice();
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="custom-ip"
                          style={{
                            fontSize: "12px",
                            color: "var(--text-secondary)",
                            marginBottom: "4px",
                            display: "block",
                          }}
                        >
                          {t("texts.ips")}
                        </label>
                        <div className="number-input-wrapper">
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomIp(Math.max(customTariffParams?.min_ip || 1, customIp - 1));
                              clearCustomPrice();
                            }}
                          >
                            -
                          </button>
                          <input
                            id="custom-ip"
                            type="number"
                            min={customTariffParams?.min_ip || 1}
                            max={customTariffParams?.max_ip || 15}
                            value={customIp}
                            onChange={(e) => {
                              setCustomIp(parseInt(e.target.value) || 1);
                              clearCustomPrice();
                            }}
                          />
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomIp(Math.min(customTariffParams?.max_ip || 15, customIp + 1));
                              clearCustomPrice();
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="custom-days"
                          style={{
                            fontSize: "12px",
                            color: "var(--text-secondary)",
                            marginBottom: "4px",
                            display: "block",
                          }}
                        >
                          {t("texts.days")}
                        </label>
                        <div className="number-input-wrapper">
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomDays(
                                Math.max(customTariffParams?.min_days || 1, customDays - 1),
                              );
                              clearCustomPrice();
                            }}
                          >
                            -
                          </button>
                          <input
                            id="custom-days"
                            type="number"
                            min={customTariffParams?.min_days || 1}
                            max={customTariffParams?.max_days || 365}
                            value={customDays}
                            onChange={(e) => {
                              setCustomDays(parseInt(e.target.value) || 1);
                              clearCustomPrice();
                            }}
                          />
                          <button
                            type="button"
                            className="number-btn"
                            onClick={() => {
                              setCustomDays(
                                Math.min(customTariffParams?.max_days || 365, customDays + 1),
                              );
                              clearCustomPrice();
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                    {locations.length > 0 && (
                      <div>
                        <label
                          style={{
                            fontSize: "12px",
                            color: "var(--text-secondary)",
                            marginBottom: "4px",
                            display: "block",
                          }}
                        >
                          {t("texts.locations")}
                        </label>
                        <div
                          role="group"
                          aria-label={t("texts.locations")}
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "8px",
                          }}
                        >
                          {locations.map((loc) => {
                            const isSelected = selectedLocations.includes(loc.code);
                            return (
                              <button
                                key={loc.code}
                                type="button"
                                onClick={() => {
                                  setSelectedLocations((prev) =>
                                    isSelected
                                      ? prev.filter((c) => c !== loc.code)
                                      : [...prev, loc.code],
                                  );
                                  clearCustomPrice();
                                }}
                                className="card"
                                style={{
                                  padding: "8px 12px",
                                  fontSize: "13px",
                                  cursor: "pointer",
                                  background: isSelected ? "var(--accent-glow)" : undefined,
                                  border: isSelected ? "1px solid var(--accent)" : undefined,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                }}
                              >
                                <span>{loc.flag}</span>
                                <span>{loc.code.toUpperCase()}</span>
                                {loc.price_per_day_rub && (
                                  <span
                                    style={{
                                      fontSize: "11px",
                                      color: "var(--text-secondary)",
                                    }}
                                  >
                                    +{loc.price_per_day_rub}₽{t("texts.per_day_short")}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {customPrice !== null && (
                      <div
                        style={{
                          padding: "12px",
                          background: "var(--accent-glow)",
                          borderRadius: "var(--radius-sm)",
                          textAlign: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "18px",
                            fontWeight: "700",
                            color: "var(--accent)",
                          }}
                        >
                          {customPrice} ₽
                        </span>
                      </div>
                    )}
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        onClick={() => {
                          setShowCustomForm(false);
                          clearCustomPrice();
                        }}
                        className="button"
                        style={{ flex: 1, background: "var(--bg-tertiary)" }}
                      >
                        {t("buttons.cancel")}
                      </button>
                      <button
                        onClick={handleCustomTariffChange}
                        className="button"
                        style={{ flex: 1, background: "var(--bg-tertiary)" }}
                        disabled={customPriceLoading}
                      >
                        {customPriceLoading ? t("buttons.loading") : t("buttons.calculate_price")}
                      </button>
                      <button
                        onClick={handleSelectCustomTariff}
                        className="button"
                        style={{ flex: 1 }}
                        disabled={
                          customPrice === null || customPriceLoading || customAmountOverLimit
                        }
                      >
                        {t("buttons.select_custom_tariff")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeStep === "offer" && activeTariff && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.offer_title")}</h2>
              <div className="pinned-content">
                <div className="mt-4">
                  <div className="card" style={{ marginBottom: "16px" }}>
                    <h3>{activeTariff.name}</h3>
                    <p className="text-secondary" style={{ fontSize: "14px", marginTop: "8px" }}>
                      {activeTariff.price_rub} ₽ ·{" "}
                      {formatTariffDuration(activeTariff.duration_days, lang)} ·{" "}
                      {formatTariffTraffic(activeTariff.traffic_gb, tariffMode === "new", lang)} ·{" "}
                      {activeTariff.ip_limit} {t("texts.ips")}
                    </p>
                  </div>
                  <p className="text-secondary" style={{ fontSize: "14px", lineHeight: "1.6" }}>
                    {t("texts.offer_text_1")} {t("texts.offer_text_3")}
                  </p>
                  <div className="flex-center gap-3 mt-4">
                    <button
                      onClick={handleBackToSelect}
                      className="button"
                      style={{ flex: 1, background: "var(--bg-tertiary)" }}
                    >
                      {t("buttons.cancel")}
                    </button>
                    <button
                      onClick={handleAcceptOffer}
                      className="button"
                      style={{ flex: 1 }}
                      disabled={processing || activeAmountOverLimit}
                    >
                      {t("buttons.continue")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeStep === "method" && activeTariff && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.payment_methods")}</h2>
              <div className="pinned-content">
                <p className="text-secondary" style={{ fontSize: "14px", marginTop: "16px" }}>
                  {t("texts.payment_subtitle")}
                </p>
                {availableMethods.length === 0 && (
                  <p style={{ color: "var(--danger)", marginTop: "16px" }}>
                    {t("texts.no_payment_methods")}
                  </p>
                )}
                {availableMethods.includes("platega_sbp") && (
                  <div style={{ marginTop: "16px" }}>
                    <label
                      htmlFor="platega-email"
                      className="field-label"
                      style={{ display: "block" }}
                    >
                      {t("texts.platega_email_label")}
                    </label>
                    <input
                      id="platega-email"
                      type="email"
                      className="form-input"
                      value={plategaEmail}
                      onChange={(event) => setPlategaEmail(event.target.value)}
                      placeholder={t("texts.platega_email_placeholder")}
                      aria-label={t("texts.platega_email_label")}
                      autoComplete="email"
                      maxLength={254}
                      disabled={processing}
                    />
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    marginTop: "16px",
                  }}
                >
                  {availableMethods.map((method) => (
                    <button
                      key={method}
                      type="button"
                      className="button"
                      style={{ width: "100%" }}
                      disabled={processing || activeAmountOverLimit}
                      onClick={() => createPaymentFor(method)}
                    >
                      {processing ? t("buttons.waiting") : paymentMethodLabel(method)}
                    </button>
                  ))}
                </div>
                <div className="flex-center gap-3" style={{ marginTop: "16px" }}>
                  <button
                    type="button"
                    onClick={handleBackToSelect}
                    className="button"
                    style={{ flex: 1, background: "var(--bg-tertiary)" }}
                  >
                    {t("buttons.cancel")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeStep === "payment" && activeTariff && checkoutResult && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.payment_title")}</h2>
              <div className="pinned-content">
                <div className="mt-4">
                  <div className="card" style={{ marginBottom: "24px" }}>
                    <div className="mb-4">
                      <span className="text-secondary">{t("texts.plan")}: </span>
                      <span style={{ fontWeight: "600" }}>{activeTariff.name}</span>
                    </div>
                    <div className="mb-4">
                      <span className="text-secondary">{t("texts.payment_methods")}: </span>
                      <span style={{ fontWeight: "600" }}>
                        {paymentMethodLabel(checkoutResult.payment_method)}
                      </span>
                    </div>
                    {userTrustScore > 0 && (
                      <div className="mb-4">
                        <span className="text-secondary">{t("texts.trust_score")}: </span>
                        <span style={{ fontWeight: "600" }}>{userTrustScore}</span>
                      </div>
                    )}
                    {amountInfo && amountInfo.percent > 0 && (
                      <div className="mb-4">
                        <span className="text-secondary">{t("texts.discount")}: </span>
                        <span style={{ fontWeight: "600" }}>{amountInfo.percent}%</span>
                      </div>
                    )}
                    <div className="mb-4">
                      <span className="text-secondary">{t("texts.amount")}: </span>
                      {amountInfo && amountInfo.percent > 0 ? (
                        <span
                          style={{
                            fontWeight: "700",
                            fontSize: "18px",
                            color: "var(--accent)",
                          }}
                        >
                          <s style={{ opacity: 0.5 }}>{amountInfo.original} ₽</s> →{" "}
                          {amountInfo.discounted} ₽
                        </span>
                      ) : (
                        <span
                          style={{
                            fontWeight: "700",
                            fontSize: "18px",
                            color: "var(--accent)",
                          }}
                        >
                          {amountInfo?.discounted ?? activeTariff.price_rub} ₽
                        </span>
                      )}
                    </div>
                  </div>

                  {(checkoutResult || trialDone) && (
                    <div className="success-message" style={{ marginBottom: "24px" }}>
                      {trialDone ? (
                        <p style={{ fontWeight: "600", marginBottom: "8px" }}>
                          {t("texts.trial_activated")}
                        </p>
                      ) : (
                        <p style={{ fontWeight: "600", marginBottom: "8px" }}>
                          {paymentStatusText}
                        </p>
                      )}
                      {!trialDone && (
                        <>
                          <p className="text-secondary" style={{ fontSize: "14px" }}>
                            {t("texts.payment_id_label")}: <code>{checkoutResult?.payment_id}</code>
                          </p>
                          {!isPlategaCheckout &&
                            checkoutResult?.payment_method === "p2p" &&
                            checkoutResult.payment_details && (
                              <div
                                className="text-secondary"
                                style={{
                                  fontSize: "14px",
                                  marginTop: "8px",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  flexWrap: "wrap",
                                }}
                              >
                                <span>{t("texts.p2p")}:</span>
                                <code>{checkoutResult.payment_details}</code>
                                <button
                                  type="button"
                                  className="link-button"
                                  onClick={() => copy(checkoutResult.payment_details || "")}
                                >
                                  {copied === checkoutResult.payment_details
                                    ? t("buttons.copied")
                                    : t("buttons.copy")}
                                </button>
                              </div>
                            )}
                        </>
                      )}
                      {!trialDone && !isPlategaCheckout && (
                        <p
                          className="text-secondary"
                          style={{ fontSize: "14px", marginTop: "8px" }}
                        >
                          {t("texts.redirecting_to_profile")}
                        </p>
                      )}
                      {!trialDone && !isPlategaCheckout && manualPaymentHref && (
                        <a
                          href={manualPaymentHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="button"
                          style={{
                            width: "100%",
                            display: "block",
                            textAlign: "center",
                            textDecoration: "none",
                            marginTop: "12px",
                          }}
                        >
                          {t("texts.pay_now")}
                        </a>
                      )}
                      {isPlategaCheckout && (
                        <>
                          <Link href="/profile" className="link-button">
                            {t("buttons.account")}
                          </Link>
                          <p
                            className="text-secondary"
                            style={{ fontSize: "14px", marginTop: "8px" }}
                          >
                            {t("texts.platega_auto_confirm_note")}
                          </p>
                          {checkoutResult.qr_data_url && (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: "8px",
                                marginTop: "16px",
                              }}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- QR приходит как data URL, оптимизация не нужна */}
                              <img
                                src={checkoutResult.qr_data_url}
                                alt={t("texts.platega_qr_caption")}
                                style={{
                                  width: "200px",
                                  height: "200px",
                                  objectFit: "contain",
                                  background: "#fff",
                                  padding: "8px",
                                  borderRadius: "var(--radius-md)",
                                }}
                              />
                              <p
                                className="text-secondary"
                                style={{ fontSize: "14px", textAlign: "center" }}
                              >
                                {t("texts.platega_qr_caption")}
                              </p>
                            </div>
                          )}
                          {plategaPaymentHref !== "#" && (
                            <a
                              href={plategaPaymentHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${t("buttons.platega_pay")} ↗`}
                              className="button"
                              style={{
                                width: "100%",
                                display: "block",
                                textAlign: "center",
                                textDecoration: "none",
                                marginTop: "12px",
                              }}
                            >
                              {t("buttons.platega_pay")}
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeStep === "success" && trialDone && (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <div className="success-message">
                  <p style={{ fontWeight: "600", marginBottom: "8px" }}>
                    {t("texts.trial_activated")}
                  </p>
                  {trialHref && (
                    <p className="text-secondary" style={{ fontSize: "14px" }}>
                      <a
                        href={trialHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${t("texts.subscription_link")} ↗`}
                        className="link-button"
                      >
                        {t("texts.subscription_link")}
                      </a>
                    </p>
                  )}
                  <p className="text-secondary" style={{ fontSize: "14px" }}>
                    <Link href="/profile" className="link-button">
                      {t("buttons.account")}
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeStep === "success" && !trialDone && isPlategaCheckout && (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <div className="success-message">
                  <p style={{ fontWeight: "600", marginBottom: "8px" }}>
                    {t("texts.platega_payment_confirmed")}
                  </p>
                  <p className="text-secondary" style={{ fontSize: "14px" }}>
                    <Link href="/profile" className="link-button">
                      {t("buttons.account")}
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          )}

          {testResult && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.subscription_link")}</h2>
              <div className="pinned-content">
                <div className="success-message" style={{ marginBottom: "16px" }}>
                  <p style={{ fontWeight: "600", marginBottom: "8px" }}>
                    {t("texts.api_test_subscription_created_short", {
                      plan_name: testResult.plan_id,
                    })}
                  </p>
                  {testResult.url && (
                    <>
                      <p
                        className="text-secondary"
                        style={{ fontSize: "14px", marginBottom: "8px" }}
                      >
                        {t("texts.subscription_link")}:
                      </p>
                      <CopyableUrl
                        url={testResult.url!}
                        copied={copied === testResult.url}
                        onCopy={() => copy(testResult.url!)}
                      />
                      {testResult.json_url && (
                        <CopyableUrl
                          url={testResult.json_url!}
                          copied={copied === testResult.json_url}
                          onCopy={() => copy(testResult.json_url!)}
                        />
                      )}
                    </>
                  )}
                </div>
                <Link
                  href="/profile"
                  className="button"
                  style={{
                    display: "block",
                    textAlign: "center",
                    textDecoration: "none",
                    marginTop: "16px",
                  }}
                >
                  {t("buttons.account")}
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
