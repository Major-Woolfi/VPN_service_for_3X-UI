"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCoOwnerUsers, importCoOwnerCsv } from "@/lib/api";
import { getErrorMessage } from "@/lib/error";
import { formatLocalizedDate } from "@/lib/i18n";
import type { CoOwnerUser, CoOwnerUsersResponse } from "@/lib/types";

type CoOwnerField = keyof CoOwnerUser;

const USER_FIELDS: readonly { key: CoOwnerField; labelKey: string }[] = [
  { key: "user_id", labelKey: "texts.user_id" },
  { key: "telegram_id", labelKey: "texts.telegram_id_label" },
  { key: "join_date", labelKey: "texts.co_owner_join_date" },
  { key: "username", labelKey: "texts.telegram_username_label" },
  { key: "has_subscription", labelKey: "texts.subscription" },
  { key: "subscription_id", labelKey: "texts.co_owner_subscription_id" },
  { key: "vpn_url", labelKey: "texts.co_owner_vpn_url" },
  { key: "expiry_sub_datatime", labelKey: "texts.co_owner_expiry" },
  { key: "ref_by", labelKey: "texts.co_owner_ref_by" },
];

const ALL_FIELDS = new Set<CoOwnerField>(USER_FIELDS.map((field) => field.key));

const WEB_CSV_MAX_BYTES = 1 * 1024 * 1024;

function apiResultCode(value: unknown, fallback: string): string {
  const code = String(value ?? "");
  return /^[a-z0-9_]+$/.test(code) ? code : fallback;
}

function escapeCsv(value: CoOwnerUser[CoOwnerField]): string {
  const raw = typeof value === "boolean" ? (value ? "1" : "0") : String(value ?? "");
  const text = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function renderCell(
  value: CoOwnerUser[CoOwnerField],
  field: CoOwnerField,
  t: (key: string) => string,
  lang: string,
) {
  if (field === "has_subscription") {
    return value ? t("texts.status_active") : t("texts.no");
  }
  if (field === "vpn_url") {
    return String(value || "") || "-";
  }
  if (field === "join_date" || field === "expiry_sub_datatime") {
    return formatLocalizedDate(String(value || ""), lang);
  }
  if (typeof value === "number") {
    return value || "-";
  }
  return String(value || "") || "-";
}

export default function CoOwnersPage() {
  const { user, loading: authLoading } = useAuth();
  const { t, lang } = useLanguage();
  const router = useRouter();

  const [users, setUsers] = useState<CoOwnerUsersResponse | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedFields, setSelectedFields] = useState<Set<CoOwnerField>>(
    () => new Set(ALL_FIELDS),
  );
  const [isImporting, setIsImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importLockRef = useRef(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    const resetDrag = () => {
      dragDepthRef.current = 0;
      setDragActive(false);
    };
    const onWindowDrop = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
      resetDrag();
    };
    window.addEventListener("dragend", resetDrag);
    window.addEventListener("drop", onWindowDrop);
    return () => {
      window.removeEventListener("dragend", resetDrag);
      window.removeEventListener("drop", onWindowDrop);
    };
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(id);
  }, [searchTerm]);

  useEffect(() => {
    if (authLoading) return;
    if (!user?.user_id) {
      router.replace("/login?next=/co-owners");
      return;
    }
    if (!user.is_coowner) {
      router.replace("/profile");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (!cancelled) {
          setMessage("");
          setIsError(false);
        }
        const result = await getCoOwnerUsers(debouncedSearch);
        if (!cancelled) setUsers(result);
      } catch (err) {
        if (!cancelled) {
          setMessage(getErrorMessage(err));
          setIsError(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, debouncedSearch, router, user?.is_coowner, user?.user_id]);

  const toggleField = (field: CoOwnerField) => {
    setSelectedFields((current) => {
      const next = new Set(current);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  };

  const visibleFields = USER_FIELDS.filter((field) => selectedFields.has(field.key));

  const handleDownload = () => {
    if (!users) return;
    const fields = visibleFields;
    if (!fields.length) return;
    const rows = [
      fields.map((field) => escapeCsv(field.key)).join(","),
      ...users.users.map((item) => fields.map((field) => escapeCsv(item[field.key])).join(",")),
    ];
    const blob = new Blob([`\uFEFF${rows.join("\r\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "co-owner-users.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const resetImportInput = () => {
    if (importInputRef.current) importInputRef.current.value = "";
  };

  const handleImport = async (file: File | undefined) => {
    if (!file || importLockRef.current || isImporting) return;
    importLockRef.current = true;
    try {
      if (!file.name.toLowerCase().endsWith(".csv")) {
        setMessage(t("texts.csv_import_invalid_type"));
        setIsError(true);
        setImportFileName("");
        resetImportInput();
        return;
      }
      if (file.size <= 0 || file.size > WEB_CSV_MAX_BYTES) {
        setMessage(t("texts.csv_import_too_large"));
        setIsError(true);
        setImportFileName("");
        resetImportInput();
        return;
      }

      setIsImporting(true);
      setImportFileName(file.name);
      setMessage("");
      setIsError(false);
      try {
        const result = await importCoOwnerCsv(file);
        const items = Array.isArray(result.items) ? result.items : [];
        const errors = Array.isArray(result.errors) ? result.errors : [];
        const completed = result.code === "csv_import_completed";
        setIsError(!completed);
        const lines: string[] = [
          completed
            ? t("texts.csv_import_success", {
                updated: result.updated,
                created: result.created,
              })
            : t(`texts.api_${apiResultCode(result.code, "csv_import_failed")}`, {
                count: result.error_count,
                ...(result.params ?? {}),
              }),
        ];
        for (const item of items) {
          lines.push(t("texts.api_csv_import_item", { user: item.uid, url: item.url }));
        }
        for (const error of errors) {
          const params: Record<string, string | number> = {
            ...(error.row === undefined ? {} : { row: error.row }),
            ...(error.params ?? {}),
          };
          lines.push(t(`texts.api_${apiResultCode(error.code, "csv_import_failed")}`, params));
        }
        setMessage(lines.join("\n"));
        try {
          setUsers(await getCoOwnerUsers(debouncedSearch));
        } catch {
          // Результат импорта важнее ошибки обновления таблицы.
        }
      } catch (err) {
        setMessage(getErrorMessage(err));
        setIsError(true);
      } finally {
        setIsImporting(false);
        setImportFileName("");
        resetImportInput();
      }
    } finally {
      importLockRef.current = false;
    }
  };

  return (
    <>
      <Header currentPage="/co-owners" />
      <main>
        <div className="profile co-owners-page">
          <div className="profile-header co-owners-header">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.co_owners_title")}</h1>
              <p className="profile-username">{t("texts.co_owner_subtitle")}</p>
            </div>
          </div>

          <section className="co-owners-card fade-in">
            {message ? (
              <div
                className={isError ? "error-message" : "success-message"}
                role={isError ? "alert" : "status"}
                aria-live={isError ? "assertive" : "polite"}
                style={{ whiteSpace: "pre-line" }}
              >
                {message}
              </div>
            ) : null}

            <div className="co-owners-card-header">
              <h2>{t("texts.csv_import_title")}</h2>
            </div>

            <div className="co-owners-tools">
              <div className="csv-panel">
                <div className="csv-panel-header">
                  <strong className="csv-panel-title">{t("texts.csv_export_title")}</strong>
                  <div className="csv-panel-actions">
                    <button
                      type="button"
                      className="csv-btn-ghost"
                      onClick={() => setSelectedFields(new Set(ALL_FIELDS))}
                    >
                      {t("buttons.csv_select_all")}
                    </button>
                    <button
                      type="button"
                      className="csv-btn-ghost"
                      onClick={() => setSelectedFields(new Set<CoOwnerField>())}
                    >
                      {t("buttons.csv_clear_all")}
                    </button>
                  </div>
                </div>
                <div className="csv-field-grid">
                  {USER_FIELDS.map((field) => (
                    <label key={field.key} className="csv-field">
                      <input
                        type="checkbox"
                        checked={selectedFields.has(field.key)}
                        onChange={() => toggleField(field.key)}
                      />
                      <span>{t(field.labelKey)}</span>
                    </label>
                  ))}
                </div>
                <p className="csv-hint">{t("texts.csv_export_hint")}</p>
                <div className="csv-panel-actions">
                  <button
                    type="button"
                    className="csv-btn csv-btn--block"
                    onClick={handleDownload}
                    disabled={selectedFields.size === 0 || !users}
                  >
                    {t("buttons.download_csv")}
                  </button>
                </div>
              </div>

              <div
                className={`csv-dropzone${dragActive ? " csv-dropzone--active" : ""}${
                  isImporting ? " csv-dropzone--busy" : ""
                }`}
                onDragEnter={(event) => {
                  event.preventDefault();
                  if (isImporting) return;
                  dragDepthRef.current += 1;
                  setDragActive(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (isImporting) return;
                  dragDepthRef.current = Math.max(1, dragDepthRef.current);
                  setDragActive(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
                  if (dragDepthRef.current === 0) setDragActive(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  dragDepthRef.current = 0;
                  setDragActive(false);
                  void handleImport(event.dataTransfer.files[0]);
                }}
              >
                <div className="csv-dropzone-body">
                  <strong className="csv-panel-title">{t("texts.csv_import_panel_title")}</strong>
                  <p className="csv-hint">
                    {dragActive
                      ? t("texts.csv_import_active")
                      : importFileName
                        ? `${t("texts.csv_import_selected")} ${importFileName}`
                        : t("texts.csv_import_hint")}
                  </p>
                </div>
                <input
                  id="co-owner-csv-import"
                  ref={importInputRef}
                  className="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  aria-label={t("buttons.csv_import_choose")}
                  disabled={isImporting}
                  onChange={(event) => void handleImport(event.target.files?.[0])}
                />
                <label
                  className={`csv-btn csv-btn--block${isImporting ? " csv-btn--disabled" : ""}`}
                  htmlFor="co-owner-csv-import"
                  aria-disabled={isImporting}
                  onClick={(event) => {
                    if (isImporting) event.preventDefault();
                  }}
                >
                  {isImporting ? t("buttons.csv_import_busy") : t("buttons.csv_import_choose")}
                </label>
              </div>
            </div>
          </section>

          <section className="co-owners-card fade-in delay-1">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_users")}</h2>
              {users ? (
                <span className="co-owners-count">
                  {users.total} {t("texts.csv_import_rows")}
                </span>
              ) : null}
            </div>

            <input
              type="text"
              aria-label={t("texts.search_placeholder")}
              placeholder={t("texts.search_placeholder")}
              value={searchTerm}
              maxLength={64}
              onChange={(event) => setSearchTerm(event.target.value.slice(0, 64))}
              className="faq-search-input co-owners-search"
            />

            <div className="data-table-wrap co-owners-table">
              <table className="data-table">
                <thead>
                  <tr>
                    {visibleFields.map((field) => (
                      <th
                        key={field.key}
                        className={field.key === "vpn_url" ? "csv-col-url" : undefined}
                      >
                        {t(field.labelKey)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(users?.users ?? []).map((item) => (
                    <tr key={item.user_id}>
                      {visibleFields.map((field) => (
                        <td
                          key={field.key}
                          className={
                            field.key === "vpn_url"
                              ? "csv-col-url"
                              : field.key === "user_id" ||
                                  field.key === "telegram_id" ||
                                  field.key === "ref_by"
                                ? "data-num"
                                : undefined
                          }
                          data-label={t(field.labelKey)}
                        >
                          {field.key === "vpn_url" ? (
                            <span className="csv-url-value">
                              {renderCell(item[field.key], field.key, t, lang)}
                            </span>
                          ) : (
                            renderCell(item[field.key], field.key, t, lang)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {users !== null && users.users.length === 0 && (
                    <tr>
                      <td colSpan={Math.max(visibleFields.length, 1)} className="co-owners-empty">
                        {debouncedSearch ? t("texts.search_no_results") : t("texts.no_data")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
