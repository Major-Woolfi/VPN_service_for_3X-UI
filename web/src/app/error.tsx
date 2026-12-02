"use client";

import Link from "next/link";
import { useEffect } from "react";

import { t } from "@/lib/i18n";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error", error);
  }, [error]);

  const linkStyle = {
    padding: "10px 18px",
    border: "1px solid var(--border-color)",
    borderRadius: 8,
    color: "var(--text-primary)",
    fontSize: 16,
    textDecoration: "none",
  } as const;

  return (
    <main style={{ maxWidth: 640, margin: "80px auto", padding: "0 24px" }}>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>{t("texts.page_error_title")}</h1>
      <p style={{ fontSize: 16, lineHeight: 1.5, marginBottom: 24 }}>
        {t("texts.page_error_text")}
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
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
        <Link href="/" style={linkStyle}>
          {t("buttons.main")}
        </Link>
      </div>
    </main>
  );
}
