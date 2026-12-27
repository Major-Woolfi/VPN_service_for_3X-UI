"use client";

import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { StatGrid } from "@/components/StatGrid";
import { PaymentCards } from "@/components/PaymentCards";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { safeHref } from "@/lib/safe-next";
import {
  getPartnerProfile,
  getPartnerPaymentCards,
  getPartnerStats,
  getPartnerPublicInfo,
  partnerApply,
  partnerRenew,
  partnerWithdraw,
} from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import type {
  PartnerProfileResponse,
  PartnerStatsResponse,
  PartnerPublicInfoResponse,
  PaymentCardItem,
} from "@/lib/types";

export default function PartnerPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { features } = useFeatures();
  const { t } = useLanguage();
  const router = useRouter();

  const [partnerProfile, setPartnerProfile] = useState<PartnerProfileResponse | null>(null);
  const [partnerStats, setPartnerStats] = useState<PartnerStatsResponse | null>(null);
  const [paymentCards, setPaymentCards] = useState<PaymentCardItem[]>([]);
  const [publicInfo, setPublicInfo] = useState<PartnerPublicInfoResponse | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const applyRequestRef = useRef(false);
  const renewRequestRef = useRef(false);
  const withdrawRequestRef = useRef(false);

  const [followers, setFollowers] = useState("");
  const [socials, setSocials] = useState("");
  const [nickname, setNickname] = useState("");
  const [periodMonths, setPeriodMonths] = useState("");
  const [bonusType, setBonusType] = useState("days");
  const [bonusValue, setBonusValue] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawFio, setWithdrawFio] = useState("");
  const [withdrawPhone, setWithdrawPhone] = useState("");
  const [withdrawBank, setWithdrawBank] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pi = await getPartnerPublicInfo();
        if (!cancelled) setPublicInfo(pi);
      } catch (err) {
        if (!cancelled) {
          setMessage(getErrorMessage(err));
          setIsError(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user?.is_partner) return;
    let cancelled = false;
    (async () => {
      try {
        const [p, s] = await Promise.all([getPartnerProfile(), getPartnerStats()]);
        if (!cancelled) {
          setPartnerProfile(p);
          setPartnerStats(s);
        }
      } catch (err) {
        if (!cancelled) {
          setMessage(getErrorMessage(err));
          setIsError(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.is_partner]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getPartnerPaymentCards();
        if (!cancelled) setPaymentCards(data.payments);
      } catch {
        if (!cancelled) setPaymentCards([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isPartner = Boolean(user?.is_partner);
  const partnerEnabled = features ? features.features.partner === true : true;
  if (features && !partnerEnabled) {
    return (
      <>
        <Header currentPage="/partner" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.partner_program")}</h1>
                <p className="profile-username">{t("texts.api_partner_disabled")}</p>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }
  const profile = isPartner ? partnerProfile : null;
  const stats = isPartner ? partnerStats : null;
  const isPending = Boolean(user?.pending_partner_application);
  const telegramLinked = Boolean(user?.telegram_id);
  const minPeriod = publicInfo?.min_period_months || 1;
  const maxPeriod = publicInfo?.max_period_months || 12;
  const minFollowers = publicInfo?.min_followers || 0;
  const bonusMin =
    bonusType === "trust" ? publicInfo?.trust_points_min || 0 : publicInfo?.bonus_days_min || 0;
  const bonusMax =
    bonusType === "trust" ? publicInfo?.trust_points_max || 0 : publicInfo?.bonus_days_max || 0;

  const stepNumber = (value: string, delta: number, min: number, max: number) => {
    const current = parseInt(value, 10);
    const base = Number.isFinite(current) ? current : min;
    return String(Math.min(max, Math.max(min, base + delta)));
  };

  const handleApply = async () => {
    if (applyRequestRef.current) return;
    if (!telegramLinked) {
      setMessage(t("texts.partner_requires_telegram"));
      setIsError(true);
      return;
    }
    const followersValue = parseInt(followers, 10);
    const periodValue = parseInt(periodMonths, 10);
    const bonusValueNumber = parseInt(bonusValue, 10);
    if (!Number.isFinite(followersValue) || followersValue < minFollowers) {
      setMessage(t("texts.partner_req_followers", { count: minFollowers }));
      setIsError(true);
      return;
    }
    if (!Number.isFinite(periodValue) || periodValue < minPeriod || periodValue > maxPeriod) {
      setMessage(t("texts.partner_period_label", { min: minPeriod, max: maxPeriod }));
      setIsError(true);
      return;
    }
    if (
      !Number.isFinite(bonusValueNumber) ||
      bonusValueNumber < bonusMin ||
      bonusValueNumber > bonusMax
    ) {
      setMessage(t("texts.partner_trust_placeholder", { min: bonusMin, max: bonusMax }));
      setIsError(true);
      return;
    }
    applyRequestRef.current = true;
    setSubmitting(true);
    setMessage("");
    try {
      await partnerApply({
        followers: followersValue,
        social_links: socials.trim(),
        nickname: nickname.trim(),
        period_months: periodValue,
        bonus_type: bonusType,
        bonus_value: bonusValueNumber,
      });
      setMessage(t("texts.partner_apply_success"));
      setIsError(false);

      try {
        await refreshUser();
      } catch {}
    } catch (err) {
      setMessage(getErrorMessage(err));
      setIsError(true);
    } finally {
      applyRequestRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRenew = async () => {
    if (!telegramLinked || renewRequestRef.current) {
      if (!telegramLinked) {
        setMessage(t("texts.partner_requires_telegram"));
        setIsError(true);
      }
      return;
    }
    const months = parseInt(periodMonths, 10);
    const value = Number.isFinite(months) ? months : minPeriod;
    renewRequestRef.current = true;
    setRenewing(true);
    setMessage("");
    try {
      await partnerRenew({ months: value });
      setMessage(t("texts.partner_renew_success", { months: value }));
      setIsError(false);
    } catch (err) {
      setMessage(getErrorMessage(err));
      setIsError(true);
    } finally {
      renewRequestRef.current = false;
      setRenewing(false);
    }
  };

  const handleWithdraw = async () => {
    if (withdrawRequestRef.current) return;
    const amount = Number(withdrawAmount.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage(t("texts.api_amount_must_be_positive"));
      setIsError(true);
      return;
    }
    if (!withdrawFio.trim()) {
      setMessage(t("texts.api_fio_required"));
      setIsError(true);
      return;
    }
    if (!withdrawPhone.trim()) {
      setMessage(t("texts.api_phone_required"));
      setIsError(true);
      return;
    }
    if (!withdrawBank.trim()) {
      setMessage(t("texts.api_bank_required"));
      setIsError(true);
      return;
    }
    withdrawRequestRef.current = true;
    setWithdrawing(true);
    setMessage("");
    try {
      const payload = await partnerWithdraw({
        amount,
        fio: withdrawFio.trim(),
        phone: withdrawPhone.trim(),
        bank: withdrawBank.trim(),
      });
      const rawCode =
        typeof payload.code === "string" && payload.code
          ? payload.code
          : "withdrawal_request_submitted";
      const code = /^[a-z0-9_]+$/.test(rawCode) ? rawCode : "withdrawal_request_submitted";
      const params =
        payload.params && typeof payload.params === "object"
          ? (payload.params as Record<string, string | number>)
          : {};
      setMessage(t(`texts.api_${code}`, params));
      setIsError(false);
      setWithdrawAmount("");
      setWithdrawFio("");
      setWithdrawPhone("");
      setWithdrawBank("");
    } catch (err) {
      setMessage(getErrorMessage(err));
      setIsError(true);
    } finally {
      withdrawRequestRef.current = false;
      setWithdrawing(false);
    }
  };

  const messageBlock = message ? (
    <div
      className={`${isError ? "error-message" : "success-message"} form-grid-wide`}
      style={{ marginTop: "12px" }}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
    >
      {message}
    </div>
  ) : null;

  if (authLoading || !user) {
    return (
      <>
        <Header currentPage="/partner" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.partner_program")}</h1>
                <p className="profile-username">{t("texts.partner_program_text")}</p>
              </div>
            </div>
            <div className="pinned-section fade-in">
              <div className="pinned-content">
                <p className="text-secondary" style={{ marginTop: "16px" }}>
                  {t("texts.login_required_partner")}
                </p>
                <div className="button-pair" style={{ marginTop: "16px" }}>
                  <button onClick={() => router.push("/login?next=/partner")} className="button">
                    {t("buttons.login")}
                  </button>
                  <button
                    onClick={() => router.push("/register?next=/partner")}
                    className="button"
                    style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)" }}
                  >
                    {t("buttons.register")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (!isPartner) {
    return (
      <>
        <Header currentPage="/partner" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.partner_program")}</h1>
                <p className="profile-username">{t("texts.partner_program_text")}</p>
              </div>
            </div>

            <div className="pinned-section fade-in">
              <h2>{t("texts.partner_requirements")}</h2>
              <div className="pinned-content">
                <p className="text-secondary" style={{ marginTop: "16px" }}>
                  {t("texts.partner_apply_text")}
                </p>
                <p className="text-secondary" style={{ fontSize: "14px" }}>
                  {t("texts.partner_commission", {
                    commission_percent: publicInfo?.commission_percent || 0,
                  })}
                </p>
                <p className="text-secondary" style={{ fontSize: "14px" }}>
                  {t("texts.partner_req_followers", { count: minFollowers })}
                </p>
              </div>
            </div>

            <div className="pinned-section fade-in delay-1">
              <h2>{t("buttons.partner_apply_submit")}</h2>
              <div className="pinned-content">
                {isPending ? (
                  <p className="text-secondary" style={{ marginTop: "16px" }}>
                    {t("texts.pending")}
                  </p>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleApply();
                    }}
                    className="form-grid"
                    style={{ marginTop: "16px" }}
                  >
                    <div className="field-label">
                      <span>{t("texts.partner_followers")}</span>
                      <span className="number-input-wrapper">
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setFollowers(stepNumber(followers, -1, minFollowers, 1000000))
                          }
                        >
                          −
                        </button>
                        <input
                          type="number"
                          aria-label={t("texts.partner_followers")}
                          value={followers}
                          onChange={(e) => setFollowers(e.target.value)}
                          placeholder={String(minFollowers)}
                          required
                          min={minFollowers}
                        />
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setFollowers(stepNumber(followers, 1, minFollowers, 1000000))
                          }
                        >
                          +
                        </button>
                      </span>
                    </div>
                    <div className="field-label">
                      <span>
                        {t("texts.partner_period_label", { min: minPeriod, max: maxPeriod })}
                      </span>
                      <span className="number-input-wrapper">
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setPeriodMonths(stepNumber(periodMonths, -1, minPeriod, maxPeriod))
                          }
                        >
                          −
                        </button>
                        <input
                          type="number"
                          aria-label={t("texts.partner_period_label", {
                            min: minPeriod,
                            max: maxPeriod,
                          })}
                          value={periodMonths}
                          onChange={(e) => setPeriodMonths(e.target.value)}
                          required
                          min={minPeriod}
                          max={maxPeriod}
                          placeholder={String(minPeriod)}
                        />
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setPeriodMonths(stepNumber(periodMonths, 1, minPeriod, maxPeriod))
                          }
                        >
                          +
                        </button>
                      </span>
                    </div>
                    <div className="field-label">
                      <span>{t("texts.partner_bonus_days")}</span>
                      <select
                        aria-label={t("texts.partner_bonus_days")}
                        value={bonusType}
                        onChange={(e) => {
                          setBonusType(e.target.value);
                          setBonusValue("");
                        }}
                        className="form-input"
                      >
                        <option value="days">{t("texts.bonus_days")}</option>
                        <option value="trust">{t("texts.trust_score")}</option>
                      </select>
                    </div>
                    <div className="field-label">
                      <span>
                        {t("texts.partner_trust_placeholder", { min: bonusMin, max: bonusMax })}
                      </span>
                      <span className="number-input-wrapper">
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setBonusValue(stepNumber(bonusValue, -1, bonusMin, bonusMax))
                          }
                        >
                          −
                        </button>
                        <input
                          type="number"
                          aria-label={t("texts.partner_trust_placeholder", {
                            min: bonusMin,
                            max: bonusMax,
                          })}
                          value={bonusValue}
                          onChange={(e) => setBonusValue(e.target.value)}
                          required
                          min={bonusMin}
                          max={bonusMax}
                          placeholder={String(bonusMin)}
                        />
                        <button
                          type="button"
                          className="number-btn"
                          onClick={() =>
                            setBonusValue(stepNumber(bonusValue, 1, bonusMin, bonusMax))
                          }
                        >
                          +
                        </button>
                      </span>
                    </div>
                    <div className="field-label form-grid-wide">
                      <span>{t("texts.partner_socials")}</span>
                      <input
                        type="text"
                        aria-label={t("texts.partner_apply_socials_placeholder")}
                        value={socials}
                        onChange={(e) => setSocials(e.target.value)}
                        placeholder={t("texts.partner_apply_socials_placeholder")}
                        className="form-input"
                        required
                      />
                    </div>
                    <div className="field-label form-grid-wide">
                      <span>{t("texts.co_owner_nickname")}</span>
                      <input
                        type="text"
                        aria-label={t("texts.co_owner_nickname")}
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        placeholder={t("texts.co_owner_nickname")}
                        className="form-input"
                        required
                        pattern="[a-zA-Z0-9_]+"
                      />
                    </div>
                    {!telegramLinked && (
                      <div className="error-message form-grid-wide" style={{ margin: 0 }}>
                        {t("texts.partner_requires_telegram")}{" "}
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => router.push("/settings")}
                        >
                          {t("buttons.link_telegram")}
                        </button>
                      </div>
                    )}
                    {messageBlock}
                    <button
                      type="submit"
                      className="button form-grid-wide"
                      disabled={submitting || !telegramLinked}
                    >
                      {submitting ? t("buttons.waiting") : t("buttons.partner_apply_submit")}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  const refLinkHref = profile?.ref_link ? safeHref(profile.ref_link, "") : "";

  return (
    <>
      <Header currentPage="/partner" />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.partner_dashboard")}</h1>
              <p className="profile-username">{t("texts.partner_dashboard_subtitle")}</p>
            </div>
          </div>

          {profile ? (
            <div className="pinned-section fade-in">
              <h2>{t("texts.partner_program")}</h2>
              <div className="pinned-content">
                <div style={{ marginTop: "16px" }}>
                  <div className="dashboard-row">
                    <span className="text-secondary">{t("texts.web_login")}</span>
                    <span>{profile.ref_link_code}</span>
                  </div>
                  <div className="dashboard-row">
                    <span className="text-secondary">{t("texts.status")}</span>
                    <span
                      style={{
                        color: profile.status === "active" ? "var(--success)" : "var(--warning)",
                      }}
                    >
                      {profile.status === "active" ? t("texts.status_active") : t("texts.pending")}
                    </span>
                  </div>
                  <div className="dashboard-row">
                    <span className="text-secondary">{t("texts.referral_link")}</span>
                    {refLinkHref ? (
                      <a
                        className="referral-link"
                        href={refLinkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${profile.ref_link} - ${t("texts.opens_in_new_tab")}`}
                        title={t("texts.opens_in_new_tab")}
                      >
                        {profile.ref_link}
                      </a>
                    ) : (
                      <span style={{ color: "var(--text-secondary)" }}>
                        {profile.ref_link_code || t("texts.not_specified")}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {stats ? (
            <div className="pinned-section fade-in delay-1">
              <h2>{t("texts.stats")}</h2>
              <div className="pinned-content">
                <StatGrid
                  cards={[
                    {
                      label: t("texts.total_refs"),
                      value: stats.total_refs,
                      color: "var(--accent)",
                    },
                    {
                      label: t("texts.paid_refs"),
                      value: stats.paid_refs,
                      color: "var(--success)",
                    },
                    {
                      label: t("texts.total_earned"),
                      value: stats.commission_total
                        ? String(stats.commission_total) + " " + t("texts.currency_rub")
                        : "",
                      color: "var(--warning)",
                    },
                  ]}
                />
              </div>
            </div>
          ) : null}

          <PaymentCards payments={paymentCards} />

          <div className="pinned-section fade-in delay-2">
            <h2>{t("texts.actions")}</h2>
            <div className="pinned-content">
              <p className="text-secondary" style={{ marginTop: "16px", fontSize: "14px" }}>
                {t("texts.partner_renew_free_info")}
              </p>
              {isPartner ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void handleWithdraw();
                  }}
                  className="form-grid"
                  style={{ marginTop: "16px" }}
                >
                  <div className="field-label form-grid-wide">
                    <strong>{t("buttons.withdraw")}</strong>
                  </div>
                  <div className="field-label">
                    <span>{`${t("texts.amount")} (${t("texts.currency_rub")})`}</span>
                    <input
                      type="number"
                      aria-label={`${t("texts.amount")} (${t("texts.currency_rub")})`}
                      placeholder={t("texts.amount")}
                      className="form-input"
                      value={withdrawAmount}
                      onChange={(event) => setWithdrawAmount(event.target.value)}
                      min="1"
                      step="1"
                      required
                    />
                  </div>
                  <div className="field-label">
                    <span>{t("texts.partner_withdraw_fio")}</span>
                    <input
                      type="text"
                      aria-label={t("texts.partner_withdraw_fio")}
                      placeholder={t("texts.partner_withdraw_fio")}
                      className="form-input"
                      value={withdrawFio}
                      onChange={(event) => setWithdrawFio(event.target.value)}
                      maxLength={128}
                      required
                    />
                  </div>
                  <div className="field-label">
                    <span>{t("texts.partner_withdraw_phone")}</span>
                    <input
                      type="text"
                      aria-label={t("texts.partner_withdraw_phone")}
                      placeholder={t("texts.partner_withdraw_phone")}
                      className="form-input"
                      value={withdrawPhone}
                      onChange={(event) => setWithdrawPhone(event.target.value)}
                      maxLength={32}
                      required
                    />
                  </div>
                  <div className="field-label">
                    <span>{t("texts.partner_withdraw_bank")}</span>
                    <input
                      type="text"
                      aria-label={t("texts.partner_withdraw_bank")}
                      placeholder={t("texts.partner_withdraw_bank")}
                      className="form-input"
                      value={withdrawBank}
                      onChange={(event) => setWithdrawBank(event.target.value)}
                      maxLength={128}
                      required
                    />
                  </div>
                  <button type="submit" className="button form-grid-wide" disabled={withdrawing}>
                    {withdrawing ? t("buttons.waiting") : t("buttons.withdraw")}
                  </button>
                </form>
              ) : null}
              <div className="form-actions">
                <div className="field-label">
                  <span>{t("texts.partner_period_label", { min: minPeriod, max: maxPeriod })}</span>
                  <span className="number-input-wrapper">
                    <button
                      type="button"
                      className="number-btn"
                      onClick={() =>
                        setPeriodMonths(stepNumber(periodMonths, -1, minPeriod, maxPeriod))
                      }
                    >
                      −
                    </button>
                    <input
                      type="number"
                      aria-label={t("texts.partner_period_label", {
                        min: minPeriod,
                        max: maxPeriod,
                      })}
                      value={periodMonths}
                      onChange={(e) => setPeriodMonths(e.target.value)}
                      min={minPeriod}
                      max={maxPeriod}
                    />
                    <button
                      type="button"
                      className="number-btn"
                      onClick={() =>
                        setPeriodMonths(stepNumber(periodMonths, 1, minPeriod, maxPeriod))
                      }
                    >
                      +
                    </button>
                  </span>
                </div>
                <button
                  className="button"
                  disabled={!telegramLinked || renewing}
                  onClick={handleRenew}
                >
                  {t("buttons.partner_renew")}
                </button>
                {!telegramLinked && (
                  <div className="error-message" style={{ margin: 0 }}>
                    {t("texts.partner_requires_telegram")}{" "}
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => router.push("/settings")}
                    >
                      {t("buttons.link_telegram")}
                    </button>
                  </div>
                )}
                {messageBlock}
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
