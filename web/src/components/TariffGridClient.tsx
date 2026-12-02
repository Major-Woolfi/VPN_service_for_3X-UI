"use client";

import TariffGrid from "./TariffGrid";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import type { Tariff } from "@/lib/types";

export default function TariffGridClient({
  tariffs,
  tariffMode,
}: {
  tariffs: Tariff[];
  tariffMode?: "old" | "new";
}) {
  const router = useRouter();
  const { user } = useAuth();
  const eligibleForTrial = Boolean(
    user &&
    !user.trial_used &&
    !user.has_subscription &&
    user.subscription?.status !== "active" &&
    !user.has_pending_payment &&
    !user.is_admin &&
    user.telegram_id > 0,
  );
  const visibleTariffs = tariffs.filter(
    (tariff) => tariff.active && (!tariff.is_trial || eligibleForTrial),
  );

  return (
    <TariffGrid
      tariffs={visibleTariffs}
      tariffMode={tariffMode}
      onSelect={(tariff) => {
        router.push(`/subscribe?tariff=${tariff.id}`);
      }}
    />
  );
}
