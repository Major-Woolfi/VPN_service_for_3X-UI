"use client";

export const dynamic = "force-dynamic";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError, getPlategaCheckoutSession } from "@/lib/api";
import { Routes } from "@/lib/constants";
import { getErrorMessage } from "@/lib/error";
import type { CheckoutSessionInfo } from "@/lib/types";
import CheckoutPage from "@/components/CheckoutPage";

export default function PlategaCheckoutPage() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const { t } = useLanguage();
  const [session, setSession] = useState<CheckoutSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);

  const onExpired = useCallback(() => {
    setExpired(true);
    void getPlategaCheckoutSession(token).catch(() => {});
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!token) {
        setExpired(true);
        setLoading(false);
        return;
      }
      try {
        const data = await getPlategaCheckoutSession(token);
        if (!cancelled) setSession(data);
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
            setExpired(true);
          } else {
            setError(getErrorMessage(err));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!token || !session?.payment_id) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await getPlategaCheckoutSession(token);
        if (!cancelled) setSession(next);
      } catch {}
    };
    const id = window.setInterval(() => void poll(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [token, session?.payment_id]);

  return (
    <CheckoutPage
      currentPage={Routes.PLATEGA}
      title={t("texts.checkout_title")}
      subtitle={t("texts.checkout_subtitle")}
      method="platega_sbp"
      session={session}
      loading={loading}
      error={error}
      expired={expired}
      onExpired={onExpired}
    />
  );
}
