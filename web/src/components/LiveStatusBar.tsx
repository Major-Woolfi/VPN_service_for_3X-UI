"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError, HEALTH_POLL_INTERVAL_MS, getHealth } from "@/lib/api";

type Health = { status: string; version: string } | null;

const BAR_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "8px",
  padding: "6px 12px",
  background: "var(--bg-tertiary)",
  border: "1px solid var(--border-color)",
  borderRadius: "var(--radius-sm)",
  fontSize: "12px",
  color: "var(--text-secondary)",
  minHeight: "30px",
  minWidth: "220px",
};

const SKELETON_BLOCK_STYLE: CSSProperties = {
  height: "12px",
  borderRadius: "4px",
  background: "var(--border-color)",
};

export default function LiveStatusBar() {
  const [health, setHealth] = useState<Health>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const { t, lang } = useLanguage();

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (typeof document !== "undefined" && document.hidden) return;

      try {
        const data = await getHealth();
        if (!cancelled) {
          setHealth(data);
          setOnline(true);
          setLastUpdate(new Date());
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 429) return;
        setOnline((prev) => (prev === true ? prev : false));
      }
    };

    const schedule = () =>
      window.setTimeout(() => {
        void check().finally(() => {
          if (!cancelled) timer = schedule();
        });
      }, HEALTH_POLL_INTERVAL_MS);
    let timer = 0;
    void check().finally(() => {
      if (!cancelled) timer = schedule();
    });

    const onVisibilityChange = () => {
      if (!document.hidden) {
        void check();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (online === null) {
    return (
      <div style={BAR_STYLE} role="status" aria-label={t("texts.loading")}>
        <span
          aria-hidden="true"
          style={{ ...SKELETON_BLOCK_STYLE, width: "8px", height: "8px", borderRadius: "50%" }}
        />
        <span aria-hidden="true" style={{ ...SKELETON_BLOCK_STYLE, width: "72px" }} />
        <span aria-hidden="true" style={{ ...SKELETON_BLOCK_STYLE, width: "36px" }} />
        <span aria-hidden="true" style={{ ...SKELETON_BLOCK_STYLE, width: "56px" }} />
      </div>
    );
  }

  return (
    <div style={BAR_STYLE}>
      <span
        style={{
          width: "8px",
          height: "8px",
          borderRadius: "50%",
          background: online ? "var(--success)" : "var(--danger)",
          boxShadow: online ? "0 0 6px var(--success)" : "0 0 6px var(--danger)",
          animation: online ? "pulse 2s infinite" : "none",
        }}
      />
      <span>{online ? t("texts.api_online") : t("texts.api_offline")}</span>
      {health?.version && <span style={{ color: "var(--text-muted)" }}>v{health.version}</span>}
      {(lastUpdate || online !== null) && (
        <span style={{ color: "var(--text-muted)" }}>
          ·{" "}
          {(now || lastUpdate || new Date()).toLocaleTimeString(lang, {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </span>
      )}
    </div>
  );
}
