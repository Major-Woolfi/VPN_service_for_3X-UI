"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { StatGrid } from "@/components/StatGrid";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  getCoOwnerPayments,
  getCoOwnerProfile,
  getCoOwnerStats,
  rotateCoOwnerLink,
} from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { formatLocalizedDate, formatPercent } from "@/lib/i18n";
import { safeHref } from "@/lib/safe-next";
import type {
  CoOwnerPaymentsResponse,
  CoOwnerProfileResponse,
  CoOwnerStatsResponse,
} from "@/lib/types";

const STATUS_KEYS: Record<string, string> = {
  accepted: "texts.status_active",
  active: "texts.status_active",
  pending: "texts.pending",
  processing: "texts.processing",
};

const METHOD_KEYS: Record<string, string> = {
  platega_sbp: "buttons.platega_sbp",
  p2p: "texts.p2p",
  yoomoney: "texts.yoomoney",
  test: "texts.test_subscription",
  manual: "texts.p2p",
};

function renderProfileLink(
  value: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): ReactNode {
  const href = safeHref(value, "");
  if (!href) return value;
  const notice = t("texts.opens_in_new_tab");
  return (
    <a
      className="referral-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${value} - ${notice}`}
      title={notice}
    >
      {value}
    </a>
  );
}

export default function CoOwnerStatsPage() {
  const { user, loading: authLoading } = useAuth();
  const { t, lang } = useLanguage();
  const router = useRouter();

  const [profile, setProfile] = useState<CoOwnerProfileResponse | null>(null);
  const [stats, setStats] = useState<CoOwnerStatsResponse | null>(null);
  const [payments, setPayments] = useState<CoOwnerPaymentsResponse | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [rotating, setRotating] = useState(false);
  const rotateRequestRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user?.user_id) {
      router.replace("/login?next=/co-owners/stats");
      return;
    }
    if (!user.is_coowner) {
      router.replace("/profile");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [p, s, pay] = await Promise.all([
          getCoOwnerProfile(),
          getCoOwnerStats(),
          getCoOwnerPayments(),
        ]);
        if (!cancelled) {
          setProfile(p);
          setStats(s);
          setPayments(pay);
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
  }, [authLoading, router, user?.is_coowner, user?.user_id]);

  const handleRotate = async () => {
    if (rotateRequestRef.current) return;
    if (!window.confirm(t("texts.co_owner_link_rotate_confirm"))) return;
    rotateRequestRef.current = true;
    setRotating(true);
    setMessage("");
    try {
      const link = await rotateCoOwnerLink();
      setProfile((current) => (current ? { ...current, ...link } : current));
      setMessage(t("texts.co_owner_link_rotated"));
      setIsError(false);
    } catch (err) {
      setMessage(getErrorMessage(err));
      setIsError(true);
    } finally {
      rotateRequestRef.current = false;
      setRotating(false);
    }
  };

  const infoRow = (label: string, value: ReactNode) => (
    <div className="dashboard-row">
      <span className="text-secondary">{label}</span>
      <span>{value}</span>
    </div>
  );

  return (
    <>
      <Header currentPage="/co-owners/stats" />
      <main>
        <div className="profile co-owners-page">
          <div className="profile-header co-owners-header">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.stats")}</h1>
              <p className="profile-username">{t("texts.co_owner_stats_subtitle")}</p>
            </div>
          </div>

          {message ? (
            <div
              className={isError ? "error-message" : "success-message"}
              role={isError ? "alert" : "status"}
              aria-live={isError ? "assertive" : "polite"}
            >
              {message}
            </div>
          ) : null}

          <section className="co-owners-card fade-in">
            <p className="info-block">{t("texts.co_owner_stats_explanation")}</p>
          </section>

          {profile ? (
            <section className="co-owners-card fade-in delay-1">
              <div className="co-owners-card-header">
                <h2>{t("texts.co_owner_profile")}</h2>
              </div>
              <div className="co-owner-info-grid">
                <div>
                  {infoRow(t("texts.co_owner_nickname"), profile.nickname)}
                  {infoRow(t("texts.co_owner_telegram_id"), profile.telegram_id)}
                  {infoRow(t("texts.co_owner_ref_code"), profile.ref_code)}
                  {infoRow(
                    t("texts.co_owner_telegram_link"),
                    profile.telegram_link
                      ? renderProfileLink(profile.telegram_link, t)
                      : t("texts.not_specified"),
                  )}
                  {infoRow(
                    t("texts.co_owner_web_link"),
                    profile.web_link
                      ? renderProfileLink(profile.web_link, t)
                      : t("texts.not_specified"),
                  )}
                  {infoRow(
                    t("texts.subscription"),
                    `${profile.subscription_id || "-"} / ${profile.vpn_url || "-"}`,
                  )}
                  {infoRow(
                    t("texts.co_owner_expiry"),
                    profile.expiry
                      ? formatLocalizedDate(profile.expiry, lang)
                      : t("texts.not_specified"),
                  )}
                  {infoRow(
                    t("texts.co_owner_commission_percent"),
                    formatPercent(profile.commission_percent, lang),
                  )}
                </div>
                <div className="csv-panel-actions">
                  <button
                    type="button"
                    className="csv-btn"
                    onClick={handleRotate}
                    disabled={rotating}
                    aria-busy={rotating}
                  >
                    {rotating ? t("buttons.rotating_link") : t("buttons.rotate_link")}
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          {stats ? (
            <>
              <section className="co-owners-card fade-in delay-2">
                <div className="co-owners-card-header">
                  <h2>{t("texts.co_owner_stats_tree")}</h2>
                </div>
                <StatGrid
                  cards={[
                    {
                      label: t("texts.co_owner_invited"),
                      value: stats.total_invited,
                      color: "var(--accent)",
                    },
                    {
                      label: t("texts.co_owner_paid_users"),
                      value: stats.paid_users,
                      color: "var(--warning)",
                    },
                    {
                      label: t("texts.co_owner_max_depth"),
                      value: stats.max_depth,
                      color: "var(--text-primary)",
                    },
                    {
                      label: t("texts.co_owner_newest_join"),
                      value: stats.newest_join_date
                        ? formatLocalizedDate(stats.newest_join_date, lang)
                        : t("texts.not_specified"),
                      color: "var(--text-secondary)",
                    },
                  ]}
                />
              </section>

              <section className="co-owners-card fade-in delay-3">
                <div className="co-owners-card-header">
                  <h2>{t("texts.co_owner_stats_money")}</h2>
                </div>
                <StatGrid
                  cards={[
                    {
                      label: t("texts.co_owner_revenue"),
                      value: `${stats.revenue} ${t("texts.currency_rub")}`,
                      color: "var(--accent)",
                    },
                    {
                      label: t("texts.co_owner_commission"),
                      value: `${stats.commission} ${t("texts.currency_rub")}`,
                      color: "var(--success)",
                    },
                    {
                      label: t("texts.co_owner_commission_percent"),
                      value: formatPercent(stats.commission_percent, lang),
                      color: "var(--warning)",
                    },
                  ]}
                />
              </section>

              <section className="co-owners-card fade-in delay-4">
                <div className="co-owners-card-header">
                  <h2>{t("texts.co_owner_stats_activity")}</h2>
                </div>
                <StatGrid
                  cards={[
                    {
                      label: t("texts.active_subs"),
                      value: stats.active_subscriptions,
                      color: "var(--success)",
                    },
                    {
                      label: t("texts.traffic"),
                      value: t("texts.traffic_gb", { value: stats.traffic_gb }),
                      color: "var(--accent)",
                    },
                  ]}
                />
              </section>
            </>
          ) : null}

          <section className="co-owners-card fade-in delay-4">
            <div className="co-owners-card-header">
              <h2>{t("texts.payments")}</h2>
            </div>
            <div className="data-table-wrap co-owners-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("texts.payment_id_label")}</th>
                    <th>{t("texts.user_id")}</th>
                    <th>{t("texts.amount")}</th>
                    <th>{t("texts.co_owner_commission")}</th>
                    <th>{t("texts.status")}</th>
                    <th>{t("texts.co_owner_method")}</th>
                    <th>{t("texts.co_owner_date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(Array.isArray(payments?.payments) ? payments.payments : []).map((item) => (
                    <tr key={item.payment_id}>
                      <td data-label={t("texts.payment_id_label")}>{item.payment_id}</td>
                      <td className="data-num" data-label={t("texts.user_id")}>
                        {item.uid}
                      </td>
                      <td className="data-num" data-label={t("texts.amount")}>
                        {item.amount} {t("texts.currency_rub")}
                      </td>
                      <td className="data-num" data-label={t("texts.co_owner_commission")}>
                        {item.commission} {t("texts.currency_rub")}
                      </td>
                      <td data-label={t("texts.status")}>
                        {STATUS_KEYS[item.status]
                          ? t(STATUS_KEYS[item.status])
                          : t("texts.not_specified")}
                      </td>
                      <td data-label={t("texts.co_owner_method")}>
                        {METHOD_KEYS[item.method] ? t(METHOD_KEYS[item.method]) : item.method}
                      </td>
                      <td data-label={t("texts.co_owner_date")}>
                        {formatLocalizedDate(item.timestamp, lang)}
                      </td>
                    </tr>
                  ))}
                  {(Array.isArray(payments?.payments) ? payments.payments.length : 0) === 0 && (
                    <tr>
                      <td colSpan={7} className="co-owners-empty">
                        {t("texts.no_data")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
