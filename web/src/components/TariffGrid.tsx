"use client";

import type { Tariff } from "@/lib/types";
import { formatTariffDuration, formatTariffTraffic } from "@/lib/i18n";
import { useFeatures } from "@/contexts/FeaturesContext";
import { useLanguage } from "@/contexts/LanguageContext";
import DynamicGrid from "./DynamicGrid";

export default function TariffGrid({
  tariffs,
  onSelect,
  disabled = false,
  tariffMode,
}: {
  tariffs: Tariff[];
  onSelect?: (tariff: Tariff) => void;
  disabled?: boolean;
  tariffMode?: "old" | "new";
}) {
  const { t, lang } = useLanguage();
  const { features } = useFeatures();
  const mode = tariffMode ?? features?.features?.tariff_mode;
  const isNewMode = mode === "new";
  const locationLabels = Array.from(new Set(tariffs.flatMap((tariff) => tariff.locations ?? [])));

  return (
    <>
      <DynamicGrid className="tariff-grid">
        {tariffs.map((tariff) => {
          const locations = (tariff.locations ?? []).join(", ");
          return (
            <button
              key={tariff.id}
              type="button"
              className="card tariff-card"
              disabled={!onSelect || disabled}
              aria-label={`${tariff.name}, ${formatTariffDuration(
                tariff.duration_days,
                lang,
              )}, ${formatTariffTraffic(tariff.traffic_gb, true, lang)}, ${tariff.ip_limit} ${t(
                "texts.ip_label",
              )}, ${tariff.price_rub} ₽`}
              onClick={() => onSelect?.(tariff)}
            >
              <div className="tariff-card__body">
                <div className="tariff-card__name">{tariff.name}</div>
                <div className="tariff-card__meta">
                  {formatTariffDuration(tariff.duration_days, lang)}
                </div>
                <div className="tariff-card__meta">
                  {formatTariffTraffic(tariff.traffic_gb, true, lang)} · {tariff.ip_limit}{" "}
                  {t("texts.ip_label")}
                </div>
                {!isNewMode && locations && <div className="tariff-card__meta">{locations}</div>}
              </div>
              <div className="tariff-card__price">{tariff.price_rub} ₽</div>
            </button>
          );
        })}
      </DynamicGrid>
      {isNewMode && locationLabels.length > 0 && (
        <div className="info-block" role="note">
          {t("texts.available_locations", { locations: locationLabels.join(", ") })}
        </div>
      )}
    </>
  );
}
