"use client";

import Header from "@/components/Header";
import Link from "next/link";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function PaymentPage() {
  const { features, loading, error, reload } = useFeatures();
  const { t } = useLanguage();

  const paymentMethods = features?.payment_methods || [];

  if (loading) {
    return (
      <>
        <Header currentPage="/payment" />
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

  return (
    <>
      <Header currentPage="/payment" />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.payment_title")}</h1>
              <p className="profile-username">{t("texts.payment_subtitle")}</p>
            </div>
          </div>

          {error ? (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <p
                  style={{
                    color: "var(--danger)",
                    textAlign: "center",
                    marginTop: "16px",
                  }}
                >
                  {error}
                </p>
                <button type="button" className="button" onClick={reload}>
                  {t("buttons.retry")}
                </button>
              </div>
            </div>
          ) : paymentMethods.length === 0 ? (
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <p
                  style={{
                    color: "var(--text-secondary)",
                    textAlign: "center",
                    marginTop: "16px",
                  }}
                >
                  {t("texts.no_payment_methods")}
                </p>
              </div>
            </div>
          ) : (
            <div className="pinned-section fade-in">
              <h2>{t("texts.payment_methods")}</h2>
              <div className="pinned-content">
                <div className="grid-auto-fit grid-auto-fit--pay mt-4">
                  {paymentMethods.map((method) => {
                    const label =
                      method === "p2p"
                        ? t("texts.p2p")
                        : method === "yoomoney"
                          ? t("texts.yoomoney")
                          : t("buttons.platega_sbp");
                    const note =
                      method === "platega_sbp"
                        ? t("texts.platega_auto_confirm_note")
                        : t("texts.payment_request_received");
                    return (
                      <div
                        key={method}
                        style={{
                          padding: "20px",
                          background: "var(--bg-tertiary)",
                          borderRadius: "var(--radius-md)",
                          border: "1px solid var(--border-color)",
                        }}
                      >
                        <h3 style={{ margin: "0 0 12px" }}>
                          <span aria-hidden="true">{method === "platega_sbp" ? "⚡ " : "💳 "}</span>
                          {label}
                        </h3>
                        <p
                          style={{
                            color: "var(--text-secondary)",
                            fontSize: "14px",
                          }}
                        >
                          {note}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
              <Link
                href="/subscribe"
                className="button"
                style={{
                  width: "100%",
                  display: "block",
                  marginTop: "24px",
                  textAlign: "center",
                  textDecoration: "none",
                }}
              >
                {t("buttons.buy")}
              </Link>
            </div>
          )}

          <div className="pinned-section fade-in delay-2">
            <h2>{t("texts.refund")}</h2>
            <div className="pinned-content">
              <p style={{ marginTop: "16px", color: "var(--text-secondary)" }}>
                {t("texts.refund_text")}
              </p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
