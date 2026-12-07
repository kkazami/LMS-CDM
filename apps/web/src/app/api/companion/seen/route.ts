import { companionActor, noStore } from "@/lib/companions/api";
import { studentProgress, updatePreferences } from "@/lib/companions/state";
import { errorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";

export const dynamic = "force-dynamic";

/** Marks every unlock up to the student's current level as celebrated. */
export async function POST(request: Request) {
  const denial = await denyLegacyApi(request, "POST companion/seen");
  if (denial) return denial;
  try {
    const { user, role } = await companionActor(request);
    if (role === "STUDENT") {
      const { info } = await studentProgress(user.id);
      await updatePreferences(user.id, { companion_seen_level: info.level });
    }
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
