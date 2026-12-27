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
}

const publicNavlinks: Navlink[] = [
  { href: Routes.HOME, labelkey: "buttons.main" },
  { href: Routes.QA, labelkey: "texts.qa" },
  { href: Routes.TOS, labelkey: "legal.tos.title" },
  { href: Routes.OFFER, labelkey: "legal.offer.title" },
  { href: Routes.PRIVACY, labelkey: "legal.privacy.title" },
  { href: Routes.PARTNER, labelkey: "texts.partner_program" },
];

const authorizedNavlinks: Navlink[] = [
  { href: Routes.SUBSCRIBE, labelkey: "buttons.buy" },
  { href: Routes.PROFILE, labelkey: "buttons.account" },
  { href: Routes.CLIENT, labelkey: "buttons.client" },
  { href: Routes.REFERRAL, labelkey: "texts.referral_program" },
  { href: Routes.CO_OWNERS, labelkey: "texts.co_owners_title" },
  { href: Routes.CO_OWNERS_STATS, labelkey: "texts.stats" },
  { href: Routes.SETTINGS, labelkey: "texts.settings_title" },
];

const adminNavlinks: Navlink[] = [
  { href: Routes.ADMIN_HEALTH, labelkey: "texts.admin_panel" },
  { href: Routes.ADMIN_USERS, labelkey: "texts.all_users" },
];

const coOwnerRoutes = new Set<string>([Routes.CO_OWNERS, Routes.CO_OWNERS_STATS]);

export function useNavigation() {
  const { t } = useLanguage();
  const { features } = useFeatures();
  const { user } = useAuth();

  const getLabel = (link: Navlink) => {
    return t(link.labelkey);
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
    .filter((link) => !coOwnerRoutes.has(link.href) || Boolean(user?.is_coowner))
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

