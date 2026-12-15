import { useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useAuth } from "@/contexts/AuthContext";
import { getPublicLinksFromFeatures } from "@/lib/api";
import { safeHref } from "@/lib/safe-next";
import { Routes } from "@/lib/constants";

interface Navlink {
  href: string;
  labelkey: string;
  labelsection?: "buttons" | "texts";
  condition?: () => boolean;
  external?: boolean;
}

const publicNavlinks: Navlink[] = [
  { href: Routes.HOME, labelkey: "main" },
  { href: Routes.QA, labelkey: "qa" },
  { href: Routes.TOS, labelkey: "tos" },
  { href: Routes.OFFER, labelkey: "offer" },
  { href: Routes.PRIVACY, labelkey: "privacy" },
  { href: Routes.PARTNER, labelkey: "partner" },
];

const authorizedNavlinks: Navlink[] = [
  { href: Routes.SUBSCRIBE, labelkey: "buy" },
  { href: Routes.PROFILE, labelkey: "account" },
  { href: Routes.CLIENT, labelkey: "client" },
  { href: Routes.REFERRAL, labelkey: "referral" },
  { href: Routes.CO_OWNERS, labelkey: "co_owners" },
  { href: Routes.CO_OWNERS_STATS, labelkey: "stats" },
  { href: Routes.SETTINGS, labelkey: "settings" },
];

const adminNavlinks: Navlink[] = [
  { href: Routes.ADMIN_HEALTH, labelkey: "admin_panel" },
  { href: Routes.ADMIN_USERS, labelkey: "all_users" },
];

export function useNavigation() {
  const { t } = useLanguage();
  const { features } = useFeatures();
  const { user } = useAuth();

  const getLabel = (link: Navlink) => {
    const section = link.labelsection || "buttons";
    return t(`${section}.${link.labelkey}`);
  };

  const publiclinks = publicNavlinks
    .filter((link) => {
      if (link.href === Routes.PARTNER) {
        return features?.features?.partner === true;
      }
      return true;
    })
    .map((link) => ({
      href: link.href,
      label: getLabel(link),
    }));

  const authorizedlinks = authorizedNavlinks
    .filter((link) => {
      if (!user) return false;
      if (link.href === Routes.SUBSCRIBE) {
        return user?.subscription?.status !== "active" || user.is_admin;
      }
      if (link.href === Routes.CLIENT) {
        return user?.subscription?.status === "active" || user?.admin_subscription?.url;
      }
      if (link.href === Routes.REFERRAL) {
        return !user?.is_admin && Boolean(user?.referral?.ref_code || user?.is_partner);
      }
      if (link.href === Routes.CO_OWNERS || link.href === Routes.CO_OWNERS_STATS) {
        return Boolean(user?.is_coowner);
      }
      if (link.condition) {
        return link.condition();
      }
      return true;
    })
    .map((link) => ({
      href: link.href,
      label: getLabel(link),
    }));

  const adminlinks = user?.is_admin
    ? adminNavlinks.map((link) => ({
        href: link.href,
        label: getLabel(link),
      }))
    : [];

  const publicLinksEnv = useMemo(() => getPublicLinksFromFeatures(features), [features]);
  const contactlinks = [
    { href: publicLinksEnv.support_url, label: t("buttons.contact_support") },
    {
      href: publicLinksEnv.telegram_bot_username
        ? `https://t.me/${publicLinksEnv.telegram_bot_username}`
        : publicLinksEnv.telegram_url,
      label: t("buttons.open_bot"),
    },
    {
      href: publicLinksEnv.telegram_chat_url,
      label: t("buttons.telegram_chat"),
    },
    { href: publicLinksEnv.tiktok_url, label: t("buttons.tiktok") },
    { href: publicLinksEnv.youtube_url, label: t("buttons.youtube") },
  ]
    .map((link) => ({ ...link, href: safeHref(link.href, "") }))
    .filter((link) => link.href.length > 0);

  return {
    publiclinks,
    authorizedlinks,
    adminlinks,
    contactlinks,
  };
}
