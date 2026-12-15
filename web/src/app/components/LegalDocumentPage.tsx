import Header from "@/components/Header";
import { Constants } from "@/lib/constants";
import { tServer, resolveLanguage, getServerLegalDocument } from "@/lib/i18n-server";
import { getPublicLinksFromFeatures } from "@/lib/api";
import {
  buildContactHrefs,
  buildContactLinks,
  renderLegalContactLinks,
} from "@/lib/legal-contact-links";
import { getFeaturesServer } from "@/lib/server/bot-data";
import { SafeHTML } from "@/components/SafeHTML";
import { cookies, headers } from "next/headers";

type LegalDocType = "offer" | "tos" | "privacy";

interface LegalDocumentPageProps {
  docType: LegalDocType;
  page: string;
}

export default async function LegalDocumentPage({ docType, page }: LegalDocumentPageProps) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const lang = resolveLanguage(
    cookieStore.get(Constants.LANGUAGE_COOKIE)?.value,
    headerStore.get(Constants.ACCEPT_LANGUAGE_HEADER) || undefined,
  );
  const t = (key: string, params?: Record<string, string | number>) => tServer(lang, key, params);
  const copy = getServerLegalDocument(lang, docType);
  const publicLinks = getPublicLinksFromFeatures(await getFeaturesServer());
  const contactHrefs = buildContactHrefs(publicLinks);
  const contactLinks = buildContactLinks(publicLinks, {
    support: t("buttons.contact_support"),
    bot: t("buttons.open_bot"),
    chat: t("buttons.telegram_chat"),
    tiktok: t("buttons.tiktok"),
    youtube: t("buttons.youtube"),
  });

  return (
    <>
      <Header currentPage={`/${page}`} />
      <main>
        <div className="profile">
          <div className="profile-header no-avatar">
            <div className="profile-info">
              <h1 className="profile-name">{copy.title}</h1>
              <p className="profile-username">{copy.subtitle}</p>
            </div>
          </div>

          <div className="pinned-section fade-in">
            <div className="pinned-content">
              <div style={{ marginTop: "16px", lineHeight: "1.6" }}>
                <p
                  style={{
                    color: "var(--text-secondary)",
                    marginBottom: "16px",
                  }}
                >
                  <strong>
                    {t("texts.effective_date", {
                      date: copy.effectiveDate,
                    })}
                  </strong>
                </p>
                {(Array.isArray(copy.sections) ? copy.sections : []).map((section, idx) => (
                  <div key={idx}>
                    <h2 style={{ marginTop: idx === 0 ? "0" : "24px" }}>{section.title}</h2>
                    <div style={{ color: "var(--text-secondary)" }}>
                      <SafeHTML
                        html={renderLegalContactLinks(
                          section.content,
                          contactLinks,
                          contactHrefs,
                          t("texts.legal_contacts_fallback"),
                        )}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
