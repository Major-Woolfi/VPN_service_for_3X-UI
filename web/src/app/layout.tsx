import type { Metadata } from "next";
import { Inter } from "next/font/google";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import ThemeInit from "@/components/ThemeInit";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { FeaturesProvider } from "@/contexts/FeaturesContext";
import { TariffsProvider } from "@/contexts/TariffsContext";
import { Constants, HttpHeaders, Routes } from "@/lib/constants";
import { getFeaturesServer, getTariffsServer } from "@/lib/server/bot-data";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { generateJsonLdScript } from "@/lib/structured-data";
import { buildSessionExpiredRedirect } from "@/lib/session-expired";
import { getServerSiteCopy, resolveLanguage, tServer } from "@/lib/i18n-server";
import type { FeaturesResponse, Tariff, TariffsResponse } from "@/lib/types";
import {
  SESSION_COOKIE_NAME,
  resolveServerSession,
  type ServerSessionState,
} from "@/lib/server/session";
import { getServerSiteOrigin } from "@/lib/site-url";

const BackToTop = dynamic(() => import("@/components/BackToTop"));
const AuthCallback = dynamic(() => import("@/components/AuthCallback"));

const inter = Inter({ subsets: ["latin", "cyrillic"], display: "swap" });

const LANGUAGE_LOCALES: Record<string, string> = {
  ru: "ru-RU",
  en: "en-US",
};

function resolveMetadataLocale(lang: string): string {
  return LANGUAGE_LOCALES[lang] ?? (lang ? `${lang}-${lang.toUpperCase()}` : "en-US");
}

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolveLanguage(
    cookieStore.get(Constants.LANGUAGE_COOKIE)?.value,
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) || undefined,
  );
  const copy = getServerSiteCopy(lang);
  const base = await getServerSiteOrigin();
  const canonicalUrl = base || "/";
  const title = copy.siteTitle || "";
  const description = copy.siteDescription || "";
  const ogImage = base ? `${base}/icon.jpg` : "/icon.jpg";

  return {
    ...(base ? { metadataBase: new URL(base) } : {}),
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: base ? { "x-default": base, ru: base, en: base } : undefined,
    },
    icons: {
      icon: [
        { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
        { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
        { url: "/favicon.ico", sizes: "16x32x48" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonicalUrl,
      siteName: title,
      locale: resolveMetadataLocale(lang),
      images: [
        {
          url: ogImage,
          width: 512,
          height: 512,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: [ogImage],
    },
    robots: { index: true, follow: true },
    other: {
      "theme-color": Constants.THEME_COLOR_DARK,
      "color-scheme": "dark light",
    },
  };
}

const GUEST_PATHS = new Set<string>([Routes.LOGIN, Routes.REGISTER]);
const PUBLIC_PATHS = new Set<string>([
  Routes.HOME,
  Routes.QA,
  Routes.TOS,
  Routes.PRIVACY,
  Routes.OFFER,
  Routes.PARTNER,
  Routes.PLATEGA,
  Routes.ROBOTS,
  Routes.SITEMAP,
  Routes.MANIFEST,
  "/favicon.ico",
  "/icon.jpg",
  Routes.BANNED,
]);
const SESSION_EXPIRED_REDIRECT_PATH = Routes.API_SESSION_EXPIRED;

function getCurrentPath(headerStore: Headers): string {
  const rawPath =
    headerStore.get(HttpHeaders.X_PATHNAME) || headerStore.get(HttpHeaders.X_INVOKE_PATH);

  if (!rawPath) return "/";
  const pathOnly = rawPath.split("?")[0]?.split("#")[0] || "/";

  try {
    return pathOnly.startsWith("/") ? pathOnly : new URL(pathOnly, Constants.SAFE_NEXT_BASE).pathname;
  } catch {
    return "/";
  }
}

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

function redirectToSessionExpired(pathname: string): never {
  redirect(buildSessionExpiredRedirect(pathname));
}

function guardRouteAccess(session: ServerSessionState, pathname: string): void {
  if (pathname === SESSION_EXPIRED_REDIRECT_PATH) return;
  if (pathname === Routes.LAVA) return;
  if (pathname === Routes.PLATEGA) return;

  if (session.kind === "banned") {
    if (pathname !== Routes.BANNED) {
      const reason = session.reason ? `?reason=${encodeURIComponent(session.reason)}` : "";
      redirect(`${Routes.BANNED}${reason}`);
    }
    return;
  }

  if (pathname === Routes.BANNED) {
    redirect(session.kind === "authenticated" ? Routes.PROFILE : Routes.LOGIN);
  }

  if (session.kind === "expired") {
    redirectToSessionExpired(pathname);
  }

  if (isPublicPath(pathname)) return;

  if (session.kind === "unavailable") {
    if (GUEST_PATHS.has(pathname)) return;
    redirectToSessionExpired(pathname);
  }

  if (session.kind === "authenticated") {
    if (GUEST_PATHS.has(pathname)) redirect(Routes.PROFILE);
    return;
  }

  if (!GUEST_PATHS.has(pathname)) {
    redirect(`${Routes.LOGIN}?${Constants.NEXT_QUERY}=${encodeURIComponent(pathname)}`);
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const pathname = getCurrentPath(headerStore);
  const isBannedPath = pathname === Routes.BANNED;
  const cookieLang = cookieStore.get(Constants.LANGUAGE_COOKIE)?.value;
  const hasSessionCookie = Boolean(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  let session: ServerSessionState = { kind: "anonymous" };
  let featuresData: FeaturesResponse | null = null;
  let tariffsData: TariffsResponse | null = null;
  if (isBannedPath) {
    session = hasSessionCookie ? await resolveServerSession() : { kind: "anonymous" };
  } else {
    [session, featuresData, tariffsData] = await Promise.all([
      hasSessionCookie
        ? resolveServerSession()
        : Promise.resolve<ServerSessionState>({ kind: "anonymous" }),
      getFeaturesServer(),
      getTariffsServer(),
    ]);
  }
  guardRouteAccess(session, pathname);
  const sessionUser = session.kind === "authenticated" ? session.user : null;
  const languageSource =
    (sessionUser?.language as string | undefined) ||
    cookieLang ||
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) ||
    undefined;
  const lang = resolveLanguage(languageSource);
  const t = (key: string, params?: Record<string, string | number>) => tServer(lang, key, params);
  const search = headerStore.get(HttpHeaders.X_SEARCH) || "";
  const isSessionExpired =
    pathname === Routes.LOGIN &&
    new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get(
      Constants.LOGIN_REASON_QUERY,
    ) === Constants.SESSION_EXPIRED_REASON;
  const tariffs: Tariff[] = tariffsData?.tariffs ?? [];
  const minPrice = tariffs.length > 0 ? Math.min(...tariffs.map((tr) => tr.price_rub)) : undefined;
  const serverOrigin = await getServerSiteOrigin();

  return (
    <html lang={lang} className="theme-dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: generateJsonLdScript(
              lang,
              "home",
              "/",
              minPrice !== undefined
                ? { low: minPrice, high: minPrice, currency: "RUB" }
                : undefined,
              serverOrigin,
            ),
          }}
        />
      </head>
      <body className={inter.className}>
        <ThemeInit />
        <a href="#main-content" className="sr-only skip-link">
          {t("buttons.skip_to_content")}
        </a>
        <AuthProvider
          initialUser={session.kind === "authenticated" ? session.user : null}
          mayHaveSession={hasSessionCookie}
        >
          <ThemeProvider>
            <LanguageProvider initialLang={lang}>
              <FeaturesProvider initialFeatures={featuresData}>
                <TariffsProvider initialTariffs={tariffsData}>
                  <Suspense fallback={null}>
                    <AuthCallback />
                  </Suspense>
                  {isSessionExpired && (
                    <div role="alert" className="session-expired-banner">
                      {t("texts.session_expired")}
                    </div>
                  )}
                  <div id="main-content">{children}</div>
                  <BackToTop />
                </TariffsProvider>
              </FeaturesProvider>
            </LanguageProvider>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
