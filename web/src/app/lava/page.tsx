"use client";

export const dynamic = "force-dynamic";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  ApiError,
  collectLavaFingerprint,
  getLavaCheckoutSession,
  submitLavaCheckout,
} from "@/lib/api";
import { Routes } from "@/lib/constants";
import { getErrorMessage } from "@/lib/error";
import { isValidPaymentEmail } from "@/lib/payment";
import type { CheckoutSessionInfo, LavaSubmitResponse } from "@/lib/types";
import CheckoutPage from "@/components/CheckoutPage";
import PaymentEmailField from "@/components/PaymentEmailField";

function collectClientFingerprint(): Record<string, unknown> {
  const nav = window.navigator as Navigator & {
    hardwareConcurrency?: number;
    deviceMemory?: number;
    platform?: string;
    productSub?: string;
  };
  const screenInfo = window.screen;
  return {
    user_agent: nav.userAgent || "",
    screen_resolution: `${screenInfo.width || 0}x${screenInfo.height || 0}`,
    available_screen_resolution: `${screenInfo.availWidth || 0}x${screenInfo.availHeight || 0}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    platform: nav.platform || "",
    color_depth: Number(screenInfo.colorDepth || 0),
    languages: Array.isArray(nav.languages)
      ? nav.languages.map((value) => String(value).slice(0, 2)).filter(Boolean)
      : [],
    language: nav.language || "",
    touch_support: (nav.maxTouchPoints || 0) > 0,
    plugins_support: (nav.plugins?.length || 0) > 0,
    hardware_concurrency: Number(nav.hardwareConcurrency || 1),
    product_sub: String(nav.productSub || ""),
    cookie_enabled: Boolean(nav.cookieEnabled),
    do_not_track: nav.doNotTrack === "1",
    product: String(nav.product || ""),
    vendor: String(nav.vendor || ""),
    java_enabled: false,
    device_memory: Number(nav.deviceMemory || 0),
  };
}

export default function LavaCheckoutPage() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const { t } = useLanguage();
  const [session, setSession] = useState<CheckoutSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<LavaSubmitResponse | null>(null);
  const [expired, setExpired] = useState(false);

  const onExpired = useCallback(() => {
    setExpired(true);
    void getLavaCheckoutSession(token).catch(() => {});
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!token) {
        setExpired(true);
        setLoading(false);
        return;
      }
      try {
        const data = await getLavaCheckoutSession(token);
        if (cancelled) return;
        setSession(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          setExpired(true);
        } else {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!token || !(result?.payment_id || session?.payment_id)) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await getLavaCheckoutSession(token);
        if (!cancelled) setSession(next);
      } catch {}
    };
    const id = window.setInterval(() => void poll(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [token, result?.payment_id, session?.payment_id]);

  const sessionView: CheckoutSessionInfo | null = session
    ? {
        ...session,
        payment_id: result?.payment_id || session.payment_id,
        payment_url: result?.payment_url || session.payment_url,
        qr_data_url: result?.qr_data_url || session.qr_data_url,
        payment_status: session.payment_status || result?.status || null,
      }
    : null;

  const canSubmit = useMemo(
    () => Boolean(session && !submitting && token && isValidPaymentEmail(email.trim())),
    [session, submitting, token, email],
  );

  const onSubmit = async () => {
    if (!canSubmit || !session) return;
    setSubmitting(true);
    setError("");
    try {
      const fingerprint = await collectLavaFingerprint({
        token,
        fingerprint: collectClientFingerprint(),
      });
      const data = await submitLavaCheckout({
        token,
        email: email.trim(),
        visitor_id: fingerprint.visitor_id,
      });
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const collection = (
    <>
      {session?.status !== "active" && !session?.payment_id && (
        <p style={{ color: "var(--danger)", marginTop: 12 }}>
          {t("texts.checkout_session_not_active")}
        </p>
      )}
      {!result && !session?.payment_id && session?.status === "active" && (
        <>
          <PaymentEmailField value={email} onChange={setEmail} disabled={submitting} />
          <p className="text-secondary text-center" style={{ marginTop: 12, fontSize: 12 }}>
            {t("texts.payment_data_notice")}
          </p>
          {error && <p style={{ color: "var(--danger)", marginTop: 12 }}>{error}</p>}
          <button
            type="button"
            className="button"
            style={{ width: "100%", marginTop: 16 }}
            disabled={!canSubmit}
            onClick={() => void onSubmit()}
          >
            {submitting ? t("buttons.waiting") : t("buttons.continue")}
          </button>
        </>
      )}
    </>
  );

  return (
    <CheckoutPage
      currentPage={Routes.LAVA}
      title={t("texts.checkout_title")}
      subtitle={t("texts.checkout_subtitle")}
      method="lava"
      session={sessionView}
      loading={loading}
      error={error}
      expired={expired}
      onExpired={onExpired}
      collection={collection}
    />
  );
}
