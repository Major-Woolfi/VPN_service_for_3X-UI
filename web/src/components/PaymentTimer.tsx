"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { checkoutTimeLeftSeconds, formatCheckoutCountdown } from "@/lib/payment";

interface PaymentTimerProps {
  expiresAt: string | null;
  serverTime: string | null;
  onExpire?: () => void;
}

export default function PaymentTimer({ expiresAt, serverTime, onExpire }: PaymentTimerProps) {
  const { t } = useLanguage();
  const [seconds, setSeconds] = useState(() => checkoutTimeLeftSeconds(expiresAt, serverTime));
  const onExpireRef = useRef(onExpire);
  const expiredRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!expiresAt) return;

    const expiresMs = Date.parse(expiresAt);
    if (!Number.isFinite(expiresMs)) return;

    const serverMs = serverTime ? Date.parse(serverTime) : Number.NaN;

    let clientAnchor = Date.now();
    let monotonicAnchor = performance.now();
    const serverOffset = Number.isFinite(serverMs) ? serverMs - clientAnchor : 0;
    expiredRef.current = false;

    const tick = () => {
      const elapsed = performance.now() - monotonicAnchor;
      const synchronizedNow = clientAnchor + elapsed + serverOffset;
      const next = Math.max(0, Math.ceil((expiresMs - synchronizedNow) / 1000));
      setSeconds((current) => (current === next ? current : next));
      if (next === 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpireRef.current?.();
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    const onVisibilityChange = () => {
      if (document.hidden) return;
      clientAnchor = Date.now();
      monotonicAnchor = performance.now();
      tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [expiresAt, serverTime]);

  if (!expiresAt) return null;

  return (
    <p className="payment-qr__timer" aria-live="polite">
      {t("texts.checkout_time_left")}: <strong>{formatCheckoutCountdown(seconds)}</strong>
    </p>
  );
}
