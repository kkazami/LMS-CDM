"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Shield,
  UserX,
  UserCheck,
  KeyRound,
  Settings,
  Upload,
  Clock,
  Search,
  Download,
  Loader2,
  HardDrive,
  BarChart3,
  RefreshCw,
  AlertCircle,
  X,
  type LucideIcon,
} from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import type { AuditLogEntry, PaginatedResponse } from "@/lib/admin-types";
import { AUDIT_CATEGORIES, auditCategory } from "@/lib/audit-categories";
import { downloadApiFile } from "@/lib/client-download";
import { isReadableError } from '@/lib/readable-error';

interface AuditLogClientProps {
  theme: InstituteTheme;
}

const ACTION_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  ACCOUNT_CREATED: { icon: UserCheck, color: "#10B981" },
  ACCOUNT_UPDATED: { icon: Settings, color: "#6366F1" },
  ACCOUNT_DELETED: { icon: UserX, color: "#EF4444" },
  ACCOUNT_SUSPENSION: { icon: UserX, color: "#EF4444" },
  ACCOUNT_REACTIVATION: { icon: UserCheck, color: "#10B981" },
  ROLE_CHANGE: { icon: Shield, color: "#F59E0B" },
  PASSWORD_RESET: { icon: KeyRound, color: "#8B5CF6" },
  PERMISSION_CHANGE: { icon: Shield, color: "#3B82F6" },
  BULK_IMPORT: { icon: Upload, color: "#06B6D4" },
  PERMISSION_MATRIX_UPDATE: { icon: Shield, color: "#3B82F6" },
  DATABASE_: { icon: HardDrive, color: "#EC4899" },
  SETTINGS_: { icon: Settings, color: "#64748B" },
  REPORT_: { icon: BarChart3, color: "#0EA5E9" },
  AUDIT_LOG_: { icon: FileText, color: "#0EA5E9" },
};

function getActionDisplay(action: string) {
  // Match action prefixes (e.g., ROLE_CHANGE_TO_INSTRUCTOR matches ROLE_CHANGE)
  for (const [key, value] of Object.entries(ACTION_ICONS)) {
    if (action.startsWith(key)) return value;
  }
  return { icon: FileText, color: "#6B7280" };
}

function formatActionLabel(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const controlCls =
  "rounded-xl border border-slate-200 dark:border-[#3D4460] bg-white dark:bg-[#1E2132] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#F0F2F8] outline-none focus-visible:ring-2";

export default function AuditLogClient({ theme }: AuditLogClientProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const filterParams = useCallback(() => {
    const params = new URLSearchParams();
    if (actionFilter) params.set("action", actionFilter);
    if (category) params.set("category", category);
    if (debounced) params.set("q", debounced);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params;
  }, [actionFilter, category, debounced, from, to]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = filterParams();
      params.set("page", page.toString());
      params.set("pageSize", "20");
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? "Could not load the audit log.");
      const data: PaginatedResponse<AuditLogEntry> & { actions?: string[] } = await res.json();
      setLogs(data.data);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.actions) setActions(data.actions);
    } catch (err) {
      setError(isReadableError(err) ? err.message : "Could not load the audit log.");
    } finally {
      setLoading(false);
    }
  }, [page, filterParams]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    setPage(1);
  }, [actionFilter, category, debounced, from, to]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const exportAs = async (format: "csv" | "pdf") => {
    setExporting(format);
    try {
      const params = filterParams();
      params.set("format", format);
      const { fileName, savedTo } = await downloadApiFile(`/api/admin/audit-logs/export?${params.toString()}`, `audit-log.${format}`);
      setNotice({ ok: true, text: savedTo ? `Saved to ${savedTo}` : `Downloaded ${fileName}` });
    } catch (err) {
      setNotice({ ok: false, text: isReadableError(err) ? err.message : "Export failed." });
    } finally {
      setExporting(null);
    }
  };

  const hasFilters = !!(actionFilter || category || query || from || to);
  const visibleActions = category ? actions.filter((a) => auditCategory(a) === category) : actions;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-[#F0F2F8]">Audit Log</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B92A5]">
            Immutable ledger of administrative and security actions. Entries cannot be modified or deleted.
          </p>
        </div>
        <div className="flex gap-2">
          {(["csv", "pdf"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => exportAs(f)}
              disabled={!!exporting || total === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E2132] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting === f ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Download className="h-3.5 w-3.5" aria-hidden />}
              Export {f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-4 shadow-xs">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[11px] font-semibold text-slate-500 dark:text-[#8B92A5]">
          Search
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, email or action"
              className={`${controlCls} w-full pl-8`}
            />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 dark:text-[#8B92A5]">
          Category
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setActionFilter("");
            }}
            className={controlCls}
          >
            <option value="">All categories</option>
            {AUDIT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 dark:text-[#8B92A5]">
          Action
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className={controlCls}>
            <option value="">All actions</option>
            {visibleActions.map((a) => (
              <option key={a} value={a}>
                {formatActionLabel(a)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 dark:text-[#8B92A5]">
          From
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={controlCls} />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 dark:text-[#8B92A5]">
          To
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={controlCls} />
        </label>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setActionFilter("");
              setCategory("");
              setQuery("");
              setFrom("");
              setTo("");
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold"
            style={{ color: theme.colors.primary }}
          >
            <X className="h-3.5 w-3.5" aria-hidden /> Clear filters
          </button>
        )}
        <span className="ml-auto text-xs text-slate-400 dark:text-[#8B92A5]" aria-live="polite">
          {total.toLocaleString()} {total === 1 ? "entry" : "entries"}
        </span>
      </div>

      {/* Timeline */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] shadow-xs overflow-hidden">
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-2 py-14 text-center">
            <AlertCircle className="h-7 w-7 text-red-500" aria-hidden />
            <p className="text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">{error}</p>
            <button type="button" onClick={fetchLogs} className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold" style={{ color: theme.colors.primary }}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Try again
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-0" aria-busy="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-start gap-4 border-b border-slate-100 dark:border-white/5 px-6 py-4">
                <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100 dark:bg-white/5" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 animate-pulse rounded bg-slate-100 dark:bg-white/5" />
                  <div className="h-3 w-32 animate-pulse rounded bg-slate-50 dark:bg-white/[0.02]" />
                </div>
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center text-slate-400 dark:text-slate-500">
            <FileText className="mx-auto h-8 w-8 mb-2 opacity-40" />
            <p className="text-xs font-medium">{hasFilters ? "No entries match these filters." : "No audit entries found."}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {logs.map((log) => {
              const display = getActionDisplay(log.action);
              const Icon = display.icon;
              const open = expanded === log.id;
              const hasMeta = log.metadata && Object.keys(log.metadata).length > 0;
              const when = new Date(log.createdAt);

              return (
                <div key={log.id} className="px-6 py-4 transition-colors hover:bg-slate-50/50 dark:hover:bg-white/[0.02]">
                  <div className="flex items-start gap-4">
                    <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${display.color}15`, color: display.color }}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">{formatActionLabel(log.action)}</span>
                        <span className="rounded-md bg-slate-100 dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-[#8B92A5]">
                          {auditCategory(log.action)}
                        </span>
                        <span className="text-xs text-slate-400 dark:text-[#8B92A5]">
                          by <span className="font-semibold text-slate-700 dark:text-[#F0F2F8]">{log.adminName ?? "System"}</span>
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-[#8B92A5]">
                        <span>
                          Target:{" "}
                          <span className="font-semibold text-slate-700 dark:text-[#F0F2F8]">
                            {log.targetId === log.adminId ? "Self / system" : log.targetName ?? log.targetId}
                          </span>
                        </span>
                        {log.ipAddress && log.ipAddress !== "" && (
                          <span className="rounded-md bg-slate-100 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-[#8B92A5]">
                            {log.ipAddress}
                          </span>
                        )}
                        {hasMeta && (
                          <button
                            type="button"
                            onClick={() => setExpanded(open ? null : log.id)}
                            aria-expanded={open}
                            className="inline-flex cursor-pointer items-center gap-0.5 font-semibold"
                            style={{ color: theme.colors.primary }}
                          >
                            {open ? "Hide details" : "Details"}
                            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
                          </button>
                        )}
                      </div>

                      {hasMeta && !open && (
                        <div className="mt-2 truncate rounded-xl bg-slate-50 dark:bg-[#1E2132] border border-slate-200/50 dark:border-white/5 px-3 py-2 font-mono text-[10px] text-slate-600 dark:text-[#8B92A5]">
                          {JSON.stringify(log.metadata)}
                        </div>
                      )}
                      {hasMeta && open && (
                        <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-slate-50 dark:bg-[#1E2132] border border-slate-200/50 dark:border-white/5 px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-[#D5D9E4] whitespace-pre-wrap break-all">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      )}
                    </div>

                    <time dateTime={log.createdAt} title={`${log.createdAt} (UTC)`} className="shrink-0 text-right">
                      <span className="flex items-center gap-1 text-xs text-slate-400 dark:text-[#8B92A5]">
                        <Clock className="h-3 w-3" aria-hidden />
                        {when.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" })}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400 dark:text-slate-500">
                        {when.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </span>
                    </time>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-white/5 px-6 py-3 bg-slate-50/30 dark:bg-white/[0.01]">
            <p className="text-xs text-slate-500 dark:text-[#8B92A5]">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                aria-label="Previous page"
                className="rounded-lg border border-slate-200 dark:border-white/10 p-1.5 text-slate-500 dark:text-[#8B92A5] hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                aria-label="Next page"
                className="rounded-lg border border-slate-200 dark:border-white/10 p-1.5 text-slate-500 dark:text-[#8B92A5] hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Notice */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02] px-4 py-3 text-xs text-slate-500 dark:text-[#8B92A5]">
        This audit log is an immutable ledger. Entries cannot be edited or deleted. Times are shown in Asia/Manila (UTC+8); hover a time to see the exact UTC timestamp.
      </div>

      {notice && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${notice.ok ? "bg-emerald-600" : "bg-red-600"}`}
        >
          {notice.text}
        </div>
      )}
    </div>
  );
}
