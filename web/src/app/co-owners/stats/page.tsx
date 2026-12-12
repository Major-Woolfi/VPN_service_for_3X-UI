"use client";

import Header from "@/components/Header";
import { StatGrid } from "@/components/StatGrid";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getCoOwnerStats } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { useLanguage } from "@/contexts/LanguageContext";
import type { CoOwnerStatsResponse } from "@/lib/types";
import { useRouter } from "next/navigation";

export default function CoOwnersStatsPage() {
  const { loading: authLoading, user } = useAuth();
  const router = useRouter();
  const { t, lang } = useLanguage();

  const [stats, setStats] = useState<CoOwnerStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [Error, setError] = useState("");

  const isCoOwner = Boolean(user?.is_coowner);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/co-owners/stats");
      return;
    }
    if (!isCoOwner) {
      router.replace("/profile");
    }
  }, [authLoading, isCoOwner, router, user]);

  useEffect(() => {
    if (authLoading || !isCoOwner) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await getCoOwnerStats();
        if (!cancelled) setStats(data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isCoOwner]);

  if (authLoading || loading || !user) {
    return (
      <>
        <Header currentPage="/co-owners/stats" />
        <main>
          <div className="profile">
            <div className="pinned-section">
              <p>{t("texts.loading")}</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (Error) {
    return (
      <>
        <Header currentPage="/co-owners/stats" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.error")}</h1>
                <p style={{ color: "var(--danger)" }}>{Error}</p>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  const newestJoin = stats?.newest_join_date
    ? new Date(stats.newest_join_date).toLocaleDateString(lang)
    : "-";

  return (
    <>
      <Header currentPage="/co-owners/stats" />
      <main>
        <div className="profile co-owners-page">
          <div className="profile-header no-avatar co-owners-header">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.co_owners_title")}</h1>
              <p className="profile-username">{t("texts.co_owner_stats_subtitle")}</p>
            </div>
          </div>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_stats_tree")}</h2>
            </div>
            <StatGrid
              cards={[
                {
                  value: stats?.total_invited ?? 0,
                  label: t("texts.co_owner_invited"),
                  color: "var(--accent)",
                },
                {
                  value: stats?.active_subscriptions ?? 0,
                  label: t("texts.active_subs"),
                  color: "var(--success)",
                },
                {
                  value: stats?.paid_users ?? 0,
                  label: t("texts.co_owner_paid_users"),
                  color: "var(--success)",
                },
                {
                  value: stats?.max_depth ?? 0,
                  label: t("texts.co_owner_max_depth"),
                  color: "var(--text-secondary)",
                },
              ]}
            />
          </section>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_stats_money")}</h2>
            </div>
            <StatGrid
              cards={[
                {
                  value: `${stats?.revenue ?? 0} ${t("texts.currency_rub")}`,
                  label: t("texts.co_owner_revenue"),
                  color: "var(--warning)",
                },
                {
                  value: `${stats?.commission ?? 0} ${t("texts.currency_rub")}`,
                  label: t("texts.co_owner_commission"),
                  color: "var(--accent)",
                },
                {
                  value: `${stats?.commission_percent ?? 0}%`,
                  label: t("texts.co_owner_commission_percent"),
                  color: "var(--text-secondary)",
                },
              ]}
            />
          </section>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_stats_activity")}</h2>
            </div>
            <StatGrid
              cards={[
                {
                  value: t("texts.traffic_gb", { value: stats?.traffic_gb ?? 0 }),
                  label: t("texts.traffic"),
                  color: "var(--accent)",
                },
                {
                  value: newestJoin,
                  label: t("texts.co_owner_newest_join"),
                  color: "var(--text-secondary)",
                },
              ]}
            />
            <div className="info-block">{t("texts.co_owner_stats_explanation")}</div>
          </section>
        </div>
      </main>
    </>
  );
}
