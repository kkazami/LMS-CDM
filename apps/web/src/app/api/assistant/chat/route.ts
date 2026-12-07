import { z } from "zod";
import { isCompanionId, resolveCompanion } from "@lms/companions";
import { ASSISTANT_MESSAGE_LIMIT, type AssistantMessageMeta, type AssistantStreamEvent } from "@lms/types";
import { gatherContext } from "@/lib/assistant/context";
import { HISTORY_TURNS, ownedConversation, pruneConversations } from "@/lib/assistant/conversations";
import { buildSystemPrompt, conversationTitle } from "@/lib/assistant/prompt";
import { ProviderRateLimited, assistantConfigured, streamReply, type ChatTurn } from "@/lib/assistant/provider";
import { limitAuthenticatedOperation } from "@/lib/authenticated-rate-limits";
import { companionActor } from "@/lib/companions/api";
import { getCompanionState } from "@/lib/companions/state";
import { db } from "@/lib/db";
import { boundedJson } from "@/lib/roster/policy";
import { AccessError, errorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const input = z.object({
  conversationId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).optional(),
  message: z.string().trim().min(1).max(ASSISTANT_MESSAGE_LIMIT),
  companionId: z.string().max(40).optional(),
}).strict();

export async function POST(request: Request) {
  const denial = await denyLegacyApi(request, "POST assistant/chat");
  if (denial) return denial;

  let prepared: Awaited<ReturnType<typeof prepare>>;
  try {
    prepared = await prepare(request);
  } catch (error) {
    if (!(error instanceof AccessError)) console.error("[assistant/chat] could not start:", error instanceof Error ? error.message : error);
    return errorResponse(error);
  }
  const { user, role, conversation, userMessage, history, message, companionId, isNew } = prepared;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AssistantStreamEvent) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { /* client left */ }
      };
      send({ type: "start", conversationId: conversation.id, userMessageId: userMessage.id });
      let reply = "";
      let meta: AssistantMessageMeta = {};
      try {
        const context = await gatherContext(user, role, message);
        meta = { sources: context.sources, actions: context.actions };
        if (context.sources.length) send({ type: "sources", sources: context.sources });
        const system = buildSystemPrompt({ role, name: user.name ?? "", companionId, context: context.text });
        for await (const text of streamReply({ system, history, message, temperature: role === "STUDENT" ? 0.45 : 0.65, signal: request.signal })) {
          reply += text;
          send({ type: "delta", text });
        }
        if (context.actions.length) send({ type: "actions", actions: context.actions });
      } catch (error) {
        const rateLimited = error instanceof ProviderRateLimited;
        send({ type: "error", rateLimited, message: rateLimited
          ? "I'm getting a lot of questions right now. Try again in a minute."
          : "I couldn't answer just now. Please try again." });
      }

      try {
        const title = isNew ? conversationTitle(message) : conversation.title;
        if (reply.trim()) {
          const saved = await db.assistantMessage.create({
            data: { conversationId: conversation.id, role: "assistant", content: reply.slice(0, 20_000), meta: meta as object },
            select: { id: true },
          });
          await db.assistantConversation.update({ where: { id: conversation.id }, data: { title, updatedAt: new Date() } });
          send({ type: "done", messageId: saved.id, title });
        } else {
          await db.assistantConversation.update({ where: { id: conversation.id }, data: { title } });
          send({ type: "done", messageId: "", title });
        }
      } catch {
        send({ type: "done", messageId: "", title: conversation.title });
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

async function prepare(request: Request) {
  const { user, role } = await companionActor(request);
  const parsed = input.safeParse(await boundedJson(request, 16_384));
  if (!parsed.success) throw new AccessError(400, `Write a message up to ${ASSISTANT_MESSAGE_LIMIT} characters.`);
  if (!assistantConfigured()) throw new AccessError(503, "The assistant isn't set up on this server yet.");
  await limitAuthenticatedOperation("assistantMessage", user.id);
  await limitAuthenticatedOperation("assistantHourly", user.id);

  const state = await getCompanionState(user, role, { nudges: false });
  const companionId = isCompanionId(parsed.data.companionId)
    ? resolveCompanion(parsed.data.companionId, state.level, role)
    : (state.selectedId as ReturnType<typeof resolveCompanion>);

  let conversation: { id: string; title: string };
  let isNew = false;
  if (parsed.data.conversationId) {
    conversation = await ownedConversation(user.id, parsed.data.conversationId);
  } else {
    conversation = await db.assistantConversation.create({ data: { userId: user.id, companionId }, select: { id: true, title: true } });
    isNew = true;
    await pruneConversations(user.id).catch(() => {});
  }

  const previous = await db.assistantMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "desc" },
    take: HISTORY_TURNS,
    select: { role: true, content: true },
  });
  const history: ChatTurn[] = previous.reverse().map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.content.slice(0, 4000) }));
  const userMessage = await db.assistantMessage.create({
    data: { conversationId: conversation.id, role: "user", content: parsed.data.message },
    select: { id: true },
  });
  return { user, role, conversation, userMessage, history, message: parsed.data.message, companionId, isNew };
}
