import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createBackup } from "@/lib/admin-backup";
import { getSetting } from "@/lib/system-settings";
import { isSchemaPendingError, SCHEMA_PENDING_MESSAGE } from "@/lib/schema-pending";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET /api/cron/backup — nightly institute backups.
 * Schedule: "0 18 * * *" (18:00 UTC = 02:00 Asia/Manila). Institutes can turn it
 * off in Admin > System Settings ("backup.scheduleEnabled").
 * Authentication: Authorization: Bearer ${CRON_SECRET}
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ message: "CRON_SECRET not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ message: "Unauthorized." }, { status: 401 });

  const institutes = await db.institute.findMany({ select: { id: true, code: true } });
  const results: { institute: string; status: string; backupId?: string }[] = [];
  for (const institute of institutes) {
    if ((await getSetting(institute.id, "backup.scheduleEnabled")) !== true) {
      results.push({ institute: institute.code, status: "SKIPPED" });
      continue;
    }
    try {
      const run = await createBackup(institute.id, null, "SCHEDULED");
      results.push({ institute: institute.code, status: run.status, backupId: run.id });
    } catch (err) {
      if (isSchemaPendingError(err)) return NextResponse.json({ message: SCHEMA_PENDING_MESSAGE }, { status: 503 });
      console.error("[BACKUP_CRON_ERROR]", institute.code, err);
      results.push({ institute: institute.code, status: "FAILED" });
    }
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), results });
}
