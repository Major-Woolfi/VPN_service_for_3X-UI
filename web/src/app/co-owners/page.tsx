"use client";

import Header from "@/components/Header";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCopyToClipboard } from "@/app/hooks/useCopyToClipboard";
import { useAuth } from "@/contexts/AuthContext";
import {
  ApiError,
  getCoOwnerPayments,
  getCoOwnerProfile,
  getCoOwnerUsers,
  importCoOwnerCsv,
  rotateCoOwnerLink,
} from "@/lib/api";
import { buildCsv, downloadCsv, fileToBase64 } from "@/lib/csv";
import { getErrorMessage } from "@/lib/error";
import { useLanguage } from "@/contexts/LanguageContext";
import type { CoOwnerPaymentItem, CoOwnerProfileResponse, CoOwnerUserListItem } from "@/lib/types";
import { useRouter } from "next/navigation";

const CSV_MAX_BYTES = 1024 * 1024;

const EXPORT_COLUMNS = [
  "user_id",
  "telegram_id",
  "username",
  "join_date",
  "has_subscription",
  "subscription_id",
  "vpn_url",
  "expiry_sub_datatime",
  "ref_by",
] as const;

type ExportColumn = (typeof EXPORT_COLUMNS)[number];

const COLUMN_LABEL_KEYS: Record<ExportColumn, string> = {
  user_id: "texts.user_id",
  telegram_id: "texts.co_owner_telegram_id",
  username: "texts.co_owner_nickname",
  join_date: "texts.co_owner_join_date",
  has_subscription: "texts.subscription_status",
  subscription_id: "texts.co_owner_subscription_id",
  vpn_url: "texts.co_owner_vpn_url",
  expiry_sub_datatime: "texts.co_owner_expiry",
  ref_by: "texts.co_owner_ref_by",
};

function readStringValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

export default function CoOwnersPage() {
  const { loading: authLoading, user } = useAuth();
  const router = useRouter();
  const { t, lang } = useLanguage();
  const { copy: copyToClipboard, copied } = useCopyToClipboard();

  const [profile, setProfile] = useState<CoOwnerProfileResponse | null>(null);
  const [users, setUsers] = useState<CoOwnerUserListItem[]>([]);
  const [payments, setPayments] = useState<CoOwnerPaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [Error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [usersLoading, setUsersLoading] = useState(false);
  const requestRef = useRef(0);

  const [rotating, setRotating] = useState(false);

  const [selected, setSelected] = useState<Record<ExportColumn, boolean>>(() => {
    const initial = {} as Record<ExportColumn, boolean>;
    for (const column of EXPORT_COLUMNS) initial[column] = column !== "subscription_id";
    return initial;
  });

  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isCoOwner = Boolean(user?.is_coowner);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/co-owners");
      return;
    }
    if (!isCoOwner) {
      router.replace("/profile");
    }
  }, [authLoading, isCoOwner, router, user]);

  const loadAll = useCallback(async () => {
    try {
      const [profileData, usersData, paymentsData] = await Promise.all([
        getCoOwnerProfile(),
        getCoOwnerUsers(),
        getCoOwnerPayments(),
      ]);
      setProfile(profileData);
      setUsers(usersData.users);
      setPayments(paymentsData.payments);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isCoOwner) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadAll();
    });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isCoOwner, loadAll]);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(id);
  }, [searchTerm]);

  const loadUsers = useCallback(async () => {
    if (!isCoOwner) return;
    const requestId = ++requestRef.current;
    setUsersLoading(true);
    try {
      const data = await getCoOwnerUsers(debouncedSearch);
      if (requestId !== requestRef.current) return;
      setUsers(data.users);
    } catch (err) {
      if (requestId === requestRef.current) setActionError(getErrorMessage(err));
    } finally {
      if (requestId === requestRef.current) setUsersLoading(false);
    }
  }, [debouncedSearch, isCoOwner]);

  useEffect(() => {
    if (loading || !isCoOwner) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadUsers();
    });
    return () => {
      cancelled = true;
    };
  }, [isCoOwner, loadUsers, loading]);

  const handleRotate = async () => {
    if (!window.confirm(t("texts.co_owner_link_rotate_confirm"))) return;
    setRotating(true);
    setActionError("");
    setNotice("");
    try {
      const data = await rotateCoOwnerLink();
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ref_code: data.ref_code,
              telegram_link: data.telegram_link,
              web_link: data.web_link,
            }
          : prev,
      );
      setNotice(t("texts.co_owner_link_rotated"));
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setRotating(false);
    }
  };

  const selectedColumns = useMemo(
    () => EXPORT_COLUMNS.filter((column) => selected[column]),
    [selected],
  );

  const handleExport = () => {
    const rows = users.map((row) =>
      selectedColumns.map((column) => {
        if (column === "has_subscription") return row.has_subscription ? "1" : "0";
        return readStringValue(row[column]);
      }),
    );
    const headers = selectedColumns.map((column) => column);
    downloadCsv(buildCsv(rows, headers), "co_owners.csv");
  };

  const handleToggleColumn = (column: ExportColumn) => {
    setSelected((prev) => ({ ...prev, [column]: !prev[column] }));
  };

  const handleSelectAll = (value: boolean) => {
    const next = {} as Record<ExportColumn, boolean>;
    for (const column of EXPORT_COLUMNS) next[column] = value;
    setSelected(next);
  };

  const acceptFile = (file: File | null | undefined): void => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setPickedFile(null);
      setActionError(t("texts.csv_import_invalid_type"));
      return;
    }
    if (file.size === 0 || file.size > CSV_MAX_BYTES) {
      setPickedFile(null);
      setActionError(t("texts.csv_import_too_large"));
      return;
    }
    setActionError("");
    setPickedFile(file);
  };

  const handleImport = async () => {
    if (!pickedFile || importing) return;
    setImporting(true);
    setActionError("");
    setNotice("");
    setImportErrors([]);
    try {
      const content = await fileToBase64(pickedFile);
      const data = await importCoOwnerCsv(pickedFile.name, content);
      setNotice(
        t("texts.csv_import_success", {
          updated: data.updated,
          created: data.created,
        }),
      );
      const messages = Array.isArray(data.errors)
        ? data.errors.slice(0, 20).map((item) => {
            const code = readStringValue(item.code);
            const row = readStringValue(item.row);
            const params = (item.params ?? {}) as Record<string, string | number>;
            const key = code ? `texts.api_${code}` : "";
            const text = key ? t(key, params) : "";
            return row ? `${t("texts.user_id")} ${row}: ${text}` : text;
          })
        : [];
      setImportErrors(messages.filter(Boolean));
      setPickedFile(null);
      void loadAll();
      void loadUsers();
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.payload.errors)) {
        const messages = (err.payload.errors as Record<string, unknown>[])
          .slice(0, 20)
          .map((item) => {
            const code = readStringValue(item.code);
            const row = readStringValue(item.row);
            const params = (item.params ?? {}) as Record<string, string | number>;
            const key = code ? `texts.api_${code}` : "";
            const text = key ? t(key, params) : "";
            return row ? `${t("texts.user_id")} ${row}: ${text}` : text;
          });
        setImportErrors(messages.filter(Boolean));
      }
      setActionError(getErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const formatDate = (value: string): string => {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(lang);
  };

  if (authLoading || loading || !user) {
    return (
      <>
        <Header currentPage="/co-owners" />
        <main>
          <div className="profile">
            <div className="pinned-section">
              <p>{t("texts.loading")}</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (Error) {
    return (
      <>
        <Header currentPage="/co-owners" />
        <main>
          <div className="profile">
            <div className="profile-header no-avatar">
              <div className="profile-info">
                <h1 className="profile-name">{t("texts.error")}</h1>
                <p style={{ color: "var(--danger)" }}>{Error}</p>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  const commissionPercent = profile?.commission_percent ?? 0;

  return (
    <>
      <Header currentPage="/co-owners" />
      <main>
        <div className="profile co-owners-page">
          <div className="profile-header no-avatar co-owners-header">
            <div className="profile-info">
              <h1 className="profile-name">{t("texts.co_owners_title")}</h1>
              <p className="profile-username">{t("texts.co_owner_subtitle")}</p>
            </div>
          </div>

          {(actionError || notice) && (
            <div
              className={actionError ? "error-message" : "info-block"}
              role={actionError ? "alert" : "status"}
              aria-live="polite"
            >
              {actionError || notice}
            </div>
          )}

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_profile")}</h2>
              <Link href="/co-owners/stats">{t("texts.stats")}</Link>
            </div>
            <div className="co-owner-info-grid">
              <div className="csv-field-grid">
                <span className="csv-field">{t("texts.co_owner_nickname")}</span>
                <span className="csv-field">{profile?.nickname || "-"}</span>
                <span className="csv-field">{t("texts.co_owner_ref_code")}</span>
                <span className="csv-field">{profile?.ref_code || "-"}</span>
                <span className="csv-field">{t("texts.co_owner_commission_percent")}</span>
                <span className="csv-field">{`${commissionPercent}%`}</span>
                <span className="csv-field">{t("texts.co_owner_expiry")}</span>
                <span className="csv-field">{formatDate(profile?.expiry ?? "")}</span>
              </div>
              <div className="csv-panel-actions">
                <button
                  type="button"
                  className="csv-btn"
                  onClick={handleRotate}
                  disabled={rotating}
                >
                  {rotating ? t("buttons.rotating_link") : t("buttons.rotate_link")}
                </button>
              </div>
            </div>
            <div className="csv-panel">
              <div className="csv-panel-header">
                <span className="csv-panel-title">{t("texts.co_owner_telegram_link")}</span>
              </div>
              <p className="csv-hint">{profile?.telegram_link || "-"}</p>
              <div className="csv-panel-actions">
                <button
                  type="button"
                  className="csv-btn-ghost"
                  onClick={() => void copyToClipboard(profile?.telegram_link ?? "")}
                  disabled={!profile?.telegram_link}
                >
                  {copied === (profile?.telegram_link ?? "")
                    ? t("buttons.copied")
                    : t("buttons.copy")}
                </button>
              </div>
            </div>
            <div className="csv-panel">
              <div className="csv-panel-header">
                <span className="csv-panel-title">{t("texts.co_owner_web_link")}</span>
              </div>
              <p className="csv-hint">{profile?.web_link || "-"}</p>
              <div className="csv-panel-actions">
                <button
                  type="button"
                  className="csv-btn-ghost"
                  onClick={() => void copyToClipboard(profile?.web_link ?? "")}
                  disabled={!profile?.web_link}
                >
                  {copied === (profile?.web_link ?? "") ? t("buttons.copied") : t("buttons.copy")}
                </button>
              </div>
            </div>
          </section>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.csv_import_title")}</h2>
              <span className="co-owners-count">
                {`${users.length} ${t("texts.csv_import_rows")}`}
              </span>
            </div>
            <div className="co-owners-tools">
              <div className="csv-panel">
                <div className="csv-panel-header">
                  <span className="csv-panel-title">{t("texts.csv_export_title")}</span>
                  <div className="csv-panel-actions">
                    <button
                      type="button"
                      className="csv-btn-ghost"
                      onClick={() => handleSelectAll(true)}
                    >
                      {t("buttons.csv_select_all")}
                    </button>
                    <button
                      type="button"
                      className="csv-btn-ghost"
                      onClick={() => handleSelectAll(false)}
                    >
                      {t("buttons.csv_clear_all")}
                    </button>
                  </div>
                </div>
                <div className="csv-field-grid">
                  {EXPORT_COLUMNS.map((column) => (
                    <label key={column} className="checkbox-wrapper">
                      <input
                        type="checkbox"
                        checked={selected[column]}
                        onChange={() => handleToggleColumn(column)}
                      />
                      <span className="checkbox-custom" />
                      <span>{t(COLUMN_LABEL_KEYS[column])}</span>
                    </label>
                  ))}
                </div>
                <p className="csv-hint">{t("texts.csv_export_hint")}</p>
                <button
                  type="button"
                  className={`csv-btn${selectedColumns.length === 0 ? " csv-btn--disabled" : ""}`}
                  onClick={handleExport}
                  disabled={selectedColumns.length === 0}
                >
                  {t("buttons.download_csv")}
                </button>
              </div>
              <div
                className={`csv-dropzone${dragActive ? " csv-dropzone--active" : ""}${
                  importing ? " csv-dropzone--busy" : ""
                }`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragActive(false);
                  acceptFile(event.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={t("texts.csv_import_panel_title")}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="csv-file-input"
                  onChange={(event) => acceptFile(event.target.files?.[0])}
                />
                <div className="csv-dropzone-body">
                  <span className="csv-panel-title">
                    {dragActive ? t("texts.csv_import_active") : t("texts.csv_import_panel_title")}
                  </span>
                  <p className="csv-hint">{t("texts.csv_import_hint")}</p>
                  {pickedFile && (
                    <p className="csv-hint">
                      {`${t("texts.csv_import_selected")} ${pickedFile.name}`}
                    </p>
                  )}
                  <button
                    type="button"
                    className="csv-btn csv-btn--block"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleImport();
                    }}
                    disabled={!pickedFile || importing}
                  >
                    {importing ? t("buttons.csv_import_busy") : t("buttons.csv_import_choose")}
                  </button>
                </div>
              </div>
            </div>
            {importErrors.length > 0 && (
              <ul className="csv-hint" style={{ margin: 0, paddingLeft: "18px" }}>
                {importErrors.map((message, index) => (
                  <li key={`${message}-${index}`}>{message}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.co_owner_users")}</h2>
              <span className="co-owners-count">
                {`${users.length} ${t("texts.csv_import_rows")}`}
              </span>
            </div>
            <p className="co-owners-search">
              <input
                type="text"
                aria-label={t("texts.search_placeholder")}
                placeholder={t("texts.search_placeholder")}
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="faq-search-input"
              />
            </p>
            {usersLoading && <p className="text-secondary">{t("texts.loading")}</p>}
            <div className="data-table-wrap co-owners-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("texts.user_id")}</th>
                    <th>{t("texts.co_owner_telegram_id")}</th>
                    <th>{t("texts.co_owner_nickname")}</th>
                    <th>{t("texts.co_owner_join_date")}</th>
                    <th>{t("texts.subscription_status")}</th>
                    <th>{t("texts.co_owner_expiry")}</th>
                    <th>{t("texts.co_owner_vpn_url")}</th>
                    <th>{t("texts.co_owner_ref_by")}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 && (
                    <tr>
                      <td className="co-owners-empty" colSpan={EXPORT_COLUMNS.length - 1}>
                        {t("texts.no_data")}
                      </td>
                    </tr>
                  )}
                  {users.map((row) => (
                    <tr key={row.user_id}>
                      <td className="data-num" data-label={t("texts.user_id")}>
                        {row.user_id}
                      </td>
                      <td className="data-num" data-label={t("texts.co_owner_telegram_id")}>
                        {row.telegram_id || "-"}
                      </td>
                      <td data-label={t("texts.co_owner_nickname")}>{row.username || "-"}</td>
                      <td data-label={t("texts.co_owner_join_date")}>
                        {formatDate(row.join_date)}
                      </td>
                      <td data-label={t("texts.subscription_status")}>
                        {row.has_subscription ? t("texts.status_active") : t("texts.no")}
                      </td>
                      <td data-label={t("texts.co_owner_expiry")}>
                        {formatDate(row.expiry_sub_datatime)}
                      </td>
                      <td data-label={t("texts.co_owner_vpn_url")}>
                        <span className="csv-url-value" title={row.vpn_url || undefined}>
                          {row.vpn_url || "-"}
                        </span>
                      </td>
                      <td className="data-num" data-label={t("texts.co_owner_ref_by")}>
                        {row.ref_by || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="co-owners-card">
            <div className="co-owners-card-header">
              <h2>{t("texts.payments")}</h2>
              <span className="co-owners-count">{String(payments.length)}</span>
            </div>
            <div className="data-table-wrap co-owners-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("texts.co_owner_date")}</th>
                    <th>{t("texts.user_id")}</th>
                    <th>{t("texts.amount")}</th>
                    <th>{t("texts.co_owner_commission")}</th>
                    <th>{t("texts.co_owner_method")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 && (
                    <tr>
                      <td className="co-owners-empty" colSpan={5}>
                        {t("texts.no_data")}
                      </td>
                    </tr>
                  )}
                  {payments.map((row) => (
                    <tr key={row.payment_id || `${row.uid}-${row.timestamp}`}>
                      <td data-label={t("texts.co_owner_date")}>{formatDate(row.timestamp)}</td>
                      <td className="data-num" data-label={t("texts.user_id")}>
                        {row.uid}
                      </td>
                      <td className="data-num" data-label={t("texts.amount")}>
                        {`${row.amount} ${t("texts.currency_rub")}`}
                      </td>
                      <td className="data-num" data-label={t("texts.co_owner_commission")}>
                        {`${row.commission} ${t("texts.currency_rub")}`}
                      </td>
                      <td data-label={t("texts.co_owner_method")}>{row.method || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
