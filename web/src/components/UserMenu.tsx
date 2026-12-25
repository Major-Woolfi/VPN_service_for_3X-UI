"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNavigation } from "@/lib/navigation";
import { useFeatures } from "@/contexts/FeaturesContext";
import { getAvailableLanguages, getLanguageDisplayName, setCurrentLang } from "@/lib/i18n";
import { changeLanguage } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";

function LanguageSwitcher() {
  const { user, setUser } = useAuth();
  const [langOpen, setLangOpen] = useState(false);
  const [changingLang, setChangingLang] = useState(false);
  const { lang, t } = useLanguage();
  const [error, setError] = useState("");
  const router = useRouter();
  const handleSelect = async (code: string) => {
    if (changingLang || code === lang) return;
    setLangOpen(false);
    setError("");
    if (!user) {
      setCurrentLang(code);
      router.refresh();
      return;
    }
    setChangingLang(true);
    try {
      await changeLanguage(code);
      setCurrentLang(code);
      setUser((prev) => (prev ? { ...prev, language: code } : prev));
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err) || t("texts.unexpected_error"));
    } finally {
      setChangingLang(false);
    }
  };

  return (
    <div className={`user-menu-language ${langOpen ? "open" : ""}`}>
      <button
        type="button"
        className="user-menu-link user-menu-lang-trigger"
        role="menuitem"
        aria-expanded={langOpen}
        onClick={() => setLangOpen((v) => !v)}
      >
        {getLanguageDisplayName(lang)} ({lang.toUpperCase()})
      </button>
      {error && (
        <div className="error-message" role="alert" style={{ marginTop: "8px" }}>
          {error}
        </div>
      )}
      <div className="user-menu-lang-wrapper">
        <div className="user-menu-lang-collapse">
          <div className="user-menu-lang-inner">
            {getAvailableLanguages().map((code) => (
              <button
                type="button"
                key={code}
                role="menuitem"
                className={`user-menu-link user-menu-lang-btn ${
                  lang === code ? "nav-lang-active" : ""
                }`}
                disabled={changingLang}
                onClick={() => handleSelect(code)}
              >
                {getLanguageDisplayName(code)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function subscribeToHydrated(): () => void {
  return () => {};
}

function getHydratedClientSnapshot(): boolean {
  return true;
}

function getHydratedServerSnapshot(): boolean {
  return false;
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const hydrated = useSyncExternalStore(
    subscribeToHydrated,
    getHydratedClientSnapshot,
    getHydratedServerSnapshot,
  );

  const isDark = hydrated ? theme === "dark" : true;

  return (
    <button
      type="button"
      className="user-menu-link user-menu-action"
      role="menuitem"
      onClick={toggleTheme}
    >
      {isDark ? t("buttons.light_theme") : t("buttons.dark_theme")}
    </button>
  );
}

export default function UserMenu() {
  const { user, logout } = useAuth();
  const { authorizedlinks, adminlinks } = useNavigation();
  const { features } = useFeatures();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const initial = user?.username?.charAt(0).toUpperCase() || "?";

  useEffect(() => {
    if (open) {
      const firstItem = popoverRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
      firstItem?.focus();
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handlePopoverKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = Array.from(
      popoverRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "ArrowDown"
        ? (current + 1) % items.length
        : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  const handleLogout = async () => {
    setOpen(false);
    await logout();
  };

  const partnerEnabled = Boolean(features?.features?.partner);
  const isPartner = Boolean(user?.is_partner && !user?.is_admin) && partnerEnabled;

  return (
    <div ref={menuRef} className="user-menu">
      <button
        ref={triggerRef}
        type="button"
        className="avatar-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={
          user
            ? t("texts.menu_profile_label", {
                username: user.username || user.user_id,
              })
            : t("texts.menu_login_label")
        }
      >
        <span className="avatar-placeholder" aria-hidden="true">
          {initial}
        </span>
        <svg
          className="avatar-caret"
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="M4 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="user-menu-popover"
          role="menu"
          onKeyDown={handlePopoverKeyDown}
        >
          {user ? (
            <>
              <div className="user-menu-summary">
                <strong>{user.username || user.login || t("texts.account")}</strong>
                <span>
                  {t("texts.user_id")}: {user.user_id}
                  {user.telegram_id ? (
                    <span style={{ marginLeft: "12px" }}>
                      {t("texts.telegram_id_label")}: {user.telegram_id}
                    </span>
                  ) : null}
                </span>
              </div>
              {authorizedlinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="user-menu-link"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              <LanguageSwitcher />
              <ThemeToggle />
              {isPartner && (
                <>
                  <div className="user-menu-divider" />
                  <div className="user-menu-section-header">{t("texts.partners")}</div>
                  <Link
                    href="/partner"
                    className="user-menu-link"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                  >
                    {t("buttons.partner")}
                  </Link>
                </>
              )}
              {adminlinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="user-menu-link"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              <button
                type="button"
                className="user-menu-link user-menu-danger"
                role="menuitem"
                onClick={handleLogout}
              >
                {t("buttons.logout")}
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="user-menu-link"
                role="menuitem"
                onClick={() => setOpen(false)}
              >
                {t("buttons.login")}
              </Link>
              <Link
                href="/register"
                className="user-menu-link"
                role="menuitem"
                onClick={() => setOpen(false)}
              >
                {t("buttons.register")}
              </Link>
              <LanguageSwitcher />
              <ThemeToggle />
            </>
          )}
        </div>
      )}
    </div>
  );
}
