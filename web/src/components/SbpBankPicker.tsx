"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { SbpBank } from "@/lib/sbp-banks";
import { safePaymentUrl } from "@/lib/safe-next";

interface SbpBankPickerProps {
  paymentUrl: string;
  onBack?: () => void;
}

type SbpPlatform = "android" | "ios" | "desktop";

const EMPTY_BANKS: SbpBank[] = [];

type BankListState = {
  payment: string;
  banks: SbpBank[];
  failed: boolean;
};

function getPlatform(): SbpPlatform {
  const userAgent = navigator.userAgent;
  const isIPad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;

  if (/iphone|ipad|ipod/i.test(userAgent) || isIPad) return "ios";
  if (/android/i.test(userAgent)) return "android";
  return "desktop";
}

function isSbpBank(value: unknown): value is SbpBank {
  if (typeof value !== "object" || value === null) return false;
  const bank = value as Record<string, unknown>;
  if (typeof bank.name !== "string" || !bank.name.trim()) return false;
  if (typeof bank.logo !== "string" || typeof bank.url !== "string") return false;
  if (!/^https:\/\//i.test(bank.url) && !/^bank\d{12}:/i.test(bank.url)) return false;
  return true;
}

export default function SbpBankPicker({ paymentUrl, onBack }: SbpBankPickerProps) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<BankListState | null>(null);
  const safePayment = safePaymentUrl(paymentUrl);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const current = loaded !== null && loaded.payment === safePayment ? loaded : null;
  const loading = current === null;
  const failed = current !== null && current.failed;
  const sourceBanks: SbpBank[] = current !== null ? current.banks : EMPTY_BANKS;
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

    void fetch("/api/sbp/banks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentUrl: safePayment, platform: getPlatform() }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("SBP bank list is unavailable");
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null) {
          throw new Error("Invalid SBP bank list");
        }
        const values = (result as Record<string, unknown>).banks;
        if (!Array.isArray(values)) throw new Error("Invalid SBP bank list");
        const loadedBanks = values.filter(isSbpBank);
        setLoaded({ payment: safePayment, banks: loadedBanks, failed: false });
      })
      .catch((error: unknown) => {
        if ((error as { name?: unknown })?.name === "AbortError") return;
        setLoaded({ payment: safePayment, banks: [], failed: true });
      });

    return () => controller.abort();
  }, [safePayment]);

  if (safePayment === "#") {
    return <p className="text-secondary">{t("texts.sbp_banks_invalid")}</p>;
  }

  return (
    <div className="payment-qr__banks">
      <h3 className="text-center">{t("texts.sbp_banks_title")}</h3>
      <p className="text-secondary text-center">{t("texts.sbp_banks_subtitle")}</p>
      {!loading && !failed && (
        <label className="sbp-banks__search">
          <span className="text-secondary">{t("texts.sbp_banks_search")}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("texts.sbp_banks_search")}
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
          {t("texts.sbp_banks_unavailable")}
        </p>
      ) : filteredBanks.length ? (
        <div className="sbp-banks">
          {filteredBanks.map((bank) => (
            <a
              key={bank.url}
              href={bank.url}
              className="card tariff-card sbp-bank"
              onClick={() => {
                if (!/^bank\d{12}:/i.test(bank.url)) return;
                window.setTimeout(() => {
                  if (document.visibilityState === "visible") {
                    window.location.assign(safePayment);
                  }
                }, 1800);
              }}
            >
              <div className="tariff-card__body sbp-bank__body">
                <Image
                  unoptimized
                  src={bank.logo}
                  alt={bank.name}
                  width={40}
                  height={40}
                  className="sbp-bank__logo"
                />
                <div className="tariff-card__name sbp-bank__name">{bank.name}</div>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <p className="text-secondary text-center" role="status">
          {t("texts.sbp_banks_empty")}
        </p>
      )}
      <p className="payment-qr__hint">{t("texts.sbp_banks_hint")}</p>
      <a className="button" href={safePayment} target="_blank" rel="noopener noreferrer">
        {t("texts.sbp_banks_open_fallback")}
      </a>
      <button type="button" className="button" onClick={() => onBack?.()}>
        {t("buttons.back")}
      </button>
    </div>
  );
}
