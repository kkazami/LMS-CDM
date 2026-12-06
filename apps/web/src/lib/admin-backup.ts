import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod";
import { db } from "@/lib/db";
import { databaseTables, restoreFields, SENSITIVE_COLUMN } from "@/lib/admin-database";
import { AccessError } from "@/lib/super-user-v1/actor";
import { getSetting } from "@/lib/system-settings";

/**
 * Institute-scoped data backups.
 *
 * A backup is a gzipped JSON archive of every table exposed through the
 * institute database tools (secrets and credentials stripped), stored with its
 * SHA-256 checksum in `BackupRun.archive`. Administrators download it to keep an
 * off-site copy. Recovery restores allowed descriptive fields of records that
 * still exist (the same rules as Database Management restore); it never
 * deletes or recreates records.
 */

export const BACKUP_FORMAT = "cdm-lms-backup/1";
const PAGE = 2_000;
const MAX_ROWS_PER_TABLE = 100_000;
const MAX_ARCHIVE_BYTES = 40 * 1024 * 1024;
export const DEFAULT_RETENTION = 14;

type Row = Record<string, unknown>;
type Delegate = { findMany(args: Record<string, unknown>): Promise<Row[]> };

export interface BackupArchive {
  format: typeof BACKUP_FORMAT;
  institute: { id: string; code: string; name: string };
  createdAt: string;
  tables: Record<string, Row[]>;
}

async function dumpTable(model: string, instituteId: string): Promise<Row[]> {
  const delegate = (db as unknown as Record<string, Delegate>)[model[0].toLowerCase() + model.slice(1)];
  const where = databaseTables[model](instituteId);
  const rows: Row[] = [];
  let cursor: string | undefined;
  while (rows.length < MAX_ROWS_PER_TABLE) {
    const page = await delegate.findMany({
      where,
      take: PAGE,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const row of page) rows.push(Object.fromEntries(Object.entries(row).filter(([k]) => !SENSITIVE_COLUMN.test(k))));
    if (page.length < PAGE) break;
    cursor = String(page[page.length - 1].id);
  }
  return rows;
}

export function serializeArchive(archive: BackupArchive): { bytes: Buffer; checksum: string } {
  const json = JSON.stringify(archive, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  const bytes = gzipSync(Buffer.from(json, "utf8"), { level: 9 });
  return { bytes, checksum: createHash("sha256").update(bytes).digest("hex") };
}

/** Creates a backup run. Never throws for data errors: the run is marked FAILED instead. */
export async function createBackup(instituteId: string, triggeredById: string | null, kind: "MANUAL" | "SCHEDULED") {
  const run = await db.backupRun.create({ data: { instituteId, triggeredById, kind, status: "RUNNING" } });
  try {
    const institute = await db.institute.findUniqueOrThrow({ where: { id: instituteId }, select: { id: true, code: true, name: true } });
    const tables: Record<string, Row[]> = {};
    for (const model of Object.keys(databaseTables)) tables[model] = await dumpTable(model, instituteId);
    const { bytes, checksum } = serializeArchive({ format: BACKUP_FORMAT, institute, createdAt: run.startedAt.toISOString(), tables });
    if (bytes.length > MAX_ARCHIVE_BYTES) throw new Error(`Backup archive is ${Math.round(bytes.length / 1048576)} MB, above the ${MAX_ARCHIVE_BYTES / 1048576} MB limit.`);
    const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
    const done = await db.backupRun.update({
      where: { id: run.id },
      data: {
        status: "SUCCEEDED",
        tables: counts,
        rowCount: Object.values(counts).reduce((a, b) => a + b, 0),
        sizeBytes: bytes.length,
        checksum,
        storage: "DATABASE",
        archive: new Uint8Array(bytes),
        finishedAt: new Date(),
      },
      select: BACKUP_SUMMARY,
    });
    await pruneBackups(instituteId);
    return done;
  } catch (error) {
    return db.backupRun.update({
      where: { id: run.id },
      data: { status: "FAILED", error: error instanceof Error ? error.message.slice(0, 500) : "Backup failed.", finishedAt: new Date() },
      select: BACKUP_SUMMARY,
    });
  }
}

/** Keeps the newest `retention` archives; older runs keep their history row but drop the archive bytes. */
export async function pruneBackups(instituteId: string, retention?: number) {
  const keep = retention ?? (await backupRetention(instituteId));
  const old = await db.backupRun.findMany({
    where: { instituteId, status: "SUCCEEDED", storage: "DATABASE" },
    orderBy: { startedAt: "desc" },
    skip: keep,
    select: { id: true },
  });
  if (old.length) await db.backupRun.updateMany({ where: { id: { in: old.map((r) => r.id) } }, data: { archive: null, storage: "EXPIRED" } });
}

async function backupRetention(instituteId: string): Promise<number> {
  return Number(await getSetting(instituteId, "backup.retentionCount")) || DEFAULT_RETENTION;
}

export const BACKUP_SUMMARY = {
  id: true,
  kind: true,
  status: true,
  tables: true,
  rowCount: true,
  sizeBytes: true,
  checksum: true,
  storage: true,
  error: true,
  startedAt: true,
  finishedAt: true,
  triggeredById: true,
} as const;

export async function loadArchive(runId: string, instituteId: string): Promise<{ bytes: Buffer; archive: BackupArchive; verified: boolean; fileName: string }> {
  const run = await db.backupRun.findFirst({ where: { id: runId, instituteId }, select: { archive: true, checksum: true, startedAt: true, status: true } });
  if (!run) throw new AccessError(404, "Backup not found.");
  if (!run.archive) throw new AccessError(410, "This backup archive is no longer stored (it is older than the retention limit).");
  const bytes = Buffer.from(run.archive);
  const verified = createHash("sha256").update(bytes).digest("hex") === run.checksum;
  const archive = JSON.parse(gunzipSync(bytes).toString("utf8")) as BackupArchive;
  if (archive.format !== BACKUP_FORMAT || archive.institute?.id !== instituteId) throw new AccessError(422, "The backup archive does not belong to this institute.");
  const stamp = run.startedAt.toISOString().replace(/[:T]/g, "-").slice(0, 16);
  return { bytes, archive, verified, fileName: `${archive.institute.code}-backup-${stamp}.json.gz` };
}

// ─── Recovery ───────────────────────────────────────────────────────────────

export interface RestorePlanTable {
  model: string;
  inBackup: number;
  changed: number;
  unchanged: number;
  missing: number;
  fields: string[];
}

type Patch = { model: keyof typeof restoreFields; id: string; data: Record<string, unknown> };

const RESTORABLE_USER_ROLES = ["STUDENT", "PROFESSOR", "TEACHER", "INSTRUCTOR"];

async function planPatches(archive: BackupArchive, instituteId: string, actorId: string) {
  const tables: RestorePlanTable[] = [];
  const patches: Patch[] = [];
  for (const model of Object.keys(restoreFields) as (keyof typeof restoreFields)[]) {
    const schema = restoreFields[model];
    const fields = Object.keys(schema.shape);
    const rows = (archive.tables[model] ?? []).filter((r) => typeof r.id === "string");
    const delegate = (db as unknown as Record<string, Delegate>)[model[0].toLowerCase() + model.slice(1)];
    const extra = model === "User" ? { id: { not: actorId }, role: { in: RESTORABLE_USER_ROLES } } : {};
    const current = new Map<string, Row>();
    for (let i = 0; i < rows.length; i += PAGE) {
      const ids = rows.slice(i, i + PAGE).map((r) => r.id as string);
      const found = await delegate.findMany({
        where: { ...databaseTables[model](instituteId), ...extra, AND: [{ id: { in: ids } }] },
        select: Object.fromEntries([["id", true], ...fields.map((f) => [f, true])]),
      });
      for (const f of found) current.set(f.id as string, f);
    }
    const t: RestorePlanTable = { model, inBackup: rows.length, changed: 0, unchanged: 0, missing: 0, fields };
    for (const row of rows) {
      const now = current.get(row.id as string);
      if (!now) {
        t.missing += 1;
        continue;
      }
      const parsed = schema.safeParse(Object.fromEntries(fields.filter((f) => f in row).map((f) => [f, row[f]])));
      if (!parsed.success) {
        t.missing += 1;
        continue;
      }
      const data = Object.fromEntries(Object.entries(parsed.data).filter(([k, v]) => v !== undefined && v !== now[k]));
      if (Object.keys(data).length) {
        t.changed += 1;
        patches.push({ model, id: row.id as string, data });
      } else t.unchanged += 1;
    }
    tables.push(t);
  }
  return { tables, patches };
}

export async function previewRestore(runId: string, instituteId: string, actorId: string) {
  const { archive, verified } = await loadArchive(runId, instituteId);
  const { tables } = await planPatches(archive, instituteId, actorId);
  return { backupCreatedAt: archive.createdAt, verified, tables };
}

export const restoreRequestSchema = z.object({ backupId: z.string().min(1).max(100), confirm: z.literal(true) }).strict();

export async function applyRestore(runId: string, instituteId: string, actorId: string) {
  const { archive, verified } = await loadArchive(runId, instituteId);
  if (!verified) throw new AccessError(422, "The backup checksum does not match. The archive may be damaged; restore was not attempted.");
  const { tables, patches } = await planPatches(archive, instituteId, actorId);
  await db.$transaction(async (tx) => {
    for (const p of patches) {
      const delegate = (tx as unknown as Record<string, { updateMany(a: Record<string, unknown>): Promise<{ count: number }> }>)[p.model[0].toLowerCase() + p.model.slice(1)];
      await delegate.updateMany({
        where: { ...databaseTables[p.model](instituteId), id: p.id, ...(p.model === "User" ? { role: { in: RESTORABLE_USER_ROLES } } : {}) },
        data: p.data,
      });
    }
    await tx.auditLog.create({
      data: {
        adminId: actorId,
        targetId: actorId,
        action: "DATABASE_BACKUP_RESTORED",
        metadata: JSON.stringify({ backupId: runId, backupCreatedAt: archive.createdAt, recordsRestored: patches.length, tables: tables.map((t) => ({ model: t.model, changed: t.changed })) }),
      },
    });
  }, { timeout: 60_000 });
  return { restored: patches.length, tables };
}
