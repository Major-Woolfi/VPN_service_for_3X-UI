import { cookies, headers } from "next/headers";
import nextDynamic from "next/dynamic";
import Image from "next/image";
import Header from "@/components/Header";
import { getPublicLinksFromFeatures } from "@/lib/api";
import { Constants } from "@/lib/constants";
import { getFeaturesServer, getStatsOverviewServer, getTariffsServer } from "@/lib/server/bot-data";
import { tServer, resolveLanguage } from "@/lib/i18n-server";

const LiveStatusBar = nextDynamic(() => import("@/components/LiveStatusBar"), {
  loading: () => <div style={{ minHeight: "30px", minWidth: "220px" }} aria-hidden="true" />,
});
const NodeStatus = nextDynamic(() => import("@/components/NodeStatus"), {
  loading: () => <p style={{ color: "var(--text-secondary)", fontSize: "14px" }}>...</p>,
});
const TariffGridClient = nextDynamic(() => import("@/components/TariffGridClient"));
const TrialAvailableNotice = nextDynamic(() => import("@/components/TrialAvailableNotice"));

const telegramIcon = (
  <svg width="20" height="20" fill="currentColor" viewBox="0 0 30 30">
    <path
      d={
        "m20.665 3.717-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552" +
        " 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l" +
        ".002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.3" +
        "97c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1." +
        "8-1.282-1.434z"
      }
    />
  </svg>
);

export const dynamic = "force-dynamic";

export default async function Home() {
  const [tariffData, stats, features] = await Promise.all([
    getTariffsServer(),
    getStatsOverviewServer(),
    getFeaturesServer(),
  ]);
  const tariffs = tariffData.tariffs;

  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolveLanguage(
    cookieStore.get(Constants.LANGUAGE_COOKIE)?.value,
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) || undefined,
  );
  const t = (key: string, params?: Record<string, string | number>) => tServer(lang, key, params);

  const publiclinks = getPublicLinksFromFeatures(features);
  const tgBotUsername = publiclinks.telegram_bot_username;
  const tgChannelUsername = publiclinks.telegram_channel_username;
  const tgBot = tgBotUsername ? `https://t.me/${tgBotUsername}` : null;
  const tgChannel = tgChannelUsername ? `https://t.me/${tgChannelUsername}` : null;
  const vpnName = process.env.NEXT_PUBLIC_VPN_NAME || Constants.FALLBACK_VPN_NAME;

  const featureList: string[] = [];
  for (let i = 1; i <= 20; i++) {
    if (i === 2) continue;
    const text = t(`texts.feature_${i}`);
    if (text === `texts.feature_${i}`) continue;
    featureList.push(text);
  }

  return (
    <>
      <Header currentPage="/" />
      <main>
        <div className="profile">
          <div className="profile-header">
            <Image
              className="profile-avatar"
              src="/icon.jpg"
              alt={vpnName}
              width={90}
              height={90}
              priority
            />
            <div className="profile-info">
              <h1 className="profile-name">{vpnName}</h1>
              <div className="profile-social">
                {tgChannel && (
                  <a
                    href={tgChannel}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-link"
                  >
                    {telegramIcon}@{tgChannelUsername}
                  </a>
                )}
                {tgBot && (
                  <a href={tgBot} target="_blank" rel="noopener noreferrer" className="social-link">
                    {telegramIcon}@{tgBotUsername}
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="pinned-section fade-in">
            <h2>{t("texts.about")}</h2>
            <div className="pinned-content">
              <p>{t("texts.about_text")}</p>
              <p>{t("texts.about_text_2")}</p>
              <TrialAvailableNotice />
              <blockquote>&quot;{t("texts.quote")}&quot;</blockquote>
            </div>
          </div>

          {stats && (
            <div className="pinned-section fade-in delay-1">
              <h2>{t("texts.stats")}</h2>
              <div className="pinned-content">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    marginBottom: "12px",
                  }}
                >
                  <LiveStatusBar />
                </div>
                <div className="grid-auto-fit mt-4">
                  <div className="stat-card">
                    <div className="stat-value">{stats.total_users ?? 0}</div>
                    <div className="stat-label">{t("texts.all_users")}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-value">{stats.active_subscriptions ?? 0}</div>
                    <div className="stat-label">{t("texts.active_subs")}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pinned-section fade-in delay-2">
            <h2>{t("texts.nodes")}</h2>
            <div className="pinned-content">
              <NodeStatus />
            </div>
          </div>

          {tariffs.length > 0 && (
            <div className="pinned-section fade-in delay-2">
              <h2>{t("texts.tariffs")}</h2>
              <div className="pinned-content">
                <TariffGridClient tariffs={tariffs} tariffMode={tariffData.tariff_mode} />
              </div>
            </div>
          )}

          <div className="contributions-section fade-in delay-3">
            <h2>{t("texts.features")}</h2>
            <div className="contributions-content">
              <ul>
                {featureList.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
