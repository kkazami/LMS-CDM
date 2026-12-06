import { NextResponse } from "next/server";
import { isSchemaPendingError, schemaPendingResponse } from "@/lib/schema-pending";
import { db } from "@/lib/db";
import { databaseAdministrator } from "@/lib/admin-database";
import { BACKUP_SUMMARY, createBackup, loadArchive } from "@/lib/admin-backup";
import { getBackupSchedule } from "@/lib/system-settings";
import { AccessError, accountErrorResponse, assertMutationOrigin } from "@/lib/super-user-v1/actor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Summary = { triggeredById: string | null; startedAt: Date; finishedAt: Date | null } & Record<string, unknown>;

async function withNames<T extends Summary>(runs: T[]) {
  const ids = [...new Set(runs.map((r) => r.triggeredById).filter((id): id is string => !!id))];
  const names = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return runs.map((r) => ({
    ...r,
    triggeredBy: r.triggeredById ? names.get(r.triggeredById) ?? "Administrator" : "Scheduled job",
    durationMs: r.finishedAt ? r.finishedAt.getTime() - r.startedAt.getTime() : null,
  }));
}

/**
 * GET  /api/admin/database/backup               — backup history, schedule and status
 * GET  /api/admin/database/backup?download=<id> — download the gzipped backup archive
 * GET  /api/admin/database/backup?verify=<id>   — recompute and compare the archive checksum
 * POST /api/admin/database/backup               — create a backup now
 */
export async function GET(request: Request) {
  try {
    const actor = await databaseAdministrator(request);
    assertMutationOrigin(request);
    const url = new URL(request.url);
    const downloadId = url.searchParams.get("download");
    const verifyId = url.searchParams.get("verify");

    if (downloadId) {
      const { bytes, fileName, verified } = await loadArchive(downloadId, actor.instituteId);
      await db.auditLog.create({
        data: { adminId: actor.id, targetId: actor.id, action: "DATABASE_BACKUP_DOWNLOADED", metadata: JSON.stringify({ backupId: downloadId, verified }) },
      });
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/gzip",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
          "X-Backup-Checksum-Verified": String(verified),
        },
      });
    }

    if (verifyId) {
      const { verified, archive } = await loadArchive(verifyId, actor.instituteId);
      return NextResponse.json({ verified, createdAt: archive.createdAt, tables: Object.keys(archive.tables).length });
    }

    const runs = await db.backupRun.findMany({ where: { instituteId: actor.instituteId }, select: BACKUP_SUMMARY, orderBy: { startedAt: "desc" }, take: 50 });
    const schedule = await getBackupSchedule(actor.instituteId);
    const lastSuccess = runs.find((r) => r.status === "SUCCEEDED");
    return NextResponse.json({
      backups: await withNames(runs),
      // Kept for older clients of this endpoint.
      snapshots: [],
      schedule: {
        ...schedule,
        lastRun: runs[0]?.startedAt.toISOString() ?? null,
        lastSuccess: lastSuccess?.finishedAt?.toISOString() ?? null,
        storageTarget: "Encrypted PostgreSQL storage (download a copy to keep off-site)",
      },
    });
  } catch (error) {
    if (isSchemaPendingError(error)) return schemaPendingResponse();
    if (error instanceof AccessError) return accountErrorResponse(error);
    if (error instanceof SyntaxError) return NextResponse.json({ message: "The backup archive could not be read." }, { status: 422 });
    return accountErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await databaseAdministrator(request);
    assertMutationOrigin(request);
    const running = await db.backupRun.findFirst({
      where: { instituteId: actor.instituteId, status: "RUNNING", startedAt: { gt: new Date(Date.now() - 10 * 60_000) } },
      select: { id: true },
    });
    if (running) return NextResponse.json({ message: "A backup is already running. Please wait for it to finish." }, { status: 409 });

    const run = await createBackup(actor.instituteId, actor.id, "MANUAL");
    await db.auditLog.create({
      data: {
        adminId: actor.id,
        targetId: actor.id,
        action: run.status === "SUCCEEDED" ? "DATABASE_BACKUP_CREATED" : "DATABASE_BACKUP_FAILED",
        metadata: JSON.stringify({ backupId: run.id, rowCount: run.rowCount, sizeBytes: run.sizeBytes, checksum: run.checksum, error: run.error }),
      },
    });
    const [backup] = await withNames([run]);
    if (run.status !== "SUCCEEDED") return NextResponse.json({ message: run.error ?? "Backup failed.", backup }, { status: 500 });
    return NextResponse.json({ backup: { ...backup, instituteId: actor.instituteId } }, { status: 201 });
  } catch (error) {
    if (isSchemaPendingError(error)) return schemaPendingResponse();
    return accountErrorResponse(error);
  }
}
