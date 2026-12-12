import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import BackToTop from "@/components/BackToTop";
import ThemeInit from "@/components/ThemeInit";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { FeaturesProvider } from "@/contexts/FeaturesContext";
import { TariffsProvider } from "@/contexts/TariffsContext";
import { getFeaturesServer, getTariffsServer } from "@/lib/server/bot-data";
import ScrollAnimations from "@/components/ScrollAnimations";
import AuthCallback from "@/components/AuthCallback";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { generateJsonLdScript } from "@/lib/structured-data";
import { buildSessionExpiredRedirect } from "@/lib/session-expired";
import { getServerSiteCopy, resolvelanguage, tServer, type SiteCopy } from "@/lib/i18n-server";
import type { FeaturesResponse, Tariff, TariffsResponse } from "@/lib/types";
import {
  SESSION_COOKIE_NAME,
  resolveServerSession,
  type ServerSessionState,
} from "@/lib/server/session";
import { getOpenGraphLocale } from "@/lib/locale";
import { buildSiteUrl, getServerSiteOrigin } from "@/lib/site-url";

const inter = Inter({
  subsets: ["cyrillic", "latin"],
  variable: "--font-inter",
});

const siteName = process.env.NEXT_PUBLIC_VPN_NAME || "VPN";

const THEME_INIT_SCRIPT = `(function(){try{var c=document.cookie.split(";").map(function(x){return x.trim();}).find(function(x){return x.indexOf("vpn_theme=")===0;});var t=c?c.slice(10):"";if(t!=="light"&&t!=="dark"){t=localStorage.getItem("vpn_theme");}if(t!=="light"&&t!=="dark"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}var r=document.documentElement;r.classList.remove("theme-dark","theme-light");r.classList.add("theme-"+t);r.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(m){m.content=t==="dark"?"#0a0a0a":"#ffffff";}var s=document.querySelector('meta[name="color-scheme"]');if(s){s.content=t;}}catch(e){document.documentElement.classList.add("theme-dark");}})();`;

function getPageType(
  pathname: string,
):
  | "home"
  | "qa"
  | "partner"
  | "client"
  | "login"
  | "register"
  | "profile"
  | "settings"
  | "payment"
  | "subscription"
  | "subscribe"
  | "referral"
  | "co-owners"
  | "tos"
  | "privacy"
  | "offer"
  | "banned"
  | "admin" {
  if (pathname === "/") return "home";
  if (pathname === "/banned" || pathname.startsWith("/banned/")) {
    return "banned";
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/qa") return "qa";
  if (pathname === "/partner") return "partner";
  if (pathname === "/client") return "client";
  if (pathname === "/login") return "login";
  if (pathname === "/register") return "register";
  if (pathname === "/profile") return "profile";
  if (pathname === "/settings") return "settings";
  if (pathname === "/payment") return "payment";
  if (pathname === "/subscription") return "subscription";
  if (pathname === "/subscribe") return "subscribe";
  if (pathname === "/referral") return "referral";
  if (pathname === "/co-owners" || pathname.startsWith("/co-owners/")) return "co-owners";
  if (pathname === "/tos" || pathname.startsWith("/tos/")) return "tos";
  if (pathname === "/privacy" || pathname.startsWith("/privacy/")) {
    return "privacy";
  }
  if (pathname === "/offer" || pathname.startsWith("/offer/")) return "offer";
  return "home";
}

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolvelanguage(
    cookieStore.get("vpn_language")?.value,
    headerStore.get("accept-language") || undefined,
  );
  const emptyLegal = () => ({
    title: "",
    subtitle: "",
    effectiveDate: "",
    sections: [],
  });
  let copy: SiteCopy;
  try {
    copy = getServerSiteCopy(lang);
  } catch {
    copy = {
      siteDescription: "",
      siteTitle: "",
      twitterDescription: "",
      legal: {
        tos: emptyLegal(),
        privacy: emptyLegal(),
        offer: emptyLegal(),
      },
    };
  }
  const pathname = headerStore.get("x-pathname") || "";
  const siteOrigin = await getServerSiteOrigin();
  const pageUrl = siteOrigin ? buildSiteUrl(siteOrigin, pathname) : undefined;

  return {
    ...(siteOrigin ? { metadataBase: new URL(siteOrigin) } : {}),
    title: {
      default: siteName,
      template: `%s | ${siteName}`,
    },
    description: copy.siteDescription,
    authors: [{ name: siteName }],
    creator: siteName,
    publisher: siteName,
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      type: "website",
      locale: getOpenGraphLocale(lang),
      ...(pageUrl ? { url: pageUrl } : {}),
      siteName,
      title: `${siteName} - ${copy.siteTitle}`,
      description: copy.twitterDescription,
      images: [
        {
          url: "/icon.jpg",
          width: 1024,
          height: 1024,
          alt: siteName,
        },
      ],
    },
    // Язык выбирается cookie, отдельных URL для переводов нет:
    // псевдо-hreflang на один адрес создаёт конфликтующие сигналы для поисковиков.
    alternates: pageUrl ? { canonical: pageUrl } : {},
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description: copy.twitterDescription,
      images: ["/icon.jpg"],
      creator: siteName,
      site: siteName,
    },
    icons: {
      icon: [
        { url: "/icon.jpg", type: "image/jpeg", sizes: "1024x1024" },
        { url: "/icon-192.jpg", type: "image/jpeg", sizes: "192x192" },
      ],
      apple: [{ url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
      shortcut: "/icon.jpg",
    },
    manifest: "/manifest.json",
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION,
      yandex: process.env.YANDEX_SITE_VERIFICATION,
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolvelanguage(
    cookieStore.get("vpn_language")?.value,
    headerStore.get("accept-language") || undefined,
  );

  const pathname = headerStore.get("x-pathname") || "";
  const nonce = headerStore.get("x-nonce") || undefined;
  const siteOrigin = await getServerSiteOrigin();
  const isGuestPage =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/register/");
  const isBannedPage = pathname === "/banned";

  const hasSessionCookie = Boolean(cookieStore.get(SESSION_COOKIE_NAME)?.value?.trim());

  // Сессия, функции и тарифы запрашиваются одновременно: два медленных upstream
  // больше не складываются. Сессию читаем и на публичных страницах, иначе
  // авторизованный пользователь видит гостевой вариант, а /client висит на загрузке.
  const [sessionSettled, featuresSettled, tariffsSettled] = await Promise.allSettled([
    !isGuestPage && !isBannedPage
      ? resolveServerSession()
      : Promise.resolve<ServerSessionState>({ kind: "anonymous" }),
    getFeaturesServer(),
    getTariffsServer(),
  ]);
  const session: ServerSessionState =
    sessionSettled.status === "fulfilled" ? sessionSettled.value : { kind: "unavailable" };
  const initialFeatures: FeaturesResponse | null =
    featuresSettled.status === "fulfilled" ? featuresSettled.value : null;
  const tariffData: TariffsResponse =
    tariffsSettled.status === "fulfilled"
      ? tariffsSettled.value
      : { tariffs: [], load_error: true };

  if (session.kind === "expired" && !isGuestPage && !isBannedPage) {
    const search = headerStore.get("x-search") || "";
    const originalPath = `${pathname || "/"}${search.startsWith("?") ? search : ""}`;
    redirect(buildSessionExpiredRedirect(originalPath));
  }

  if (session.kind === "banned" && !isGuestPage && !isBannedPage) {
    redirect("/banned");
  }

  // При transient-сбое бота cookie ещё жива. Если отдать страницу как гостевую,
  // клиент уйдёт на /login, proxy вернёт обратно и получится цикл редиректов.
  if (session.kind === "unavailable" && !isGuestPage && !isBannedPage) {
    return (
      <html
        lang={lang}
        className={`${inter.variable} h-full antialiased theme-dark`}
        suppressHydrationWarning
      >
        <head>
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <meta name="robots" content="noindex, nofollow" />
        </head>
        <body className="min-h-full flex flex-col font-sans">
          <ThemeInit />
          <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
            <h1 className="text-2xl font-semibold">{tServer(lang, "texts.api_unavailable")}</h1>
            <a
              href={pathname || "/"}
              className="rounded-lg border border-current px-4 py-2 font-medium"
            >
              {tServer(lang, "buttons.retry")}
            </a>
          </main>
        </body>
      </html>
    );
  }

  const initialUser = session.kind === "authenticated" ? session.user : null;
  if (
    pathname.startsWith("/co-owners") &&
    session.kind === "authenticated" &&
    !session.user.is_coowner
  ) {
    redirect("/profile");
  }

  const tariffs: Tariff[] = Array.isArray(tariffData?.tariffs) ? tariffData.tariffs : [];
  const catalogPrices = tariffs
    .filter((tariff) => tariff.active && !tariff.is_trial && tariff.id !== "custom")
    .map((tariff) => tariff.price_rub)
    .filter((price) => Number.isFinite(price) && price > 0);
  const priceRange =
    catalogPrices.length > 0
      ? {
          low: Math.min(...catalogPrices),
          high: Math.max(...catalogPrices),
          currency: "RUB",
        }
      : undefined;

  let jsonLdScript: { __html: string } = { __html: "" };
  try {
    jsonLdScript = generateJsonLdScript(
      lang,
      getPageType(pathname),
      pathname,
      priceRange,
      siteOrigin,
    );
  } catch (error) {
    console.error("[layout] не удалось сформировать JSON-LD:", error);
  }

  return (
    <html
      lang={lang}
      className={`${inter.variable} h-full antialiased theme-dark`}
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" content="#ffffff" />
        <meta name="color-scheme" content="light dark" />
        {/* next/image с priority сам добавляет preload для оптимизированного варианта. */}
        <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <ThemeInit />
        <ThemeProvider>
          <AuthProvider
            key={initialUser?.user_id ?? "anon"}
            initialUser={initialUser}
            mayHaveSession={hasSessionCookie}
          >
            <LanguageProvider initialLang={lang}>
              <TariffsProvider initialTariffs={tariffData}>
                <FeaturesProvider initialFeatures={initialFeatures}>
                  <Suspense fallback={null}>
                    <AuthCallback />
                  </Suspense>
                  {children}
                  <BackToTop />
                  <ScrollAnimations />
                </FeaturesProvider>
              </TariffsProvider>
            </LanguageProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
