"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { getTariffs } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { t } from "@/lib/i18n";
import type { Tariff, TariffsResponse } from "@/lib/types";

interface TariffsContextType {
  tariffs: Tariff[];
  tariffMode?: "old" | "new";
  error: string | null;
  reload: () => Promise<void>;
}

const TariffsContext = createContext<TariffsContextType | undefined>(undefined);

export function TariffsProvider({
  children,
  initialTariffs,
}: {
  children: ReactNode;
  initialTariffs?: TariffsResponse | null;
}) {
  const [tariffs, setTariffs] = useState<Tariff[]>(() => initialTariffs?.tariffs ?? []);
  const [tariffMode, setTariffMode] = useState(initialTariffs?.tariff_mode);
  const [error, setError] = useState<string | null>(
    initialTariffs?.load_error ? t("texts.api_unavailable") : null,
  );

  const reload = useCallback(async () => {
    try {
      const data = await getTariffs();
      setTariffs(data.tariffs);
      setTariffMode(data.tariff_mode);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  const value = useMemo(
    () => ({ tariffs, tariffMode, error, reload }),
    [tariffs, tariffMode, error, reload],
  );

  return <TariffsContext.Provider value={value}>{children}</TariffsContext.Provider>;
}

export function useTariffs() {
  const context = useContext(TariffsContext);
  if (!context) {
    throw new Error("useTariffs must be used within TariffsProvider");
  }
  return context;
}
