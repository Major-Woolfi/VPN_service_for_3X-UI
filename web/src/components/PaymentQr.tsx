"use client";

import Image from "next/image";
import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { isSbpPaymentLink } from "@/lib/payment";
import { safePaymentLink } from "@/lib/safe-next";
import PaymentTimer from "./PaymentTimer";
import SbpBankPicker from "./SbpBankPicker";

interface PaymentQrProps {
  qrDataUrl?: string | null;
  paymentUrl?: string | null;
  expiresAt?: string | null;
  serverTime?: string | null;
  onExpired?: () => void;
}

export default function PaymentQr({
  qrDataUrl,
  paymentUrl,
  expiresAt,
  serverTime,
  onExpired,
}: PaymentQrProps) {
  const { t } = useLanguage();
  const [showBanks, setShowBanks] = useState(false);
  const sbp = isSbpPaymentLink(paymentUrl);
  const href = sbp ? String(paymentUrl) : safePaymentLink(paymentUrl);
  if (!qrDataUrl && !href) return null;

  return (
    <div className="payment-qr">
      <PaymentTimer
        expiresAt={expiresAt ?? null}
        serverTime={serverTime ?? null}
        onExpire={onExpired}
      />
      {showBanks ? (
        sbp ? (
          <SbpBankPicker paymentUrl={String(paymentUrl)} onBack={() => setShowBanks(false)} />
        ) : null
      ) : (
        <>
          {qrDataUrl && (
            <>
              <div className="payment-qr__frame">
                <Image
                  unoptimized
                  src={qrDataUrl}
                  alt={t("texts.payment_qr_caption")}
                  width={320}
                  height={320}
                  className="payment-qr__image"
                />
              </div>
              <p className="payment-qr__hint">{t("texts.payment_qr_hint")}</p>
            </>
          )}
          {href &&
            (sbp ? (
              <button
                type="button"
                className="button payment-qr__link"
                onClick={() => setShowBanks(true)}
              >
                {t("buttons.pay_now")}
              </button>
            ) : (
              <a href={href} className="button payment-qr__link">
                {t("buttons.open_payment")}
              </a>
            ))}
        </>
      )}
    </div>
  );
}
