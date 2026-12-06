import { csvFile } from "@/lib/roster/csv-report";
import { BLUE, MUTED, Pdf, drawTable } from "@/lib/financial-statements/pdf";
import { formatManila, type AdminReport, type ReportCell, type ReportSection } from "./types";

/** Serializers for Administrator reports. CSV is formula-injection safe (csvCell). */

export function reportFileName(report: AdminReport, ext: string): string {
  return `${report.institute.code}-${report.type}-report-${report.period.from}_to_${report.period.to}.${ext}`;
}

function header(report: AdminReport): string[][] {
  return [
    [report.title],
    [`${report.institute.name} (${report.institute.code.toUpperCase()})`],
    ["Period", `${report.period.from} to ${report.period.to}`],
    ["Generated", `${formatManila(report.generatedAt)} (Asia/Manila) by ${report.generatedBy}`],
  ];
}

const cell = (value: ReportCell | undefined) => (value === undefined ? "" : value);

export function reportToCsv(report: AdminReport): string {
  const rows: unknown[][] = [...header(report), [], ["Summary"], ...report.summary.map((m) => [m.label, m.value])];
  for (const section of report.sections) {
    rows.push([], [section.title]);
    if (section.description) rows.push([section.description]);
    rows.push(section.columns.map((c) => c.label));
    for (const r of section.rows) rows.push(section.columns.map((c) => cell(r[c.key])));
    if (section.totals) rows.push(section.columns.map((c) => cell(section.totals![c.key])));
  }
  if (report.notes.length) rows.push([], ["Notes"], ...report.notes.map((n) => [n]));
  return csvFile(rows);
}

function tableBlock(section: ReportSection) {
  return {
    type: "table" as const,
    title: section.title,
    columns: section.columns.map((c) => ({ label: c.label, align: c.align ?? ("left" as const) })),
    rows: section.rows.map((r) => section.columns.map((c) => String(cell(r[c.key])))),
    footer: section.totals ? [section.columns.map((c) => String(cell(section.totals![c.key])))] : undefined,
  };
}

export function reportToPdf(report: AdminReport): Buffer {
  const wide = report.sections.some((s) => s.columns.length >= 6);
  const pdf = new Pdf(wide);
  pdf.newPage();
  const center = pdf.W / 2;

  pdf.text(pdf.left, pdf.y + 7, "COLEGIO DE MONTALBAN · CdM LMS · ADMINISTRATIVE REPORT", 7.5, true, MUTED);
  pdf.y += 14;
  pdf.textCenter(center, pdf.y + 16, report.title, 17, true);
  pdf.y += 24;
  pdf.textCenter(center, pdf.y + 12, `${report.institute.name} (${report.institute.code.toUpperCase()})`, 11, true, BLUE);
  pdf.y += 16;
  pdf.textCenter(center, pdf.y + 10, `Reporting period: ${report.period.from} to ${report.period.to}`, 10, false, MUTED);
  pdf.y += 14;
  pdf.textCenter(center, pdf.y + 9, `Generated ${formatManila(report.generatedAt)} (Asia/Manila) by ${report.generatedBy}`, 8.5, false, MUTED);
  pdf.y += 10;
  pdf.line(pdf.left, pdf.y + 4, pdf.right, pdf.y + 4, 1.2);
  pdf.y += 12;

  // Summary metrics as a two-column key/value table.
  drawTable(pdf, {
    type: "table",
    title: "Summary",
    columns: [
      { label: "Measure", align: "left" },
      { label: "Value", align: "right" },
    ],
    rows: report.summary.map((m) => [m.hint ? `${m.label} (${m.hint})` : m.label, String(m.value)]),
  });

  for (const section of report.sections) {
    drawTable(pdf, tableBlock(section));
    if (section.description) {
      pdf.ensure(14);
      pdf.text(pdf.left, pdf.y + 8, section.description, 8, false, MUTED);
      pdf.y += 14;
    }
  }

  if (report.notes.length) {
    pdf.ensure(30);
    pdf.y += 6;
    pdf.text(pdf.left, pdf.y + 10, "Notes", 10, true, BLUE);
    pdf.y += 16;
    for (const note of report.notes) {
      pdf.ensure(12);
      pdf.text(pdf.left, pdf.y + 8, `- ${note}`, 8, false, MUTED);
      pdf.y += 12;
    }
  }

  return pdf.finish(`${report.title} - ${report.institute.name}`, "Confidential - for administrative use only", "CdM LMS Administrative Reports");
}
