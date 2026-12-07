import { z } from "zod";
import { companionActor, noStore } from "@/lib/companions/api";
import { getCompanionState, updatePreferences, validCompanionChoice } from "@/lib/companions/state";
import { boundedJson } from "@/lib/roster/policy";
import { AccessError, errorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET companion");
  if (denial) return denial;
  try {
    const { user, role } = await companionActor(request);
    const nudges = new URL(request.url).searchParams.get("nudges") !== "0";
    return Response.json(await getCompanionState(user, role, { nudges }), { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

const updateInput = z.object({
  companionId: z.string().max(40).optional(),
  hidden: z.boolean().optional(),
}).strict();

export async function PATCH(request: Request) {
  const denial = await denyLegacyApi(request, "PATCH companion");
  if (denial) return denial;
  try {
    const { user, role } = await companionActor(request);
    const input = updateInput.safeParse(await boundedJson(request, 2048));
    if (!input.success) throw new AccessError(400, "Invalid companion settings.");
    const current = await getCompanionState(user, role, { nudges: false });
    const patch: { companion_id?: string; companion_hidden?: boolean } = {};
    if (input.data.companionId !== undefined) {
      if (!validCompanionChoice(input.data.companionId, current.level, role)) throw new AccessError(403, "That companion is still locked.");
      patch.companion_id = input.data.companionId;
    }
    if (input.data.hidden !== undefined) patch.companion_hidden = input.data.hidden;
    if (Object.keys(patch).length) await updatePreferences(user.id, patch);
    return Response.json(await getCompanionState(user, role, { nudges: false }), { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
