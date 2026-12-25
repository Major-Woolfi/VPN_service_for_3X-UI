"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { isPurchaseRestricted } from "@/lib/purchase-access";

export default function TrialAvailableNotice() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const eligibleForTrial = Boolean(
    user &&
    !user.trial_used &&
    !user.has_subscription &&
    user.subscription?.status !== "active" &&
    !user.has_pending_payment &&
    !isPurchaseRestricted(user) &&
    user.telegram_id > 0,
  );
  if (!eligibleForTrial) return null;
  return <p>{t("texts.trial_available")}</p>;
}
