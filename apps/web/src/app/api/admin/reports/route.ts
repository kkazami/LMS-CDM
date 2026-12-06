import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";
import { requireAdmin } from "@/lib/rbac";
import { reportCatalog } from "@/lib/admin-reports";

export const dynamic = "force-dynamic";

/** GET /api/admin/reports — report catalog plus this institute's recent report activity. */
export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET admin/reports/route.ts");
  if (denial) return denial;
  try {
    const session = await requireAdmin();
    const recent = await db.auditLog.findMany({
      where: { action: { in: ["REPORT_GENERATED", "REPORT_EXPORTED"] }, admin: { instituteId: session.user.instituteId } },
      select: { action: true, metadata: true, createdAt: true, admin: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 15,
    });
    return NextResponse.json({
      reports: reportCatalog(),
      recent: recent.map((r) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = JSON.parse(r.metadata);
        } catch {}
        return { action: r.action, by: r.admin.name, at: r.createdAt.toISOString(), ...meta };
      }),
    });
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return NextResponse.json({ message: e.message ?? "Internal server error." }, { status: e.status ?? 500 });
  }
}
