import { companionActor, noStore } from "@/lib/companions/api";
import { conversationMessages, ownedConversation } from "@/lib/assistant/conversations";
import { db } from "@/lib/db";
import { AccessError, errorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ conversationId: string }> };

function validId(id: string) {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new AccessError(404, "Conversation not found.");
  return id;
}

export async function GET(request: Request, { params }: Params) {
  const denial = await denyLegacyApi(request, "GET assistant/conversations/[id]");
  if (denial) return denial;
  try {
    const { user } = await companionActor(request);
    const conversation = await ownedConversation(user.id, validId((await params).conversationId));
    return Response.json({ ...conversation, messages: await conversationMessages(conversation.id) }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const denial = await denyLegacyApi(request, "DELETE assistant/conversations/[id]");
  if (denial) return denial;
  try {
    const { user } = await companionActor(request);
    const conversation = await ownedConversation(user.id, validId((await params).conversationId));
    await db.assistantConversation.deleteMany({ where: { id: conversation.id, userId: user.id } });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
