import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSchemaPendingError, schemaPendingResponse } from "@/lib/schema-pending";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";
import { getClientIp, requireAdmin } from "@/lib/rbac";
import { boundedJson } from "@/lib/roster/policy";
import { SETTING_DEFINITIONS, getSettings, isSettingKey, type SettingKey } from "@/lib/system-settings";

export const dynamic = "force-dynamic";

function errorResponse(err: unknown) {
  const e = err as { status?: number; message?: string };
  return NextResponse.json({ message: e.message ?? "Internal server error." }, { status: e.status ?? 500 });
}

/** GET /api/admin/settings — current institute configuration, defaults and last change info. */
export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET admin/settings/route.ts");
  if (denial) return denial;
  try {
    const session = await requireAdmin();
    const { _meta, ...values } = await getSettings(session.user.instituteId);
    const editors = [...new Set(Object.values(_meta).map((m) => m.updatedById).filter((id): id is string => !!id))];
    const names = new Map((await db.user.findMany({ where: { id: { in: editors } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    const history = await db.auditLog.findMany({
      where: { action: "SETTINGS_UPDATED", admin: { instituteId: session.user.instituteId } },
      select: { id: true, metadata: true, createdAt: true, admin: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return NextResponse.json({
      values,
      defaults: Object.fromEntries(Object.entries(SETTING_DEFINITIONS).map(([k, d]) => [k, d.default])),
      updated: Object.fromEntries(Object.entries(_meta).map(([k, m]) => [k, { at: m.updatedAt, by: m.updatedById ? names.get(m.updatedById) ?? "Administrator" : null }])),
      history: history.map((h) => {
        let changes: unknown = [];
        try {
          changes = JSON.parse(h.metadata).changes ?? [];
        } catch {}
        return { id: h.id, at: h.createdAt.toISOString(), by: h.admin.name, changes };
      }),
    });
  } catch (err) {
    if (isSchemaPendingError(err)) return schemaPendingResponse();
    return errorResponse(err);
  }
}

const bodySchema = z.object({ changes: z.record(z.string(), z.unknown()) }).strict();

/** PUT { changes: { key: value } } — validate, apply atomically and audit every changed key. */
export async function PUT(request: Request) {
  const denial = await denyLegacyApi(request, "PUT admin/settings/route.ts");
  if (denial) return denial;
  try {
    const session = await requireAdmin();
    const parsed = bodySchema.safeParse(await boundedJson(request, 16 * 1024));
    if (!parsed.success) return NextResponse.json({ message: "Send the settings to change." }, { status: 400 });
    const instituteId = session.user.instituteId;
    const { _meta: _m, ...current } = await getSettings(instituteId);

    const changes: { key: SettingKey; label: string; before: unknown; after: unknown }[] = [];
    for (const [key, raw] of Object.entries(parsed.data.changes)) {
      if (!isSettingKey(key)) return NextResponse.json({ message: `Unknown setting: ${key}` }, { status: 400 });
      const def = SETTING_DEFINITIONS[key];
      const value = def.schema.safeParse(raw);
      if (!value.success) return NextResponse.json({ message: `${def.label}: ${value.error.issues[0]?.message ?? "invalid value"}` }, { status: 400 });
      if (value.data !== current[key]) changes.push({ key, label: def.label, before: current[key], after: value.data });
    }
    if (changes.length === 0) return NextResponse.json({ message: "No changes to apply.", changed: 0 });

    await db.$transaction(async (tx) => {
      for (const c of changes) {
        await tx.systemSetting.upsert({
          where: { instituteId_key: { instituteId, key: c.key } },
          create: { instituteId, key: c.key, value: c.after as never, updatedById: session.user.id },
          update: { value: c.after as never, updatedById: session.user.id },
        });
      }
      await tx.auditLog.create({
        data: {
          adminId: session.user.id,
          targetId: session.user.id,
          action: "SETTINGS_UPDATED",
          ipAddress: getClientIp(request),
          metadata: JSON.stringify({ changes }),
        },
      });
    });
    return NextResponse.json({ message: `${changes.length} setting${changes.length === 1 ? "" : "s"} updated.`, changed: changes.length });
  } catch (err) {
    if (isSchemaPendingError(err)) return schemaPendingResponse();
    return errorResponse(err);
  }
}
