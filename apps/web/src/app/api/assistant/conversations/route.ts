import { companionActor, noStore } from "@/lib/companions/api";
import { listConversations } from "@/lib/assistant/conversations";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET assistant/conversations");
  if (denial) return denial;
  try {
    const { user } = await companionActor(request);
    return Response.json({ conversations: await listConversations(user.id) }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Clears all of the user's assistant history. */
export async function DELETE(request: Request) {
  const denial = await denyLegacyApi(request, "DELETE assistant/conversations");
  if (denial) return denial;
  try {
    const { user } = await companionActor(request);
    await db.assistantConversation.deleteMany({ where: { userId: user.id } });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
