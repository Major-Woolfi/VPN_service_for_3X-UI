"use client";

import Header from "@/components/Header";
import { CopyableUrl } from "@/components/CopyableUrl";
import { useCopyToClipboard } from "@/app/hooks/useCopyToClipboard";
import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError, getPublicLinksFromFeatures, getSubscriptionLink } from "@/lib/api";
import { useFeatures } from "@/contexts/FeaturesContext";
import type { SubscriptionlinkResponse } from "@/lib/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { safeHref } from "@/lib/safe-next";
import { shouldFetchClientLink } from "./link-state";

export default function ClientPage() {
  const { loading: authLoading, user } = useAuth();
  const { t } = useLanguage();
  const { features } = useFeatures();
  const [fetchedlink, setFetchedlink] = useState<{
    key: string;
    link: SubscriptionlinkResponse;
  } | null>(null);
  const [failedlinkKey, setFailedlinkKey] = useState("");
  const { copy, copied, copyError } = useCopyToClipboard();

  const ownSub =
    [user?.partner_subscription, user?.admin_subscription].find(
      (item) => item?.url || item?.json_url,
    ) ?? null;
  const ownUrl = ownSub?.url || ownSub?.json_url || "";
  const derivedlink: SubscriptionlinkResponse | null =
    user && user.subscription?.status !== "active" && ownUrl
      ? {
          subscription_id: "own",
          vpn_url: ownUrl,
          json_vpn_url: ownSub?.json_url && ownSub.json_url !== ownUrl ? ownSub.json_url : "",
          plan_text: "",
          traffic_gb: 0,
          ip_limit: 0,
          plan_servers: [],
        }
      : null;
  const sublinkkey = [
    user?.user_id ?? "",
    user?.subscription?.plan_id ?? "",
    user?.subscription?.vpn_url ?? "",
    user?.subscription?.expiry_sub_datatime ?? "",
  ].join(":");
  const sublink = derivedlink ?? (fetchedlink?.key === sublinkkey ? fetchedlink.link : null);
  const linkFailed = failedlinkKey === sublinkkey;
  const needsFetch = user?.subscription?.status === "active";
  const loading = authLoading || (needsFetch && fetchedlink?.key !== sublinkkey && !linkFailed);

  useEffect(() => {
    if (authLoading || !user) return;
    if (
      !shouldFetchClientLink({
        authLoading,
        hasUser: true,
        activeSubscription: user.subscription?.status === "active",
        linkFailed,
        cachedForCurrentKey: fetchedlink?.key === sublinkkey,
      })
    ) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const link = await getSubscriptionLink();
        if (!cancelled) setFetchedlink({ key: sublinkkey, link });
      } catch (err) {
        if (cancelled) return;

        if (err instanceof ApiError && err.authExpired) return;
        setFailedlinkKey(sublinkkey);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, fetchedlink, linkFailed, sublinkkey, user]);

  if (authLoading || loading || !user) {
    return (
      <>
        <Header currentPage="/client" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.loading")}</h1>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  const subscriptionlinkError = linkFailed;
  const publiclinks = getPublicLinksFromFeatures(features);
  const supportUrl = safeHref(publiclinks.support_url, "");

  return (
    <>
      <Header currentPage="/client" />
      <main>
        <div className="profile">
          {subscriptionlinkError && (
            <div className="error-message" role="alert">
              <p>{t("texts.subscription_link_error")}</p>
              <button type="button" className="button" onClick={() => setFailedlinkKey("")}>
                {t("buttons.retry")}
              </button>
            </div>
          )}
          {copyError && (
            <div className="error-message" role="alert" aria-live="assertive">
              {copyError}
            </div>
          )}
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.guide_title")}</h1>
            </div>
          </div>

          {(sublink?.vpn_url || sublink?.json_vpn_url) && (
            <div className="pinned-section fade-in">
              <h2>{t("texts.subscription_link")}</h2>
              <div className="pinned-content">
                <div
                  style={{
                    marginTop: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  {sublink?.vpn_url && (
                    <CopyableUrl
                      url={sublink.vpn_url}
                      copied={copied === sublink.vpn_url}
                      onCopy={() => copy(sublink.vpn_url)}
                    />
                  )}
                  {sublink?.json_vpn_url && (
                    <CopyableUrl
                      url={sublink.json_vpn_url}
                      copied={copied === sublink.json_vpn_url}
                      onCopy={() => copy(sublink.json_vpn_url)}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="pinned-section fade-in delay-1">
            <h2>{t("texts.recommended_apps")}</h2>
            <div className="pinned-content">
              <div style={{ marginTop: "16px" }}>
                <p>{t("texts.compatibility_note")}</p>
                <h3 style={{ marginTop: "16px" }}>{t("texts.main_client")}</h3>
                <p>{t("texts.main_client_text")}</p>
                <h3 style={{ marginTop: "16px" }}>{t("texts.alt_client")}</h3>
                <p>{t("texts.alt_client_text")}</p>
                <h3 style={{ marginTop: "16px" }}>{t("texts.client_v2raytun")}</h3>
                <p>{t("texts.client_v2raytun_text")}</p>
                <h3 style={{ marginTop: "16px" }}>{t("texts.client_v2rayng")}</h3>
                <p>{t("texts.client_v2rayng_text")}</p>

                <h3 style={{ marginTop: "24px" }}>{t("texts.important")}</h3>
                <blockquote>{t("texts.important_text")}</blockquote>
              </div>
            </div>
          </div>

          <div className="pinned-section fade-in delay-1">
            <h2>{t("texts.platforms")}</h2>
            <div className="pinned-content">
              <div style={{ marginTop: "16px" }}>
                <ul>
                  <li>
                    <strong>{t("texts.platform_name_android")}</strong> -{" "}
                    {t("texts.platform_android")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_name_ios")}</strong> - {t("texts.platform_ios")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_name_windows")}</strong> -{" "}
                    {t("texts.platform_windows")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_name_macos")}</strong> - {t("texts.platform_macos")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_name_linux")}</strong> - {t("texts.platform_linux")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_name_android_tv")}</strong> -{" "}
                    {t("texts.platform_android_tv")}
                  </li>
                  <li>
                    <strong>{t("texts.platform_router_name")}</strong> -{" "}
                    {t("texts.platform_router")}
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pinned-section fade-in delay-2">
            <div className="pinned-content">
              <p className="text-secondary" style={{ marginTop: "16px", whiteSpace: "pre-line" }}>
                {t("texts.guide")}
              </p>
            </div>
          </div>

          <div className="pinned-section fade-in delay-3">
            <h2>{t("texts.need_help")}</h2>
            <div className="pinned-content">
              <p>
                {t("texts.need_help_text")}{" "}
                {supportUrl ? (
                  <a href={supportUrl} target="_blank" rel="noopener noreferrer">
                    {t("buttons.contact_support")}
                  </a>
                ) : (
                  t("texts.support_unavailable")
                )}
              </p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
