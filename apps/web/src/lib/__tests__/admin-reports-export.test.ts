import assert from "node:assert/strict";
import { test } from "node:test";
import { reportToCsv, reportToPdf, reportFileName } from "../admin-reports/export";
import { reportQuerySchema, startOfDay, endOfDay, type AdminReport } from "../admin-reports/types";
import { auditCategory } from "../audit-categories";

const report: AdminReport = {
  type: "accounts",
  title: "User Accounts Summary",
  description: "",
  institute: { code: "ics", name: "Institute of Computing Studies" },
  period: { from: "2026-11-01", to: "2026-11-30" },
  generatedAt: "2026-12-01T02:00:00.000Z",
  generatedBy: "ICS Admin",
  summary: [{ label: "Total accounts", value: 325 }],
  sections: [
    {
      title: "Accounts by role and status",
      columns: [
        { key: "role", label: "Role" },
        { key: "total", label: "Total", align: "right" },
      ],
      rows: [
        { role: "Student", total: 300 },
        { role: "=cmd|' /C calc'!A0", total: 1 },
      ],
      totals: { role: "Total", total: 301 },
    },
  ],
  notes: ["Example note."],
};

test("CSV export includes header, sections, totals and neutralizes formulas", () => {
  const csv = reportToCsv(report);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"User Accounts Summary"/);
  assert.match(csv, /"Accounts by role and status"/);
  assert.match(csv, /"Student","300"/);
  assert.match(csv, /"Total","301"/);
  assert.match(csv, /"'=cmd/, "formula-looking cells must be prefixed");
});

test("PDF export is a real PDF document", () => {
  const pdf = reportToPdf(report);
  assert.equal(pdf.subarray(0, 8).toString("latin1"), "%PDF-1.4");
  assert.match(pdf.toString("latin1"), /User Accounts Summary/);
  assert.match(pdf.toString("latin1"), /%%EOF\s*$/);
});

test("file names carry institute, report and period", () => {
  assert.equal(reportFileName(report, "pdf"), "ics-accounts-report-2026-11-01_to_2026-11-30.pdf");
});

test("report period validation", () => {
  assert.equal(reportQuerySchema.safeParse({ from: "2026-11-01", to: "2026-11-30" }).success, true);
  assert.equal(reportQuerySchema.safeParse({ from: "2026-12-01", to: "2026-11-30" }).success, false);
  assert.equal(reportQuerySchema.safeParse({ from: "2024-01-01", to: "2026-11-30" }).success, false);
  assert.equal(reportQuerySchema.safeParse({ from: "11/01/2026", to: "2026-11-30" }).success, false);
  assert.equal(startOfDay("2026-11-01").toISOString(), "2026-10-31T16:00:00.000Z");
  assert.equal(endOfDay("2026-11-30").toISOString(), "2026-11-30T15:59:59.999Z");
});

test("audit actions map to categories", () => {
  assert.equal(auditCategory("LOGIN_FAILED"), "Authentication & security");
  assert.equal(auditCategory("ACCOUNT_CREATED"), "Accounts");
  assert.equal(auditCategory("ROLE_CHANGE_TO_INSTRUCTOR"), "Roles & permissions");
  assert.equal(auditCategory("DATABASE_BACKUP_CREATED"), "Backup & database");
  assert.equal(auditCategory("SETTINGS_UPDATED"), "Configuration");
  assert.equal(auditCategory("REPORT_EXPORTED"), "Reports & exports");
  assert.equal(auditCategory("SOMETHING_ELSE"), "Other");
});
