"use client";

import { useEffect } from "react";

import { Constants } from "@/lib/constants";

const THEME_KEY = Constants.THEME_COOKIE;
const THEME_COLORS = {
  dark: Constants.THEME_COLOR_DARK,
  light: Constants.THEME_COLOR_LIGHT,
};

type Theme = keyof typeof THEME_COLORS;

function readThemeCookie(): Theme | null {
  try {
    const entry = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${THEME_KEY}=`));
    const value = entry?.slice(THEME_KEY.length + 1);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

function resolveTheme(): Theme {
  const fromCookie = readThemeCookie();
  if (fromCookie) return fromCookie;

  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {}

  try {
    if (window.matchMedia?.("(prefers-color-scheme: light)").matches) return "light";
  } catch {}
  return "dark";
}

function updateThemeMeta(theme: Theme): void {
  document.documentElement.style.colorScheme = theme;
  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.content = THEME_COLORS[theme];
  const colorSchemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (colorSchemeMeta) colorSchemeMeta.content = theme;
}

function writeThemeCookie(theme: Theme): void {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${THEME_KEY}=${theme}; path=/; max-age=31536000; samesite=lax${secure}`;
}

export default function ThemeInit() {
  useEffect(() => {
    try {
      const theme = resolveTheme();
      document.documentElement.classList.remove("theme-dark", "theme-light");
      document.documentElement.classList.add(`theme-${theme}`);
      updateThemeMeta(theme);
      writeThemeCookie(theme);
    } catch {
      document.documentElement.classList.add("theme-dark");
      updateThemeMeta("dark");
    }

    if (typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver(() => {
      const theme = document.documentElement.classList.contains("theme-light") ? "light" : "dark";
      updateThemeMeta(theme);
      writeThemeCookie(theme);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return null;
}
