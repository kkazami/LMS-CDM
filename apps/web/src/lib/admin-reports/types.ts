import { z } from "zod";

/** Shared contract for Administrator reports (API, on-screen view, CSV and PDF). */

export const REPORT_TYPES = [
  "accounts",
  "courses",
  "attendance",
  "academic",
  "activity",
  "learning",
  "support",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export function isReportType(value: unknown): value is ReportType {
  return typeof value === "string" && (REPORT_TYPES as readonly string[]).includes(value);
}

export type ReportCell = string | number;

export interface ReportColumn {
  key: string;
  label: string;
  align?: "left" | "right";
}

export interface ReportChart {
  kind: "bar" | "line" | "pie";
  /** Row key used for the category axis / slice label. */
  xKey: string;
  series: { key: string; label: string }[];
}

export interface ReportSection {
  title: string;
  description?: string;
  columns: ReportColumn[];
  rows: Record<string, ReportCell>[];
  chart?: ReportChart;
  /** Optional totals row, same keys as `rows`. */
  totals?: Record<string, ReportCell>;
}

export interface ReportMetric {
  label: string;
  value: ReportCell;
  hint?: string;
}

export interface AdminReport {
  type: ReportType;
  title: string;
  description: string;
  institute: { code: string; name: string };
  period: { from: string; to: string };
  generatedAt: string;
  generatedBy: string;
  summary: ReportMetric[];
  sections: ReportSection[];
  notes: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_RANGE_DAYS = 366;

export const reportQuerySchema = z
  .object({
    from: z.string().regex(DATE, "Use YYYY-MM-DD for the start date."),
    to: z.string().regex(DATE, "Use YYYY-MM-DD for the end date."),
  })
  .superRefine((value, ctx) => {
    const from = startOfDay(value.from);
    const to = endOfDay(value.to);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date." });
      return;
    }
    if (from > to) ctx.addIssue({ code: "custom", message: "The start date must be on or before the end date." });
    if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_RANGE_DAYS)
      ctx.addIssue({ code: "custom", message: `Reports can cover at most ${MAX_RANGE_DAYS} days.` });
  });

export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Report dates are calendar days in the campus timezone (Asia/Manila, UTC+8, no DST). */
export function startOfDay(date: string): Date {
  return new Date(`${date}T00:00:00.000+08:00`);
}

export function endOfDay(date: string): Date {
  return new Date(`${date}T23:59:59.999+08:00`);
}

export function manilaDate(date: Date): string {
  return new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function formatManila(date: Date | string): string {
  return new Date(date).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface ReportCatalogEntry {
  type: ReportType;
  title: string;
  description: string;
}
