import { NextResponse } from "next/server";
import { isSchemaPendingError, schemaPendingResponse } from "@/lib/schema-pending";
import { z } from "zod";
import { databaseAdministrator } from "@/lib/admin-database";
import { applyRestore, previewRestore, restoreRequestSchema } from "@/lib/admin-backup";
import { boundedJson } from "@/lib/roster/policy";
import { accountErrorResponse, assertMutationOrigin } from "@/lib/super-user-v1/actor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/admin/database/backup/restore?backupId=<id> — dry run: what a restore would change. */
export async function GET(request: Request) {
  try {
    const actor = await databaseAdministrator(request);
    assertMutationOrigin(request);
    const id = z.string().min(1).max(100).safeParse(new URL(request.url).searchParams.get("backupId"));
    if (!id.success) return NextResponse.json({ message: "Choose a backup to preview." }, { status: 400 });
    return NextResponse.json(await previewRestore(id.data, actor.instituteId, actor.id));
  } catch (error) {
    if (isSchemaPendingError(error)) return schemaPendingResponse();
    return accountErrorResponse(error);
  }
}

/** POST { backupId, confirm: true } — restore allowed fields of existing records from a verified backup. */
export async function POST(request: Request) {
  try {
    const actor = await databaseAdministrator(request);
    assertMutationOrigin(request);
    const body = restoreRequestSchema.parse(await boundedJson(request, 4096));
    const result = await applyRestore(body.backupId, actor.instituteId, actor.id);
    return NextResponse.json({ success: true, ...result, message: `Restored ${result.restored} record(s) from the backup.` });
  } catch (error) {
    if (isSchemaPendingError(error)) return schemaPendingResponse();
    if (error instanceof z.ZodError) return NextResponse.json({ message: "Confirm the restore for a specific backup." }, { status: 400 });
    return accountErrorResponse(error);
  }
}
