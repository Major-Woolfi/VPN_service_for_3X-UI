"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import UserMenu from "./UserMenu";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNavigation } from "@/lib/navigation";

export default function Header({ currentPage = "" }: { currentPage?: string }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const { t } = useLanguage();
  const { publiclinks, authorizedlinks, adminlinks, contactlinks } = useNavigation();
  const logoRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (menuOpen) {
      closeRef.current?.focus({ preventScroll: true });
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      logoRef.current?.focus({ preventScroll: true });
    }
  }, [menuOpen]);

  useEffect(() => {
    const handler = () => {
      router.refresh();
    };
    window.addEventListener("vpn-languagechange", handler);
    return () => window.removeEventListener("vpn-languagechange", handler);
  }, [router]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <header className="github-nav">
        <div className="nav-left">
          <button
            ref={logoRef}
            id="nav-logo"
            className="nav-logo"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="site-navigation"
            aria-label={t(menuOpen ? "texts.nav_close_menu" : "texts.nav_open_menu")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="hamburger" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
        <nav className="nav-middle" aria-label={t("texts.nav_main_navigation")}>
          {publiclinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-link ${currentPage === link.href ? "nav-link-active" : ""}`}
              aria-current={currentPage === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
          {process.env.NEXT_PUBLIC_PLAVER_CHECKING === "true" && (
            <span className="nav-link">PlaVER</span>
          )}
        </nav>
        <div className="nav-right">
          <UserMenu />
        </div>
      </header>

      <aside
        ref={asideRef}
        id="site-navigation"
        className={`side-nav ${menuOpen ? "open" : ""}`}
        aria-label={t("texts.nav_main_navigation")}
        inert={!menuOpen}
        onKeyDown={(event) => {
          if (event.key !== "Tab" || !asideRef.current) return;
          const focusable = Array.from(
            asideRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]"),
          );
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="side-nav-header">
          <strong>{process.env.NEXT_PUBLIC_VPN_NAME || t("texts.vpn_service")}</strong>
          <button
            ref={closeRef}
            type="button"
            className="side-nav-close"
            onClick={() => setMenuOpen(false)}
            aria-label={t("texts.nav_close_menu")}
          >
            ×
          </button>
        </div>
        <ul>
          <li className="nav-section-header">{t("texts.public_section")}</li>
          {publiclinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className={currentPage === link.href ? "nav-link-active" : ""}
                aria-current={currentPage === link.href ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            </li>
          ))}
          <li className="nav-divider" aria-hidden="true" />
          <li className="nav-section-header">{t("texts.authorized_section")}</li>
          {authorizedlinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className={currentPage === link.href ? "nav-link-active" : ""}
                aria-current={currentPage === link.href ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            </li>
          ))}
          <li className="nav-divider" aria-hidden="true" />
          {adminlinks.length > 0 && (
            <>
              <li className="nav-section-header">{t("texts.admin_section")}</li>
              {adminlinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={currentPage === link.href ? "nav-link-active" : ""}
                    aria-current={currentPage === link.href ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li className="nav-divider" aria-hidden="true" />
            </>
          )}
          {contactlinks.length > 0 && (
            <>
              <li className="nav-section-header">{t("texts.contact_section")}</li>
              {contactlinks.map((social) => (
                <li key={social.href}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${social.label} - ${t("texts.opens_in_new_tab")}`}
                    onClick={() => setMenuOpen(false)}
                  >
                    {social.label}
                  </a>
                </li>
              ))}
            </>
          )}
        </ul>
      </aside>

      <button
        id="nav-overlay"
        type="button"
        className={`overlay ${menuOpen ? "open" : ""}`}
        aria-label={t("texts.nav_close_menu")}
        inert={!menuOpen}
        onClick={() => setMenuOpen(false)}
      />
    </>
  );
}
