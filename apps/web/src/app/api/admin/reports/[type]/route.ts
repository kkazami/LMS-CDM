import { NextResponse } from "next/server";
import { generateAdminReport } from "@/lib/admin-reports";
import { auditReport, authorizeReportRequest } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/admin/reports/[type]?from=YYYY-MM-DD&to=YYYY-MM-DD — generate one report as JSON. */
export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const ctx = await authorizeReportRequest(request, (await params).type, "GET admin/reports/[type]/route.ts");
  if (ctx instanceof Response) return ctx;
  try {
    const report = await generateAdminReport(ctx.type, ctx.query, ctx.session.user);
    await auditReport(request, ctx, "REPORT_GENERATED");
    return NextResponse.json(report);
  } catch (err) {
    console.error("Admin report generation failed:", err);
    return NextResponse.json({ message: "The report could not be generated. Please try again." }, { status: 500 });
  }
}
