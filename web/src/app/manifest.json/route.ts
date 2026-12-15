import { NextResponse } from "next/server";
import { Constants } from "@/lib/constants";
import { cookies, headers } from "next/headers";
import { getServerSiteCopy, resolveLanguage } from "@/lib/i18n-server";

export async function GET() {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolveLanguage(
    cookieStore.get(Constants.LANGUAGE_COOKIE)?.value,
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) || undefined,
  );
  const siteName = process.env.NEXT_PUBLIC_VPN_NAME || Constants.SHORT_SITE_NAME;
  const copy = getServerSiteCopy(lang);
  const manifest = {
    name: siteName,
    short_name: siteName,
    description: copy.siteDescription,
    start_url: "/",
    display: "standalone",
    background_color: "#0d1117",
    theme_color: "#0d1117",
    icons: [
      {
        src: "/icon.jpg",
        sizes: "1024x1024",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/icon-512.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/icon-192.jpg",
        sizes: "192x192",
        type: "image/jpeg",
        purpose: "any",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
    },
  });
}
