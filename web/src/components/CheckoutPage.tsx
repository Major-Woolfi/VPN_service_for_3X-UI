"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useEffect } from "react";
import Header from "@/components/Header";
import PaymentDetails from "@/components/PaymentDetails";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Routes } from "@/lib/constants";
import {
  isFinalPaymentStatus,
  isSuccessfulPaymentStatus,
  paymentMethodLabelKey,
} from "@/lib/payment";
import type { CheckoutSessionInfo } from "@/lib/types";

interface CheckoutPageProps {
  currentPage: string;
  title: string;
  subtitle: string;
  method: string;
  session: CheckoutSessionInfo | null;
  loading: boolean;
  error: string;
  expired: boolean;
  onExpired: () => void;
  collection?: ReactNode;
}

export default function CheckoutPage({
  currentPage,
  title,
  subtitle,
  method,
  session,
  loading,
  error,
  expired,
  onExpired,
  collection,
}: CheckoutPageProps) {
  const { t } = useLanguage();
  const { user, refreshUser } = useAuth();
  const paymentStatus = session?.payment_status || session?.status || "";
  const isPaid = isSuccessfulPaymentStatus(paymentStatus);
  const isFinalBad = isFinalPaymentStatus(paymentStatus);
  const hasPaymentData = Boolean(session?.payment_url || session?.qr_data_url);
  const statusKind = isPaid ? "success" : isFinalBad ? "failed" : "pending";
  const statusText = isPaid
    ? t("texts.payment_confirmed")
    : isFinalBad
      ? t("texts.checkout_payment_failed")
      : hasPaymentData
        ? t("texts.payment_auto_confirm_note")
        : t("texts.payment_waiting_data");

  useEffect(() => {
    if (isPaid && user && !user.has_subscription) void refreshUser();
  }, [isPaid, user, refreshUser]);

  return (
    <>
      <Header currentPage={currentPage} />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{title}</h1>
              <p className="profile-username">{subtitle}</p>
            </div>
          </div>

          {expired ? (
            <div className="pinned-section fade-in">
              <div className="pinned-content checkout-expired error-message text-center">
                {t("texts.checkout_expired")}
              </div>
            </div>
          ) : loading ? (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <p>{t("texts.loading")}</p>
              </div>
            </div>
          ) : error && !session ? (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <p style={{ color: "var(--danger)" }}>{t("texts.unexpected_error")}</p>
              </div>
            </div>
          ) : session ? (
            <div className="pinned-section fade-in">
              <h2>{session.plan_name || t("texts.payment_title")}</h2>
              <div className="pinned-content">
                {!session.payment_id && collection}
                {session.payment_id && (
                  <div style={{ marginTop: 16 }}>
                    <PaymentDetails
                      planName={session.plan_name}
                      methodLabel={t(paymentMethodLabelKey(method))}
                      amountRub={session.amount_rub}
                      originalAmountRub={session.original_amount_rub}
                      discountPercent={session.discount_percent}
                      paymentId={session.payment_id}
                      statusText={statusText}
                      statusKind={statusKind}
                      qrDataUrl={session.qr_data_url}
                      paymentUrl={session.payment_url}
                      expiresAt={session.expires_at}
                      serverTime={session.server_time}
                      onExpired={onExpired}
                    />
                    {isPaid && user?.has_subscription && (
                      <Link
                        href={Routes.SUBSCRIPTION}
                        className="button"
                        style={{
                          display: "block",
                          marginTop: 12,
                          textAlign: "center",
                          textDecoration: "none",
                        }}
                      >
                        {t("buttons.my_subscription")}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </>
  );
}
