"use client";

import { getCurrentLang, t } from "@/lib/i18n";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang={getCurrentLang()}>
      <body
        style={{
          margin: 0,
          background: "#0a0a0a",
          color: "#f5f5f5",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main style={{ maxWidth: 640, margin: "80px auto", padding: "0 24px" }}>
          <h1 style={{ fontSize: 24, marginBottom: 16 }}>{t("texts.page_error_title")}</h1>
          <p style={{ fontSize: 16, lineHeight: 1.5, marginBottom: 24 }}>
            {t("texts.page_error_text")}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              padding: "10px 18px",
              border: 0,
              borderRadius: 8,
              background: "#3b82f6",
              color: "#ffffff",
              fontSize: 16,
              cursor: "pointer",
            }}
          >
            {t("buttons.retry")}
          </button>
        </main>
      </body>
    </html>
  );
}
