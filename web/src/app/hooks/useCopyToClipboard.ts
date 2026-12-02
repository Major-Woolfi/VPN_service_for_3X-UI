"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

export function useCopyToClipboard() {
  const { t } = useLanguage();
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState("");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleReset = useCallback((text: string) => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
    }
    setCopied(text);
    setCopyError("");
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      setCopied(null);
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text);
        scheduleReset(text);
        return true;
      } catch {
        let fallbackCopied = false;
        const textArea = document.createElement("textarea");
        try {
          textArea.value = text;
          document.body.appendChild(textArea);
          textArea.select();
          fallbackCopied = document.execCommand("copy");
        } catch {
          fallbackCopied = false;
        } finally {
          textArea.remove();
        }
        if (fallbackCopied) {
          scheduleReset(text);
          return true;
        }
        setCopyError(t("texts.copy_failed"));
        return false;
      }
    },
    [scheduleReset, t],
  );

  return { copy, copied, copyError };
}
