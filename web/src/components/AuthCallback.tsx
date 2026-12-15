"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { pollTelegramAuth, TELEGRAM_POLL_INTERVAL_MS, TELEGRAM_POLL_TIMEOUT_MS } from "@/lib/api";
import { safeNextPath } from "@/lib/safe-next";
import { Constants, Routes } from "@/lib/constants";

type AuthCallbackStatus = "idle" | "processing" | "error";

export default function AuthCallback() {
  const { t } = useLanguage();

  const searchParams = useSearchParams();
  const state = searchParams?.get("state") || null;
  const [status, setStatus] = useState<AuthCallbackStatus>(state ? "processing" : "idle");
  const processedRef = useRef(false);

  const resolveTarget = useCallback((authState: string | null) => {
    if (typeof window === "undefined") return Routes.PROFILE;

    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get(Constants.NEXT_QUERY), "");
    if (next) return next;

    if (authState) {
      try {
        const key = `${Constants.AUTH_STATE_KEY_PREFIX}${authState}`;
        const saved = safeNextPath(sessionStorage.getItem(key), "");
        if (saved) {
          sessionStorage.removeItem(key);
          return saved;
        }
      } catch {}
    }
    return Routes.PROFILE;
  }, []);

  useEffect(() => {
    if (!state || processedRef.current) return;
    processedRef.current = true;

    let cancelled = false;

    let inFlight = false;
    const controller = new AbortController();
    const timers: {
      interval?: ReturnType<typeof setInterval>;
      timeout?: ReturnType<typeof setTimeout>;
    } = {};
    const stopPolling = () => {
      if (timers.interval !== undefined) clearInterval(timers.interval);
      if (timers.timeout !== undefined) clearTimeout(timers.timeout);
    };
    const fail = (reason: string) => {
      if (cancelled) return;
      stopPolling();
      setStatus("error");
      window.location.replace(`/login?reason=${reason}`);
    };

    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const res = await pollTelegramAuth(state, controller.signal);
        if (cancelled) return;
        if (res.status === "completed") {
          window.location.replace(resolveTarget(state));
        } else if (res.status === "timeout" || res.status === "expired") {
          fail("auth_timeout");
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Telegram auth polling failed", err);
          fail("auth_error");
        }
      } finally {
        inFlight = false;
      }
    };

    void poll();
    timers.interval = setInterval(() => void poll(), TELEGRAM_POLL_INTERVAL_MS);
    timers.timeout = setTimeout(() => fail("auth_timeout"), TELEGRAM_POLL_TIMEOUT_MS);

    return () => {
      cancelled = true;
      controller.abort();
      stopPolling();

      processedRef.current = false;
    };
  }, [resolveTarget, state]);

  if (status === "idle") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg-primary)",
        color: "var(--text-primary)",
        fontSize: "14px",
        zIndex: "var(--z-overlay)",
      }}
    >
      {status === "processing" ? t("texts.authenticating") : t("texts.auth_error")}
    </div>
  );
}
