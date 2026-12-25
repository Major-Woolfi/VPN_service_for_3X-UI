"use client";

export const dynamic = "force-dynamic";

import Header from "@/components/Header";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  loginUser,
  startTelegramAuth,
  pollTelegramAuth,
  clearStoredUser,
  TELEGRAM_POLL_INTERVAL_MS,
  TELEGRAM_POLL_TIMEOUT_MS,
} from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { safeNextPath } from "@/lib/safe-next";
import { useLanguage } from "@/contexts/LanguageContext";
import { Constants, Routes } from "@/lib/constants";

const POLL_INTERVAL = TELEGRAM_POLL_INTERVAL_MS;
const POLL_TIMEOUT = TELEGRAM_POLL_TIMEOUT_MS;

export default function LoginPage() {
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const [method, setMethod] = useState<"password" | "telegram">("password");
  const [web_login, setWebLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [Error, setError] = useState("");
  const [tgWaiting, setTgWaiting] = useState(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollInFlightRef = useRef(false);

  const reason = searchParams?.get(Constants.LOGIN_REASON_QUERY) || "";
  const nextPath = safeNextPath(searchParams?.get(Constants.NEXT_QUERY) ?? null, Routes.PROFILE);

  const reasonError =
    reason === Constants.SESSION_EXPIRED_REASON
      ? t("texts.session_expired")
      : reason === Constants.BANNED_REASON
        ? t("texts.account_banned")
        : reason === "auth_expired" || reason === "auth_error"
          ? t("texts.auth_error")
          : reason === "auth_timeout"
            ? t("texts.login_timeout")
            : "";
  const shownError = Error || reasonError;

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!new RegExp(`(^|;\\s*)${Constants.CLEAR_CACHE_COOKIE}=1(;|$)`).test(document.cookie))
      return;
    clearStoredUser();
    document.cookie = `${Constants.CLEAR_CACHE_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }, []);

  const finish = useCallback(() => {
    setLoading(false);
    setTgWaiting(false);

    window.location.replace(nextPath);
  }, [nextPath]);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    setTgWaiting(false);
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const startPolling = useCallback(
    (state: string) => {
      stopPolling();
      setTgWaiting(true);
      let elapsed = 0;
      pollIntervalRef.current = setInterval(async () => {
        if (pollInFlightRef.current) return;
        pollInFlightRef.current = true;
        elapsed += POLL_INTERVAL;
        try {
          const res = await pollTelegramAuth(state);
          if (res.status === "completed") {
            stopPolling();
            finish();
            return;
          }
          if (res.status === "timeout" || res.status === "expired") {
            stopPolling();
            setError(t("texts.login_timeout"));
            return;
          }
        } catch (err) {
          stopPolling();
          setError(getErrorMessage(err));
          return;
        } finally {
          pollInFlightRef.current = false;
        }
        if (elapsed >= POLL_TIMEOUT) {
          stopPolling();
          setError(t("texts.login_timeout"));
        }
      }, POLL_INTERVAL);

      pollTimeoutRef.current = setTimeout(() => {
        stopPolling();
        setError(t("texts.login_timeout"));
      }, POLL_TIMEOUT);
    },
    [stopPolling, finish, t],
  );

  const handleTelegramLogin = async () => {
    if (loading || tgWaiting) return;
    setError("");
    setLoading(true);
    try {
      const res = await startTelegramAuth();
      if (!res?.url || !res.state) {
        setError(t("texts.login_error"));
        return;
      }
      if (nextPath !== Routes.PROFILE) {
        try {
          sessionStorage.setItem(`${Constants.AUTH_STATE_KEY_PREFIX}${res.state}`, nextPath);
        } catch {}
      }
      const authWindow = window.open(res.url, "_blank");
      if (!authWindow) {
        setError(t("texts.popup_blocked"));
        return;
      }
      authWindow.opener = null;
      startPolling(res.state);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const login = web_login.trim();
    if (!login || !password) {
      setError(t("texts.api_web_login_and_password_required"));
      return;
    }
    if (/[<>"'&]/.test(login)) {
      setError(t("texts.web_login_invalid_chars"));
      return;
    }
    setLoading(true);
    try {
      await loginUser({ web_login: login, password });
      finish();
    } catch (err) {
      setError(getErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <>
      <Header currentPage={Routes.LOGIN} />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.login_title")}</h1>
              <p className="profile-username">{t("texts.login_subtitle")}</p>
            </div>
          </div>

          <div className="pinned-section fade-in">
            <div className="pinned-content">
              <div className="flex flex-col gap-4 mt-5">
                <div className="auth-method-tabs">
                  <button
                    onClick={() => setMethod("password")}
                    className={`auth-method-btn ${method === "password" ? "active" : ""}`}
                  >
                    {t("buttons.password_login")}
                  </button>
                  <button
                    onClick={() => setMethod("telegram")}
                    className={`auth-method-btn ${method === "telegram" ? "active" : ""}`}
                  >
                    {t("buttons.telegram_login")}
                  </button>
                </div>

                {shownError && (
                  <div className="error-message" role="alert" aria-live="assertive">
                    {shownError}
                  </div>
                )}

                {method === "password" ? (
                  <form onSubmit={handlePasswordLogin} className="flex flex-col gap-3" noValidate>
                    <input
                      type="text"
                      aria-label={t("texts.web_login")}
                      placeholder={t("texts.web_login")}
                      className="faq-search-input"
                      value={web_login}
                      onChange={(e) => setWebLogin(e.target.value)}
                      autoComplete="username"
                      required
                    />
                    <input
                      type="password"
                      aria-label={t("texts.password")}
                      placeholder={t("texts.password")}
                      className="faq-search-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button type="submit" className="button w-full" disabled={loading}>
                      {loading ? t("buttons.waiting") : t("buttons.login")}
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={handleTelegramLogin}
                      className="btn-telegram w-full"
                      disabled={loading || tgWaiting}
                    >
                      <svg width="20" height="20" fill="currentColor" viewBox="0 0 30 30">
                        <path
                          d={
                            "m20.665 3.717-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552" +
                            " 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l" +
                            ".002.001-.314 4.692c.46 0.663-.211.921-.46l2.211-2.15 4.599 3.39" +
                            "7c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8" +
                            "-1.282-1.434z"
                          }
                        />
                      </svg>
                      {t("buttons.telegram_login")}
                    </button>
                    {tgWaiting && (
                      <div className="waiting-indicator">
                        <div className="spinner" />
                        {t("texts.telegram_waiting")}
                      </div>
                    )}
                    <p className="text-center text-secondary text-sm">
                      {t("texts.telegram_login_hint")}
                    </p>
                  </div>
                )}

                <p className="text-center text-secondary text-sm">
                  {t("texts.no_account")}{" "}
                  <Link href={Routes.REGISTER} className="font-semibold">
                    {t("buttons.register")}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
