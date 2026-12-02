"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function TrialAvailableNotice() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const eligibleForTrial = Boolean(
    user &&
    !user.trial_used &&
    !user.has_subscription &&
    user.subscription?.status !== "active" &&
    !user.has_pending_payment &&
    !user.is_admin &&
    user.telegram_id > 0,
  );
  if (!eligibleForTrial) return null;
  return <p>{t("texts.trial_available")}</p>;
}
