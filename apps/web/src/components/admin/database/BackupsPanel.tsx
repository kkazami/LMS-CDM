"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Download, FolderArchive, Loader2, RotateCcw, ShieldCheck, X, XCircle, Zap } from "lucide-react";
import Link from "next/link";
import type { InstituteTheme } from "@/lib/theme";
import { toast } from "@/components/common/Toast";
import { downloadApiFile } from "@/lib/client-download";
import { isReadableError } from '@/lib/readable-error';

export interface BackupRunInfo {
  id: string;
  kind: string;
  status: "RUNNING" | "SUCCEEDED" | "FAILED";
  tables: Record<string, number>;
  rowCount: number;
  sizeBytes: number;
  checksum: string;
  storage: string;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  triggeredBy: string;
  durationMs: number | null;
}

interface Schedule {
  enabled: boolean;
  frequency: string;
  retentionCount: number;
  nextRun: string | null;
  lastRun: string | null;
  lastSuccess: string | null;
  storageTarget: string;
}

interface RestorePreview {
  backupCreatedAt: string;
  verified: boolean;
  tables: { model: string; inBackup: number; changed: number; unchanged: number; missing: number; fields: string[] }[];
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—");
const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

function StatusBadge({ status }: { status: BackupRunInfo["status"] }) {
  const map = {
    SUCCEEDED: { icon: CheckCircle2, cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", label: "Completed" },
    FAILED: { icon: XCircle, cls: "bg-red-500/15 text-red-600 dark:text-red-400", label: "Failed" },
    RUNNING: { icon: Loader2, cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400", label: "Running" },
  } as const;
  const s = map[status] ?? map.RUNNING;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${s.cls}`}>
      <s.icon className={`h-3 w-3 ${status === "RUNNING" ? "animate-spin" : ""}`} aria-hidden />
      {s.label}
    </span>
  );
}

export function BackupsPanel({
  theme,
  instituteCode,
  createSignal,
  onCount,
  onOpenTableRestore,
}: {
  theme: InstituteTheme;
  instituteCode: string;
  createSignal: number;
  onCount: (n: number) => void;
  onOpenTableRestore: () => void;
}) {
  const [backups, setBackups] = useState<BackupRunInfo[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ backup: BackupRunInfo; data: RestorePreview } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/database/backup", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.message === "string" ? data.message : "");
      setBackups(data.backups ?? []);
      setSchedule(data.schedule ?? null);
      onCount((data.backups ?? []).length);
    } catch (e) {
      toast.error("Backups unavailable", (e instanceof Error && e.message) || "Could not load backup history. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, [onCount]);

  useEffect(() => {
    load();
  }, [load]);

  const create = useCallback(async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/database/backup", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? "Backup failed.");
      toast.success("Backup completed", `${data.backup.rowCount.toLocaleString()} records saved (${size(data.backup.sizeBytes)}).`);
      window.electronAPI?.notify?.({ title: "Backup completed", body: `${data.backup.rowCount.toLocaleString()} records saved.` });
    } catch (e) {
      toast.error("Backup failed", isReadableError(e) ? e.message : "The backup could not be created.");
    } finally {
      setCreating(false);
      load();
    }
  }, [load]);

  useEffect(() => {
    if (createSignal > 0) create();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createSignal]);

  const download = async (b: BackupRunInfo) => {
    setBusyId(b.id);
    try {
      const { fileName } = await downloadApiFile(`/api/admin/database/backup?download=${encodeURIComponent(b.id)}`, `${instituteCode}-backup.json.gz`);
      toast.success("Backup downloaded", fileName);
    } catch (e) {
      toast.error("Download failed", isReadableError(e) ? e.message : "Could not download the backup.");
    } finally {
      setBusyId(null);
    }
  };

  const verify = async (b: BackupRunInfo) => {
    setBusyId(b.id);
    try {
      const res = await fetch(`/api/admin/database/backup?verify=${encodeURIComponent(b.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      if (data.verified) toast.success("Integrity verified", "The archive matches its SHA-256 checksum.");
      else toast.error("Checksum mismatch", "This archive appears damaged. Do not restore from it.");
    } catch (e) {
      toast.error("Verification failed", isReadableError(e) ? e.message : "Could not verify the backup.");
    } finally {
      setBusyId(null);
    }
  };

  const openRestore = async (b: BackupRunInfo) => {
    setBusyId(b.id);
    try {
      const res = await fetch(`/api/admin/database/backup/restore?backupId=${encodeURIComponent(b.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setPreview({ backup: b, data });
    } catch (e) {
      toast.error("Preview failed", isReadableError(e) ? e.message : "Could not prepare the restore preview.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmRestore = async () => {
    if (!preview) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/admin/database/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backupId: preview.backup.id, confirm: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      toast.success("Restore completed", data.message);
      setPreview(null);
    } catch (e) {
      toast.error("Restore failed", isReadableError(e) ? e.message : "No changes were made.");
    } finally {
      setRestoring(false);
    }
  };

  const latest = backups.find((b) => b.status === "SUCCEEDED");
  const changes = preview?.data.tables.reduce((a, t) => a + t.changed, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-white/5 dark:bg-[#141721] sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <FolderArchive className="h-5 w-5" style={{ color: theme.colors.primary }} aria-hidden />
            Backups &amp; Recovery
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Each backup is a compressed archive of this institute&apos;s records with a SHA-256 checksum. Download a copy to keep it off-site.
          </p>
        </div>
        <div className="flex w-full items-center gap-3 sm:w-auto">
          <button
            onClick={onOpenTableRestore}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition-all hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <RotateCcw className="h-4 w-4 text-emerald-500" aria-hidden />
            Restore from table export
          </button>
          <button
            onClick={create}
            disabled={creating}
            className="flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-opacity disabled:opacity-50"
            style={{ backgroundColor: theme.colors.primary }}
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FolderArchive className="h-4 w-4" aria-hidden />}
            {creating ? "Backing up…" : "Create backup now"}
          </button>
        </div>
      </div>

      {/* Status & schedule */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-white/5 dark:bg-[#141721]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Last successful backup</p>
          <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{latest ? fmt(latest.finishedAt) : "No backup yet"}</p>
          {latest && (
            <p className="mt-0.5 text-xs text-slate-500">
              {latest.rowCount.toLocaleString()} records · {size(latest.sizeBytes)}
            </p>
          )}
        </div>
        <div className="rounded-3xl border border-blue-200/60 bg-linear-to-r from-blue-50/80 to-indigo-50/50 p-5 shadow-xs dark:border-blue-500/10 dark:from-[#131B2E] dark:to-[#171A29] md:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <Zap className="h-4 w-4 text-blue-500" aria-hidden />
            <h4 className="text-sm font-black text-slate-900 dark:text-white">Automatic backup schedule</h4>
            {schedule && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${schedule.enabled ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-slate-500/15 text-slate-600 dark:text-slate-400"}`}
              >
                {schedule.enabled ? "On" : "Off"}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {schedule ? (
              <>
                {schedule.frequency} · keeps the newest {schedule.retentionCount} archives · {schedule.storageTarget}
              </>
            ) : (
              "Loading schedule…"
            )}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-blue-500" aria-hidden />
              Next run: {schedule?.enabled ? fmt(schedule.nextRun) : "Not scheduled"}
            </span>
            <Link href={`/${instituteCode}/admin/settings`} className="font-semibold underline-offset-2 hover:underline" style={{ color: theme.colors.primary }}>
              Change in System Settings
            </Link>
          </div>
        </div>
      </div>

      {/* History */}
      <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-white/10 dark:bg-[#141721]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase tracking-wider text-slate-600 dark:border-white/10 dark:bg-[#1A1D27] dark:text-slate-300">
            <tr>
              <th className="p-4">Started</th>
              <th className="p-4">Type</th>
              <th className="p-4">Status</th>
              <th className="p-4">Records</th>
              <th className="p-4">Size</th>
              <th className="p-4">Checksum (SHA-256)</th>
              <th className="p-4">By</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" aria-label="Loading backups" />
                </td>
              </tr>
            ) : backups.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-500">
                  No backups yet. Select <strong>Create backup now</strong> to make the first one.
                </td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/2">
                  <td className="p-4 font-mono text-slate-600 dark:text-slate-300">
                    {fmt(b.startedAt)}
                    {b.durationMs != null && <span className="block text-[10px] text-slate-400">{(b.durationMs / 1000).toFixed(1)} s</span>}
                  </td>
                  <td className="p-4 text-slate-600 dark:text-slate-300">{b.kind === "SCHEDULED" ? "Scheduled" : "Manual"}</td>
                  <td className="p-4">
                    <StatusBadge status={b.status} />
                    {b.error && <span className="mt-1 block max-w-[220px] text-[10px] text-red-500">{b.error}</span>}
                    {b.storage === "EXPIRED" && <span className="mt-1 block text-[10px] text-slate-400">Archive removed (retention)</span>}
                  </td>
                  <td className="p-4 text-slate-600 dark:text-slate-300">
                    {b.rowCount.toLocaleString()}
                    <span className="block text-[10px] text-slate-400">{Object.keys(b.tables ?? {}).length} tables</span>
                  </td>
                  <td className="p-4 font-mono text-slate-700 dark:text-slate-300">{b.status === "SUCCEEDED" ? size(b.sizeBytes) : "—"}</td>
                  <td className="p-4 font-mono text-[10px] text-slate-500" title={b.checksum}>
                    {b.checksum ? `${b.checksum.slice(0, 12)}…` : "—"}
                  </td>
                  <td className="p-4 text-slate-500">{b.triggeredBy}</td>
                  <td className="p-4">
                    {b.status === "SUCCEEDED" && b.storage === "DATABASE" && (
                      <div className="flex justify-end gap-1.5">
                        <RowButton onClick={() => download(b)} disabled={busyId === b.id} icon={Download} label="Download" />
                        <RowButton onClick={() => verify(b)} disabled={busyId === b.id} icon={ShieldCheck} label="Verify" />
                        <RowButton onClick={() => openRestore(b)} disabled={busyId === b.id} icon={RotateCcw} label="Restore" />
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="restore-title">
          <div className="w-full max-w-2xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#141721]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="restore-title" className="text-lg font-black text-slate-900 dark:text-white">
                  Review restore
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Backup from {fmt(preview.data.backupCreatedAt)} ·{" "}
                  {preview.data.verified ? (
                    <span className="font-semibold text-emerald-600">checksum verified</span>
                  ) : (
                    <span className="font-semibold text-red-600">checksum mismatch — restore blocked</span>
                  )}
                </p>
              </div>
              <button onClick={() => setPreview(null)} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-2">Records</th>
                  <th className="py-2 text-right">In backup</th>
                  <th className="py-2 text-right">Will be restored</th>
                  <th className="py-2 text-right">Unchanged</th>
                  <th className="py-2 text-right">Not found now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {preview.data.tables.map((t) => (
                  <tr key={t.model}>
                    <td className="py-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{t.model}</span>
                      <span className="block text-[10px] text-slate-400">Fields: {t.fields.join(", ")}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{t.inBackup}</td>
                    <td className="py-2 text-right font-bold tabular-nums">{t.changed}</td>
                    <td className="py-2 text-right tabular-nums">{t.unchanged}</td>
                    <td className="py-2 text-right tabular-nums">{t.missing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              <p>
                Restore puts back names, descriptions and profile details of records that still exist. It never deletes records, changes roles or
                passwords, or recreates deleted records. The action is recorded in the audit log.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPreview(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-white/10">
                Cancel
              </button>
              <button
                onClick={confirmRestore}
                disabled={restoring || !preview.data.verified || changes === 0}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: theme.colors.primary }}
              >
                {restoring && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                {changes === 0 ? "Nothing to restore" : `Restore ${changes} record${changes === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RowButton({ onClick, disabled, icon: Icon, label }: { onClick: () => void; disabled: boolean; icon: typeof Download; label: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition-colors hover:bg-slate-200 disabled:opacity-50 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
    >
      <Icon className="h-3.5 w-3.5 text-blue-500" aria-hidden />
      {label}
    </button>
  );
}
