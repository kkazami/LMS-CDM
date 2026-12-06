import { NextResponse } from "next/server";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";
import { createAuditLog, getClientIp, requireAdmin, type AdminSession } from "@/lib/rbac";
import { isReportType, reportQuerySchema, type ReportQuery, type ReportType } from "@/lib/admin-reports";

export type ReportRequest = { session: AdminSession; type: ReportType; query: ReportQuery };

/** Session, admin role, institute scope and query validation shared by report routes. */
export async function authorizeReportRequest(request: Request, rawType: string, operation: string): Promise<ReportRequest | Response> {
  const denial = await denyLegacyApi(request, operation);
  if (denial) return denial;
  let session: AdminSession;
  try {
    session = await requireAdmin();
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return NextResponse.json({ message: e.message ?? "Forbidden." }, { status: e.status ?? 403 });
  }
  if (!isReportType(rawType)) return NextResponse.json({ message: "Unknown report type." }, { status: 404 });
  const url = new URL(request.url);
  const parsed = reportQuerySchema.safeParse({ from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "" });
  if (!parsed.success) return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Invalid report period." }, { status: 400 });
  return { session, type: rawType, query: parsed.data };
}

export async function auditReport(request: Request, ctx: ReportRequest, action: "REPORT_GENERATED" | "REPORT_EXPORTED", format?: string) {
  await createAuditLog({
    adminId: ctx.session.user.id,
    targetId: ctx.session.user.id,
    action,
    ipAddress: getClientIp(request),
    metadata: { report: ctx.type, from: ctx.query.from, to: ctx.query.to, ...(format ? { format } : {}) },
  });
}
