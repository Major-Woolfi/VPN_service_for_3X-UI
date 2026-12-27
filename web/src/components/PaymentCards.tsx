"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { getCurrentLang } from "@/lib/i18n";
import type { PaymentCardItem, PaymentUiStatus } from "@/lib/types";

interface PaymentCardsProps {
  payments: PaymentCardItem[];
}

const CARD_CLASS: Record<PaymentUiStatus, string> = {
  pending: "payment-card payment-card-pending",
  rejected: "payment-card payment-card-rejected",
  accepted: "payment-card payment-card-accepted",
};

function formatDateTime(value: string): string {
  const raw = String(value || "").trim();
  if (!raw) return "-";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(getCurrentLang()).format(date);
}

function statusLabel(status: PaymentUiStatus, t: (key: string) => string): string {
  if (status === "pending") return t("texts.pending");
  if (status === "rejected") return t("texts.payment_status_rejected");
  return t("texts.paid_refs");
}

export function PaymentCards({ payments }: PaymentCardsProps) {
  const { t } = useLanguage();

  if (payments.length === 0) {
    return (
      <div className="pinned-section fade-in">
        <h2>{t("texts.payments")}</h2>
        <div className="pinned-content">
          <p className="text-secondary">{t("texts.no_data")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pinned-section fade-in">
      <h2>{t("texts.payments")}</h2>
      <div className="pinned-content">
        <div className="payment-cards">
          {payments.map((payment) => (
            <article
              key={payment.payment_id || `${payment.uid}-${payment.timestamp}`}
              className={CARD_CLASS[payment.ui_status]}
            >
              <div className="payment-card-amount">{`${payment.amount} ${t("texts.currency_rub")}`}</div>
              <div className="payment-card-row">{`${t("texts.user_id")}: ${payment.uid}`}</div>
              <div className="payment-card-row">
                {`${t("texts.payment_datetime")}: ${formatDateTime(payment.timestamp)}`}
              </div>
              <div className="payment-card-row">
                {`${t("texts.tariffs")}: ${payment.plan_name || "-"}`}
              </div>
              <div className="payment-card-row">
                {`${t("texts.status")}: ${statusLabel(payment.ui_status, t)}`}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
