"use client";

export const dynamic = "force-dynamic";

import Header from "@/components/Header";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { registerUser } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { safeNextPath } from "@/lib/safe-next";
import { useLanguage } from "@/contexts/LanguageContext";
import { Constants, Routes } from "@/lib/constants";

export default function RegisterPage() {
  const { t } = useLanguage();
  const [web_login, setWebLogin] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [Error, setError] = useState("");
  const searchParams = useSearchParams();
  const refCode = searchParams?.get("ref") || "";

  const handlePasswordRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const login = web_login.trim();
    if (!login) {
      setError(t("texts.api_web_login_and_password_required"));
      return;
    }
    if (/[<>"'&]/.test(login)) {
      setError(t("texts.web_login_invalid_chars"));
      return;
    }
    if (login.length < 3) {
      setError(t("texts.web_login_too_short"));
      return;
    }
    if (password.length < 10) {
      setError(t("texts.password_too_short"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("texts.passwords_mismatch"));
      return;
    }

    setLoading(true);
    try {
      await registerUser({
        web_login: login,
        password,
        ref_code: refCode || undefined,
      });
      window.location.replace(
        safeNextPath(searchParams?.get(Constants.NEXT_QUERY) ?? null, Routes.SETTINGS),
      );
    } catch (err) {
      setError(getErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <>
      <Header currentPage={Routes.REGISTER} />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.register_title")}</h1>
              <p className="profile-username">{t("texts.register_subtitle")}</p>
            </div>
          </div>

          <div className="pinned-section fade-in">
            <div className="pinned-content">
              <div className="flex flex-col gap-4 mt-5">
                {Error && (
                  <div className="error-message" role="alert" aria-live="assertive">
                    {Error}
                  </div>
                )}

                <form onSubmit={handlePasswordRegister} className="flex flex-col gap-3" noValidate>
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
                    autoComplete="new-password"
                    required
                  />
                  <input
                    type="password"
                    aria-label={t("texts.confirm_password")}
                    placeholder={t("texts.confirm_password")}
                    className="faq-search-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button type="submit" className="button w-full" disabled={loading}>
                    {loading ? t("buttons.waiting") : t("buttons.register")}
                  </button>
                </form>

                <p className="text-center text-secondary text-sm">
                  {t("texts.have_account")}{" "}
                  <Link href={Routes.LOGIN} className="font-semibold">
                    {t("buttons.login")}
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
