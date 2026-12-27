"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { SfpBank } from "@/lib/sfp-banks";
import { safePaymentUrl } from "@/lib/safe-next";

interface SfpBankPickerProps {
  paymentUrl: string;
  onBack?: () => void;
}

type SfpPlatform = "android" | "ios" | "desktop";

const EMPTY_BANKS: SfpBank[] = [];

type BankListState = {
  payment: string;
  banks: SfpBank[];
  failed: boolean;
};

function getPlatform(): SfpPlatform {
  const userAgent = navigator.userAgent;
  const isIPad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;

  if (/iphone|ipad|ipod/i.test(userAgent) || isIPad) return "ios";
  if (/android/i.test(userAgent)) return "android";
  return "desktop";
}

function isSfpBank(value: unknown): value is SfpBank {
  if (typeof value !== "object" || value === null) return false;
  const bank = value as Record<string, unknown>;
  if (typeof bank.name !== "string" || !bank.name.trim()) return false;
  if (typeof bank.logo !== "string" || !bank.logo.trim()) return false;
  if (typeof bank.url !== "string" || !bank.url.trim()) return false;
  return true;
}

export default function SfpBankPicker({ paymentUrl, onBack }: SfpBankPickerProps) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<BankListState | null>(null);
  const safePayment = safePaymentUrl(paymentUrl);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const current = loaded !== null && loaded.payment === safePayment ? loaded : null;
  const loading = current === null;
  const failed = current !== null && current.failed;
  const sourceBanks: SfpBank[] = current !== null ? current.banks : EMPTY_BANKS;
  const filteredBanks = useMemo(
    () =>
      normalizedQuery
        ? sourceBanks.filter((bank) => bank.name.toLocaleLowerCase().includes(normalizedQuery))
        : sourceBanks,
    [sourceBanks, normalizedQuery],
  );

  useEffect(() => {
    if (safePayment === "#") return;

    const controller = new AbortController();

    void fetch("/api/sfp/banks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentUrl: safePayment, platform: getPlatform() }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("SFP bank list is unavailable");
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null) {
          throw new Error("Invalid SFP bank list");
        }
        const values = (result as Record<string, unknown>).banks;
        if (!Array.isArray(values)) throw new Error("Invalid SFP bank list");
        const loadedBanks = values.filter(isSfpBank);
        setLoaded({ payment: safePayment, banks: loadedBanks, failed: false });
      })
      .catch((error: unknown) => {
        if ((error as { name?: unknown })?.name === "AbortError") return;
        setLoaded({ payment: safePayment, banks: [], failed: true });
      });

    return () => controller.abort();
  }, [safePayment]);

  if (safePayment === "#") {
    return <p className="text-secondary">{t("texts.sfp_banks_invalid")}</p>;
  }

  return (
    <div className="payment-qr__banks">
      <h3 className="text-center">{t("texts.sfp_banks_title")}</h3>
      <p className="text-secondary text-center">{t("texts.sfp_banks_subtitle")}</p>
      {!loading && !failed && (
        <label className="sfp-banks__search">
          <span className="text-secondary">{t("texts.sfp_banks_search")}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("texts.sfp_banks_search")}
            autoComplete="off"
          />
        </label>
      )}
      {loading ? (
        <p className="text-secondary text-center" role="status">
          {t("texts.loading")}
        </p>
      ) : failed ? (
        <p className="text-secondary text-center" role="status">
          {t("texts.sfp_banks_unavailable")}
        </p>
      ) : filteredBanks.length ? (
        <div className="sfp-banks">
          {filteredBanks.map((bank) => (
            <a
              key={bank.url}
              href={bank.url}
              target="_blank"
              rel="noopener noreferrer"
              className="card tariff-card sfp-bank"
            >
              <div className="tariff-card__body sfp-bank__body">
                <Image
                  unoptimized
                  src={bank.logo}
                  alt={bank.name}
                  width={40}
                  height={40}
                  className="sfp-bank__logo"
                />
                <div className="tariff-card__name sfp-bank__name">{bank.name}</div>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <p className="text-secondary text-center" role="status">
          {t("texts.sfp_banks_empty")}
        </p>
      )}
      <p className="payment-qr__hint">{t("texts.sfp_banks_hint")}</p>
      <a className="button" href={safePayment} target="_blank" rel="noopener noreferrer">
        {t("texts.sfp_banks_open_fallback")}
      </a>
      <button type="button" className="button" onClick={() => onBack?.()}>
        {t("buttons.back")}
      </button>
    </div>
  );
}
