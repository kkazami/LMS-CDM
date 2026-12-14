"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  History,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LifeBuoy,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { InstituteTheme } from "@/lib/theme";
import type { AdminReport, ReportCatalogEntry, ReportSection, ReportType } from "@/lib/admin-reports/types";
import { downloadApiFile } from "@/lib/client-download";
import { isReadableError } from '@/lib/readable-error';

const ICONS: Record<ReportType, LucideIcon> = {
  accounts: Users,
  courses: BookOpen,
  attendance: CalendarCheck,
  academic: GraduationCap,
  activity: Activity,
  learning: Sparkles,
  support: LifeBuoy,
};

const SERIES_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899"];

type Preset = "30d" | "month" | "term" | "year" | "custom";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "term", label: "Last 6 months" },
  { value: "year", label: "Last 12 months" },
  { value: "custom", label: "Custom" },
];

function manilaToday(): string {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
}
function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function presetRange(preset: Preset): { from: string; to: string } {
  const to = manilaToday();
  if (preset === "month") return { from: `${to.slice(0, 8)}01`, to };
  if (preset === "term") return { from: shift(to, -182), to };
  if (preset === "year") return { from: shift(to, -364), to };
  return { from: shift(to, -29), to };
}

interface RecentEntry {
  action: string;
  by: string;
  at: string;
  report?: string;
  format?: string;
  from?: string;
  to?: string;
}

const PAST_OPEN_KEY = "lms.reports.pastOpen";

const card = "rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] shadow-xs";
const muted = "text-slate-500 dark:text-[#8B92A5]";
const strong = "text-slate-900 dark:text-[#F0F2F8]";

export default function ReportsClient({ theme, institute, defaultDays = 30 }: { theme: InstituteTheme; institute: string; defaultDays?: number }) {
  const primary = theme.colors.primary;
  const [catalog, setCatalog] = useState<ReportCatalogEntry[]>([]);
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const [type, setType] = useState<ReportType>("accounts");
  const initialPreset: Preset = defaultDays >= 365 ? "year" : defaultDays >= 182 ? "term" : "30d";
  const [preset, setPreset] = useState<Preset>(initialPreset);
  const [range, setRange] = useState(() => presetRange(initialPreset));
  // One result per report type: switching type never shows another type's report.
  const [results, setResults] = useState<Partial<Record<ReportType, AdminReport>>>({});
  const [errors, setErrors] = useState<Partial<Record<ReportType, string>>>({});
  const [loadingType, setLoadingType] = useState<ReportType | null>(null);
  const [pastOpen, setPastOpen] = useState(false);
  const [pastScope, setPastScope] = useState<"type" | "all">("type");
  const report = results[type] ?? null;
  const error = errors[type] ?? null;
  const loading = loadingType === type;
  const [exporting, setExporting] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const query = useMemo(() => new URLSearchParams({ from: range.from, to: range.to }).toString(), [range]);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/reports", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { reports: ReportCatalogEntry[]; recent: RecentEntry[] };
      setCatalog(data.reports);
      setRecent(data.recent);
    } catch {
      setToast({ kind: "err", text: "Could not load the report list. Refresh the page to try again." });
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    setPastOpen(localStorage.getItem(PAST_OPEN_KEY) === "1");
  }, []);

  const togglePast = () =>
    setPastOpen((open) => {
      localStorage.setItem(PAST_OPEN_KEY, open ? "0" : "1");
      return !open;
    });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const runReport = useCallback(
    async (t: ReportType, period: { from: string; to: string }) => {
      setLoadingType(t);
      setErrors((e) => ({ ...e, [t]: undefined }));
      try {
        const qs = new URLSearchParams(period).toString();
        const res = await fetch(`/api/admin/reports/${t}?${qs}`, { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.message ?? "The report could not be generated.");
        setResults((all) => ({ ...all, [t]: body as AdminReport }));
        loadCatalog();
      } catch (e) {
        setResults((all) => ({ ...all, [t]: undefined }));
        setErrors((all) => ({ ...all, [t]: isReadableError(e) ? e.message : "The report could not be generated." }));
      } finally {
        setLoadingType((current) => (current === t ? null : current));
      }
    },
    [loadCatalog],
  );

  const generate = useCallback(() => runReport(type, range), [runReport, type, range]);

  /** Reopen a past report: same type and period, generated again from current data. */
  const openPast = (entry: RecentEntry) => {
    const t = entry.report as ReportType;
    if (!catalog.some((c) => c.type === t) || !entry.from || !entry.to) return;
    const period = { from: entry.from, to: entry.to };
    setType(t);
    setPreset("custom");
    setRange(period);
    void runReport(t, period);
    document.getElementById("report-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const exportAs = async (format: "csv" | "pdf" | "json") => {
    setExporting(format);
    try {
      const { fileName, savedTo } = await downloadApiFile(`/api/admin/reports/${type}/export?format=${format}&${query}`, `${institute}-${type}-report.${format}`);
      setToast({ kind: "ok", text: savedTo ? `Saved to ${savedTo}` : `Downloaded ${fileName}` });
      loadCatalog();
    } catch (e) {
      setToast({ kind: "err", text: isReadableError(e) ? e.message : "Export failed." });
    } finally {
      setExporting(null);
    }
  };

  const selected = catalog.find((c) => c.type === type);
  const stale = report && (report.period.from !== range.from || report.period.to !== range.to);
  const pastEntries = recent.filter((r) => r.report && (pastScope === "all" || r.report === type));
  const titleOf = (t?: string) => catalog.find((c) => c.type === t)?.title ?? t ?? "Report";

  return (
    <div className="space-y-6 max-w-7xl mx-auto page-enter print:max-w-none">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h2 className={`text-2xl font-bold ${strong}`}>Reports &amp; Administrative Information</h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Generate institute reports for any period, review them here, then export as PDF or CSV.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* Catalog */}
        <aside className="space-y-3 print:hidden" aria-label="Available reports">
          <p className={`text-xs font-semibold uppercase tracking-wide ${muted}`}>1 · Choose a report</p>
          {catalog.length === 0
            ? Array.from({ length: 7 }).map((_, i) => <div key={i} className={`${card} h-[74px] animate-pulse`} />)
            : catalog.map((entry) => {
                const Icon = ICONS[entry.type];
                const active = entry.type === type;
                return (
                  <button
                    key={entry.type}
                    type="button"
                    onClick={() => setType(entry.type)}
                    aria-pressed={active}
                    className={`${card} w-full cursor-pointer p-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2`}
                    style={active ? { borderColor: primary, boxShadow: `0 0 0 1px ${primary}` } : undefined}
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${primary}18`, color: primary }}>
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-sm font-semibold ${strong}`}>{entry.title}</span>
                        <span className={`mt-0.5 block text-xs leading-snug ${muted}`}>{entry.description}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
        </aside>

        <section className="min-w-0 space-y-6">
          {/* Toolbar */}
          <div className={`${card} p-4 print:hidden`}>
            <p className={`mb-3 text-xs font-semibold uppercase tracking-wide ${muted}`}>2 · Set the reporting period</p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium">
                <span className={muted}>Period</span>
                <select
                  value={preset}
                  onChange={(e) => {
                    const p = e.target.value as Preset;
                    setPreset(p);
                    if (p !== "custom") setRange(presetRange(p));
                  }}
                  className="rounded-xl border border-slate-200 dark:border-[#3D4460] bg-white dark:bg-[#1E2132] px-3 py-2 text-sm text-slate-900 dark:text-[#F0F2F8] outline-none"
                >
                  {PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              {(["from", "to"] as const).map((k) => (
                <label key={k} className="flex flex-col gap-1 text-xs font-medium">
                  <span className={muted}>{k === "from" ? "From" : "To"}</span>
                  <input
                    type="date"
                    value={range[k]}
                    max={manilaToday()}
                    onChange={(e) => {
                      setPreset("custom");
                      setRange((r) => ({ ...r, [k]: e.target.value }));
                    }}
                    className="rounded-xl border border-slate-200 dark:border-[#3D4460] bg-white dark:bg-[#1E2132] px-3 py-2 text-sm text-slate-900 dark:text-[#F0F2F8] outline-none"
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={generate}
                disabled={loadingType !== null || !range.from || !range.to}
                className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ backgroundColor: primary }}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <BarChart3 className="h-4 w-4" aria-hidden />}
                {loading ? "Generating…" : "Generate report"}
              </button>
            </div>
            {selected && (
              <p className={`mt-3 text-xs ${muted}`}>
                Selected: <span className={`font-semibold ${strong}`}>{selected.title}</span>
              </p>
            )}
          </div>

          {/* Result */}
          <div id="report-result" className="scroll-mt-24" />
          {error ? (
            <div role="alert" className={`${card} flex flex-col items-center gap-3 px-6 py-12 text-center`}>
              <AlertCircle className="h-8 w-8 text-red-500" aria-hidden />
              <p className={`text-sm font-semibold ${strong}`}>{error}</p>
              <button type="button" onClick={generate} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-semibold">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Try again
              </button>
            </div>
          ) : loading && !report ? (
            <div className={`${card} space-y-4 p-6`} aria-busy="true">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
                ))}
              </div>
              <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
            </div>
          ) : !report ? (
            <div className={`${card} flex flex-col items-center gap-3 px-6 py-16 text-center`}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl" style={{ backgroundColor: `${primary}18`, color: primary }}>
                <FileText className="h-6 w-6" aria-hidden />
              </span>
              <p className={`text-sm font-semibold ${strong}`}>{selected ? `No ${selected.title} generated yet` : "No report generated yet"}</p>
              <p className={`max-w-sm text-xs ${muted}`}>Set the period, then select Generate report. You can export the result as PDF or CSV, or reopen earlier ones from Past reports.</p>
            </div>
          ) : (
            <article className={`${card} overflow-hidden print:border-0 print:shadow-none`} aria-labelledby="report-title">
              {/* Report header */}
              <div className="flex flex-col gap-4 border-b border-slate-100 dark:border-white/5 p-6 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>
                    {report.institute.name} · Administrative report
                  </p>
                  <h3 id="report-title" className={`mt-1 text-xl font-bold ${strong}`}>
                    {report.title}
                  </h3>
                  <p className={`mt-1 text-xs ${muted}`}>
                    Period {report.period.from} to {report.period.to} · Generated{" "}
                    {new Date(report.generatedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })} by {report.generatedBy}
                  </p>
                  {stale && <p className="mt-2 text-xs font-medium text-amber-600">The period changed. Generate again to update this report.</p>}
                </div>
                <div className="flex flex-wrap gap-2 print:hidden">
                  <ExportButton label="PDF" icon={FileText} busy={exporting === "pdf"} disabled={!!exporting || !!stale} onClick={() => exportAs("pdf")} />
                  <ExportButton label="CSV" icon={FileSpreadsheet} busy={exporting === "csv"} disabled={!!exporting || !!stale} onClick={() => exportAs("csv")} />
                  <ExportButton label="JSON" icon={Download} busy={exporting === "json"} disabled={!!exporting || !!stale} onClick={() => exportAs("json")} />
                  <ExportButton label="Print" icon={Printer} busy={false} disabled={!!exporting} onClick={() => window.print()} />
                </div>
              </div>

              {/* Summary tiles */}
              <div className="grid grid-cols-2 gap-px bg-slate-100 dark:bg-white/5 md:grid-cols-3">
                {report.summary.map((m) => (
                  <div key={m.label} className="bg-white dark:bg-[#141721] p-4">
                    <p className={`text-xs ${muted}`}>{m.label}</p>
                    <p className={`mt-1 text-2xl font-bold tabular-nums ${strong}`}>{typeof m.value === "number" ? m.value.toLocaleString() : m.value}</p>
                    {m.hint && <p className={`mt-0.5 text-[11px] ${muted}`}>{m.hint}</p>}
                  </div>
                ))}
              </div>

              <div className="space-y-8 p-6">
                {report.sections.map((section) => (
                  <SectionView key={section.title} section={section} primary={primary} />
                ))}
                {report.notes.length > 0 && (
                  <div className="rounded-xl bg-slate-50 dark:bg-white/[0.02] px-4 py-3">
                    <p className={`text-xs font-semibold ${strong}`}>Notes</p>
                    <ul className={`mt-1 list-disc space-y-0.5 pl-4 text-xs ${muted}`}>
                      {report.notes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </article>
          )}

          {/* Past reports (collapsible) */}
          <div className={`${card} print:hidden`}>
            <button
              type="button"
              onClick={togglePast}
              aria-expanded={pastOpen}
              aria-controls="past-reports"
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2"
            >
              <span className="flex items-center gap-2">
                <History className="h-4 w-4" style={{ color: primary }} aria-hidden />
                <span className={`text-sm font-semibold ${strong}`}>Past reports</span>
                <span className={`rounded-full bg-slate-100 dark:bg-white/5 px-2 py-0.5 text-[11px] font-semibold tabular-nums ${muted}`}>{recent.filter((r) => r.report).length}</span>
              </span>
              <span className={`flex items-center gap-1 text-xs font-medium ${muted}`}>
                {pastOpen ? "Hide" : "Show"}
                <ChevronDown className={`h-4 w-4 transition-transform ${pastOpen ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </button>
            {pastOpen && (
              <div id="past-reports" className="border-t border-slate-100 dark:border-white/5 px-4 pb-4 pt-3">
                <div role="radiogroup" aria-label="Which past reports to show" className="mb-3 inline-flex rounded-xl bg-slate-100 dark:bg-white/5 p-0.5 text-xs font-semibold">
                  {(["type", "all"] as const).map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      role="radio"
                      aria-checked={pastScope === scope}
                      onClick={() => setPastScope(scope)}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 ${pastScope === scope ? `bg-white dark:bg-[#1E2132] shadow-xs ${strong}` : muted}`}
                    >
                      {scope === "type" ? (selected?.title ?? "This report") : "All reports"}
                    </button>
                  ))}
                </div>
                {pastEntries.length === 0 ? (
                  <p className={`py-3 text-xs ${muted}`}>
                    {pastScope === "type" ? `No ${selected?.title ?? "report"} has been generated or exported yet.` : "No reports have been generated yet."}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/5 text-xs">
                    {pastEntries.map((r, i) => {
                      const canOpen = !!(r.from && r.to && catalog.some((c) => c.type === r.report));
                      return (
                        <li key={`${r.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="min-w-0">
                            <span className={`block font-semibold ${strong}`}>
                              {titleOf(r.report)} · {r.action === "REPORT_EXPORTED" ? `exported (${(r.format ?? "").toUpperCase()})` : "generated"}
                            </span>
                            <span className={`block ${muted}`}>
                              {r.from && r.to ? `Period ${r.from} to ${r.to} · ` : ""}
                              {r.by} · {new Date(r.at).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}
                            </span>
                          </span>
                          {canOpen && (
                            <button
                              type="button"
                              onClick={() => openPast(r)}
                              disabled={loadingType !== null}
                              aria-label={`Open ${titleOf(r.report)} for ${r.from} to ${r.to}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 font-semibold transition-colors hover:bg-slate-50 dark:hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className={`mt-2 text-[11px] ${muted}`}>Opening a past report generates it again for the same period using current data.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${toast.kind === "ok" ? "bg-emerald-600" : "bg-red-600"}`}
        >
          {toast.kind === "ok" ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertCircle className="h-4 w-4" aria-hidden />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

function ExportButton({ label, icon: Icon, busy, disabled, onClick }: { label: string; icon: LucideIcon; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E2132] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F0F2F8] transition-colors hover:bg-slate-50 dark:hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
      {label === "Print" ? "Print" : `Export ${label}`}
    </button>
  );
}

const tooltipStyle = { backgroundColor: "#1E293B", borderColor: "transparent", borderRadius: "12px", color: "#FFFFFF", fontSize: "12px" };

function SectionChart({ section, primary }: { section: ReportSection; primary: string }) {
  const chart = section.chart!;
  const data = section.rows;
  if (data.length === 0) return null;
  const color = (i: number) => (i === 0 ? primary : SERIES_COLORS[i % SERIES_COLORS.length]);
  return (
    <div className="h-64 w-full print:hidden" role="img" aria-label={`Chart: ${section.title}`}>
      <ResponsiveContainer width="100%" height="100%">
        {chart.kind === "pie" ? (
          <PieChart>
            <Pie data={data} dataKey={chart.series[0].key} nameKey={chart.xKey} innerRadius={55} outerRadius={90} paddingAngle={2}>
              {data.map((_, i) => (
                <Cell key={i} fill={color(i)} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        ) : chart.kind === "line" ? (
          <LineChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94A3B833" vertical={false} />
            <XAxis dataKey={chart.xKey} stroke="#888888" fontSize={11} tickLine={false} />
            <YAxis stroke="#888888" fontSize={11} tickLine={false} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} />
            {chart.series.map((s, i) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={color(i)} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        ) : (
          <BarChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94A3B833" vertical={false} />
            <XAxis dataKey={chart.xKey} stroke="#888888" fontSize={11} tickLine={false} interval={0} angle={data.length > 6 ? -25 : 0} textAnchor={data.length > 6 ? "end" : "middle"} height={data.length > 6 ? 60 : 30} />
            <YAxis stroke="#888888" fontSize={11} tickLine={false} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#94A3B81A" }} />
            {chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
            {chart.series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={color(i)} radius={[6, 6, 0, 0]} maxBarSize={48} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function SectionView({ section, primary }: { section: ReportSection; primary: string }) {
  return (
    <section className="space-y-3 break-inside-avoid">
      <div>
        <h4 className={`text-sm font-bold ${strong}`}>{section.title}</h4>
        {section.description && <p className={`text-xs ${muted}`}>{section.description}</p>}
      </div>
      {section.chart && <SectionChart section={section} primary={primary} />}
      <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-white/5">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-white/[0.03]">
            <tr>
              {section.columns.map((c) => (
                <th key={c.key} scope="col" className={`px-3 py-2 font-semibold text-slate-600 dark:text-[#8B92A5] ${c.align === "right" ? "text-right" : "text-left"}`}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {section.rows.length === 0 ? (
              <tr>
                <td colSpan={section.columns.length} className={`px-3 py-6 text-center ${muted}`}>
                  No records for this period.
                </td>
              </tr>
            ) : (
              section.rows.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                  {section.columns.map((c) => (
                    <td key={c.key} className={`px-3 py-2 text-slate-700 dark:text-[#D5D9E4] ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
                      {typeof row[c.key] === "number" ? (row[c.key] as number).toLocaleString() : row[c.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {section.totals && section.rows.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 dark:border-white/10 font-semibold">
              <tr>
                {section.columns.map((c) => (
                  <td key={c.key} className={`px-3 py-2 ${strong} ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
                    {typeof section.totals![c.key] === "number" ? (section.totals![c.key] as number).toLocaleString() : section.totals![c.key]}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
