"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { useLanguage } from "@/contexts/LanguageContext";

export default function AdminRootPage() {
  const router = useRouter();
  const { t } = useLanguage();

  useEffect(() => {
    router.replace("/admin/health");
  }, [router]);

  return (
    <>
      <Header currentPage="/admin" />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.loading")}</h1>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
