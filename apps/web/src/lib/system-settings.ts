import { z } from "zod";
import { db } from "@/lib/db";
import { orSchemaPending } from "@/lib/schema-pending";

/**
 * Institute configuration managed in Admin > System Settings. Each key has a
 * schema and default; every value here is read by a live feature.
 */

export const SETTING_DEFINITIONS = {
  "backup.scheduleEnabled": {
    group: "Backup & recovery",
    label: "Automatic daily backup",
    help: "Create a backup every day at 2:00 AM (Asia/Manila).",
    kind: "boolean",
    schema: z.boolean(),
    default: true,
  },
  "backup.retentionCount": {
    group: "Backup & recovery",
    label: "Backups to keep",
    help: "Older backup archives are removed automatically; their history entries remain.",
    kind: "number",
    min: 1,
    max: 90,
    schema: z.number().int().min(1).max(90),
    default: 14,
  },
  "reports.defaultPeriodDays": {
    group: "Reports",
    label: "Default reporting period",
    help: "Period preselected when an administrator opens Reports.",
    kind: "select",
    options: [
      { value: 30, label: "Last 30 days" },
      { value: 182, label: "Last 6 months" },
      { value: 365, label: "Last 12 months" },
    ],
    schema: z.union([z.literal(30), z.literal(182), z.literal(365)]),
    default: 30,
  },
  "system.announcementBanner": {
    group: "Communication",
    label: "Institute-wide notice banner",
    help: "Shown at the top of every dashboard page for this institute. Leave empty to hide.",
    kind: "text",
    maxLength: 200,
    schema: z.string().trim().max(200),
    default: "",
  },
  "support.responseTargetHours": {
    group: "Communication",
    label: "Support response target (hours)",
    help: "Shown to users when they report a problem, and used to flag overdue tickets.",
    kind: "number",
    min: 1,
    max: 168,
    schema: z.number().int().min(1).max(168),
    default: 48,
  },
} as const;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;
export type SettingValue = boolean | number | string;
export const SETTING_KEYS = Object.keys(SETTING_DEFINITIONS) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_DEFINITIONS, key);
}

export async function getSettings(instituteId: string): Promise<Record<SettingKey, SettingValue> & { _meta: Record<string, { updatedAt: string; updatedById: string | null }> }> {
  // Before the SystemSetting migration is applied every key reads as its default.
  const rows = await db.systemSetting
    .findMany({ where: { instituteId }, select: { key: true, value: true, updatedAt: true, updatedById: true } })
    .catch(orSchemaPending([]));
  const values = Object.fromEntries(SETTING_KEYS.map((k) => [k, SETTING_DEFINITIONS[k].default])) as Record<SettingKey, SettingValue>;
  const meta: Record<string, { updatedAt: string; updatedById: string | null }> = {};
  for (const row of rows) {
    if (!isSettingKey(row.key)) continue;
    const parsed = SETTING_DEFINITIONS[row.key].schema.safeParse(row.value);
    if (parsed.success) values[row.key] = parsed.data;
    meta[row.key] = { updatedAt: row.updatedAt.toISOString(), updatedById: row.updatedById };
  }
  return { ...values, _meta: meta };
}

export async function getSetting<K extends SettingKey>(instituteId: string, key: K): Promise<(typeof SETTING_DEFINITIONS)[K]["default"] | SettingValue> {
  const row = await db.systemSetting
    .findUnique({ where: { instituteId_key: { instituteId, key } }, select: { value: true } })
    .catch(orSchemaPending(null));
  const parsed = SETTING_DEFINITIONS[key].schema.safeParse(row?.value);
  return parsed.success ? parsed.data : SETTING_DEFINITIONS[key].default;
}

/** Daily at 18:00 UTC = 02:00 Asia/Manila (see vercel.json cron for /api/cron/backup). */
export function nextBackupRun(now = new Date()): Date {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 0, 0));
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

export async function getBackupSchedule(instituteId: string) {
  const [enabled, retentionCount] = await Promise.all([getSetting(instituteId, "backup.scheduleEnabled"), getSetting(instituteId, "backup.retentionCount")]);
  return {
    enabled: enabled === true,
    frequency: "Daily at 2:00 AM (Asia/Manila)",
    retentionCount: Number(retentionCount),
    retentionDays: Number(retentionCount),
    nextRun: enabled === true ? nextBackupRun().toISOString() : null,
  };
}
