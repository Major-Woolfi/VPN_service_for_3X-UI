"use client";

import Header from "@/components/Header";
import { useState, useEffect } from "react";
import { getAdminHealth } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import type { AdminHealthResponse } from "@/lib/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useAdminAuth } from "@/app/hooks/useAdminAuth";
import NodeStatus from "@/components/NodeStatus";
import { StatGrid } from "@/components/StatGrid";

export default function AdminHealthPage() {
  const [health, setHealth] = useState<AdminHealthResponse | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [Error, setError] = useState("");
  const { authLoading, isAuthed } = useAdminAuth("health");
  const { t } = useLanguage();
  const { features } = useFeatures();
  const loading = authLoading || !isAuthed || dataLoading;

  useEffect(() => {
    if (authLoading || !isAuthed) return;
    let cancelled = false;

    (async () => {
      try {
        const data = await getAdminHealth();
        if (!cancelled) setHealth(data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthed]);

  if (loading) {
    return (
      <>
        <Header currentPage="/admin/health" />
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

  if (Error) {
    return (
      <>
        <Header currentPage="/admin/health" />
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

  if (!health) {
    return (
      <>
        <Header currentPage="/admin/health" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.error")}</h1>
                <p style={{ color: "var(--text-secondary)" }}>{t("texts.unexpected_error")}</p>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header currentPage="/admin/health" />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.admin_panel")}</h1>
              <p className="profile-username">{t("texts.system_health")}</p>
            </div>
          </div>

          <div className="pinned-section fade-in">
            <h2>{t("texts.all_users")}</h2>
            <div className="pinned-content">
              <StatGrid
                cards={[
                  {
                    label: t("texts.all_users"),
                    value: health?.users?.total || 0,
                    color: "var(--accent)",
                  },
                  {
                    label: t("texts.active_subs"),
                    value: health?.users?.active_subscriptions || 0,
                    color: "var(--success)",
                  },
                  {
                    label: t("texts.banned"),
                    value: health?.users?.banned || 0,
                    color: "var(--warning)",
                  },
                  {
                    label: t("texts.partners"),
                    value: health?.users?.partners || 0,
                    color: "var(--text-primary)",
                  },
                ]}
              />
            </div>
          </div>

          <div className="pinned-section fade-in delay-1">
            <h2>{t("texts.payments")}</h2>
            <div className="pinned-content">
              <StatGrid
                cards={[
                  {
                    label: t("texts.pending"),
                    value: health?.payments?.pending || 0,
                    color: "var(--warning)",
                  },
                  {
                    label: t("texts.processing"),
                    value: health?.payments?.processing || 0,
                    color: "var(--accent)",
                  },
                ]}
              />
            </div>
          </div>

          {Boolean(features?.features?.partner) && (
            <div className="pinned-section fade-in delay-2">
              <h2>{t("texts.partner_ops")}</h2>
              <div className="pinned-content">
                <StatGrid
                  cards={[
                    {
                      label: t("texts.pending"),
                      value: health?.partner_operations?.pending || 0,
                      color: "var(--warning)",
                    },
                  ]}
                />
              </div>
            </div>
          )}

          <div className="pinned-section fade-in delay-3">
            <h2>{t("texts.tech_mode")}</h2>
            <div className="pinned-content">
              <div style={{ marginTop: "16px" }}>
                <div
                  style={{
                    padding: "16px",
                    background: health?.tech_work_mode ? "rgba(255,0,0,0.1)" : "rgba(0,255,0,0.1)",
                    border: `1px solid ${
                      health?.tech_work_mode ? "var(--danger)" : "var(--success)"
                    }`,
                    borderRadius: "var(--radius-sm)",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: "600",
                      color: health?.tech_work_mode ? "var(--danger)" : "var(--success)",
                    }}
                  >
                    {health?.tech_work_mode ? t("texts.tech_work") : t("texts.working_normally")}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pinned-section fade-in delay-4">
            <h2>{t("texts.nodes")}</h2>
            <div className="pinned-content">
              <div style={{ marginTop: "16px" }}>
                <NodeStatus admin />
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
