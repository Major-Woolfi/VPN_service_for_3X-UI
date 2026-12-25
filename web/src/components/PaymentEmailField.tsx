"use client";

import { useLanguage } from "@/contexts/LanguageContext";

export default function PaymentEmailField({
  id = "payment-email",
  value,
  onChange,
  disabled = false,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLanguage();

  return (
    <div style={{ marginTop: 16 }}>
      <label htmlFor={id} className="field-label" style={{ display: "block" }}>
        {t("texts.payment_email_label")}
      </label>
      <input
        id={id}
        type="email"
        className="form-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("texts.payment_email_placeholder")}
        aria-label={t("texts.payment_email_label")}
        autoComplete="email"
        maxLength={254}
        disabled={disabled}
        required
      />
    </div>
  );
}
