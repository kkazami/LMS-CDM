import { inlineText, parseMarkdown } from "@lms/companions";
import type { AssistantConversationSummary, AssistantMessageDTO, AssistantMessageMeta } from "@lms/types";
import { db } from "@/lib/db";
import { AccessError } from "@/lib/super-user-v1/actor";

/** Conversations kept per user; older ones are pruned. */
export const CONVERSATION_LIMIT = 40;
export const HISTORY_TURNS = 12;

export async function ownedConversation(userId: string, conversationId: string) {
  const conversation = await db.assistantConversation.findFirst({ where: { id: conversationId, userId }, select: { id: true, title: true } });
  if (!conversation) throw new AccessError(404, "Conversation not found.");
  return conversation;
}

export async function listConversations(userId: string): Promise<AssistantConversationSummary[]> {
  const rows = await db.assistantConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: CONVERSATION_LIMIT,
    select: { id: true, title: true, updatedAt: true, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { content: true } } },
  });
  return rows.map((r) => ({
    id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString(),
    preview: plainPreview(r.messages[0]?.content ?? ""),
  }));
}

export function toMessageDTO(m: { id: string; role: string; content: string; createdAt: Date; meta: unknown }): AssistantMessageDTO {
  return { id: m.id, role: m.role === "user" ? "user" : "assistant", content: m.content, createdAt: m.createdAt.toISOString(), meta: (m.meta ?? null) as AssistantMessageMeta | null };
}

export async function conversationMessages(conversationId: string, take = 100): Promise<AssistantMessageDTO[]> {
  const rows = await db.assistantMessage.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take });
  return rows.reverse().map(toMessageDTO);
}

export async function pruneConversations(userId: string) {
  const stale = await db.assistantConversation.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, skip: CONVERSATION_LIMIT, select: { id: true } });
  if (stale.length) await db.assistantConversation.deleteMany({ where: { id: { in: stale.map((s) => s.id) }, userId } });
}

/** First ~90 characters of a reply as plain text (no Markdown symbols). */
export function plainPreview(content: string): string {
  return parseMarkdown(content.slice(0, 600))
    .map((b) => (b.type === "code" ? b.text : b.type === "list" ? b.items.map(inlineText).join(", ") : inlineText(b.children)))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}
