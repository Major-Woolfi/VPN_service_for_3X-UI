"use client";

import { useCopyToClipboard } from "@/app/hooks/useCopyToClipboard";
import { useLanguage } from "@/contexts/LanguageContext";
import PaymentQr from "./PaymentQr";

interface PaymentDetailsProps {
  planName?: string;
  methodLabel: string;
  amountRub: number;
  originalAmountRub?: number;
  discountPercent?: number;
  paymentId?: string | null;
  details?: string | null;
  trustScore?: number;
  statusText: string;
  statusKind?: "success" | "failed" | "pending";
  qrDataUrl?: string | null;
  paymentUrl?: string | null;
  expiresAt?: string | null;
  serverTime?: string | null;
  onExpired?: () => void;
}

export default function PaymentDetails({
  planName,
  methodLabel,
  amountRub,
  originalAmountRub,
  discountPercent = 0,
  paymentId,
  details,
  trustScore = 0,
  statusText,
  statusKind = "pending",
  qrDataUrl,
  paymentUrl,
  expiresAt,
  serverTime,
  onExpired,
}: PaymentDetailsProps) {
  const { t } = useLanguage();
  const { copy, copied } = useCopyToClipboard();
  const hasDiscount = discountPercent > 0;
  const original = originalAmountRub || amountRub;
  const statusClass =
    statusKind === "success"
      ? "success-message"
      : statusKind === "failed"
        ? "error-message"
        : "info-message";

  return (
    <>
      <PaymentQr
        qrDataUrl={qrDataUrl}
        paymentUrl={paymentUrl}
        expiresAt={expiresAt}
        serverTime={serverTime}
        onExpired={onExpired}
      />
      <div className="card" style={{ marginBottom: 24 }}>
        {planName && (
          <div className="mb-4">
            <span className="text-secondary">{t("texts.tariffs")}: </span>
            <span style={{ fontWeight: 600 }}>{planName}</span>
          </div>
        )}
        <div className="mb-4">
          <span className="text-secondary">{t("texts.payment_methods")}: </span>
          <span style={{ fontWeight: 600 }}>{methodLabel}</span>
        </div>
        {trustScore > 0 && (
          <div className="mb-4">
            <span className="text-secondary">{t("texts.trust_score")}: </span>
            <span style={{ fontWeight: 600 }}>{trustScore}</span>
          </div>
        )}
        <div>
          <span className="text-secondary">{t("texts.amount")}: </span>
          {hasDiscount ? (
            <span style={{ fontWeight: 700, fontSize: 18, color: "var(--accent)" }}>
              <s style={{ opacity: 0.5 }}>{original} ₽</s> → {amountRub} ₽
            </span>
          ) : (
            <span style={{ fontWeight: 700, fontSize: 18, color: "var(--accent)" }}>
              {amountRub} ₽
            </span>
          )}
        </div>
      </div>

      <div className={statusClass} style={{ marginBottom: 24 }}>
        <p className="text-center" style={{ fontWeight: 600, marginBottom: 8 }}>
          {statusText}
        </p>
        {paymentId && (
          <p className="text-secondary text-center" style={{ fontSize: 14 }}>
            {t("texts.payment_id_label")}: <code>{paymentId}</code>
          </p>
        )}
        {details && (
          <div
            className="text-secondary"
            style={{
              fontSize: 14,
              marginTop: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <span>{methodLabel}:</span>
            <code>{details}</code>
            <button type="button" className="link-button" onClick={() => void copy(details)}>
              {copied === details ? t("buttons.copied") : t("buttons.copy")}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
