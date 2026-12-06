import { NextResponse } from "next/server";
import { generateAdminReport } from "@/lib/admin-reports";
import { reportFileName, reportToCsv, reportToPdf } from "@/lib/admin-reports/export";
import { auditReport, authorizeReportRequest } from "../../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FORMATS = { csv: "text/csv; charset=utf-8", pdf: "application/pdf", json: "application/json; charset=utf-8" } as const;
type Format = keyof typeof FORMATS;

/** GET /api/admin/reports/[type]/export?format=csv|pdf|json&from&to — download a report file. */
export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const ctx = await authorizeReportRequest(request, (await params).type, "GET admin/reports/[type]/export/route.ts");
  if (ctx instanceof Response) return ctx;
  const format = (new URL(request.url).searchParams.get("format") ?? "csv") as Format;
  if (!(format in FORMATS)) return NextResponse.json({ message: "Format must be csv, pdf or json." }, { status: 400 });
  try {
    const report = await generateAdminReport(ctx.type, ctx.query, ctx.session.user);
    const body =
      format === "pdf" ? new Uint8Array(reportToPdf(report)) : format === "csv" ? reportToCsv(report) : JSON.stringify(report, null, 2);
    await auditReport(request, ctx, "REPORT_EXPORTED", format);
    return new Response(body, {
      headers: {
        "Content-Type": FORMATS[format],
        "Content-Disposition": `attachment; filename="${reportFileName(report, format)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Admin report export failed:", err);
    return NextResponse.json({ message: "The report could not be exported. Please try again." }, { status: 500 });
  }
}
