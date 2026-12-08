import { NextResponse } from "next/server";
import { z } from "zod";
import type { FlashcardShareDetail, FlashcardShareStatus, ReceivedFlashcardShare, SentFlashcardShare } from "@lms/types";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { persistentLimit } from "@/lib/roster/rate-limit";
import { AccessError, accountErrorResponse, assertMutationOrigin } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";
import { parseTags, requireIcsStudent, serializeDeck, shareableStudentWhere } from "@/lib/flashcards/sharing";

export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "private, no-store" } };

const shareInput = z.object({
  deckId: z.string().min(1).max(200),
  recipientIds: z.array(z.string().min(1).max(200)).min(1).max(50),
  message: z.string().trim().max(300).default(""),
}).strict();

const respondInput = z.object({
  id: z.string().min(1).max(200),
  action: z.enum(["add", "dismiss"]),
}).strict();

const receivedSelect = {
  id: true,
  deckId: true,
  message: true,
  createdAt: true,
  sender: { select: { name: true } },
  deck: { select: { title: true, description: true, color: true, tags: true, _count: { select: { cards: true } } } },
} as const;

type ReceivedRow = {
  id: string; deckId: string; message: string; createdAt: Date;
  sender: { name: string };
  deck: { title: string; description: string; color: string; tags: string; _count: { cards: number } };
};

function toReceived(row: ReceivedRow): ReceivedFlashcardShare {
  return {
    id: row.id,
    deckId: row.deckId,
    title: row.deck.title,
    description: row.deck.description,
    color: row.deck.color,
    tags: parseTags(row.deck.tags),
    cardCount: row.deck._count.cards,
    senderName: row.sender.name,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  };
}

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof AccessError || error instanceof SyntaxError) return accountErrorResponse(error);
  return NextResponse.json({ message: fallback }, { status: 503 });
}

/**
 * GET /api/flashcards/shares            → decks classmates sent you (pending)
 * GET /api/flashcards/shares?id=…       → one received deck with its cards, for preview
 * GET /api/flashcards/shares?deckId=…   → who you already sent your deck to
 */
export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET flashcards/shares/route.ts");
  if (denial) return denial;

  try {
    const student = await requireIcsStudent(request);
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const deckId = url.searchParams.get("deckId");

    if (id) {
      const share = await db.flashcardDeckShare.findFirst({
        where: { id, recipientId: student.id, deck: { isArchived: false } },
        select: { ...receivedSelect, deck: { select: { ...receivedSelect.deck.select, cards: { select: { id: true, front: true, back: true, hint: true }, orderBy: { orderIndex: "asc" }, take: 500 } } } },
      });
      if (!share) throw new AccessError(404, "This shared deck is no longer available.");
      const detail: FlashcardShareDetail = { ...toReceived(share), cards: share.deck.cards };
      return NextResponse.json(detail, noStore);
    }

    if (deckId) {
      const deck = await db.flashcardDeck.findFirst({ where: { id: deckId, creatorId: student.id }, select: { id: true } });
      if (!deck) throw new AccessError(404, "Deck not found.");
      const rows = await db.flashcardDeckShare.findMany({
        where: { deckId },
        select: { id: true, recipientId: true, status: true, createdAt: true, recipient: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      });
      const sent: SentFlashcardShare[] = rows.map((row) => ({
        id: row.id,
        recipientId: row.recipientId,
        recipientName: row.recipient.name,
        status: row.status as FlashcardShareStatus,
        createdAt: row.createdAt.toISOString(),
      }));
      return NextResponse.json({ shares: sent }, noStore);
    }

    const rows = await db.flashcardDeckShare.findMany({
      where: { recipientId: student.id, status: "PENDING", deck: { isArchived: false } },
      select: receivedSelect,
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ shares: rows.map(toReceived) }, noStore);
  } catch (error) {
    return errorResponse(error, "Shared decks could not be loaded. Try again.");
  }
}

/** POST: send one of your decks to classmates. Re-sending a dismissed or added deck offers it again. */
export async function POST(request: Request) {
  const denial = await denyLegacyApi(request, "POST flashcards/shares/route.ts");
  if (denial) return denial;

  try {
    assertMutationOrigin(request);
    const student = await requireIcsStudent(request);
    const parsed = shareInput.safeParse(await request.json());
    if (!parsed.success) throw new AccessError(400, "Choose at least one classmate (up to 50 at a time).");
    const { deckId, message } = parsed.data;
    const recipientIds = [...new Set(parsed.data.recipientIds)];

    const deck = await db.flashcardDeck.findFirst({
      where: { id: deckId, creatorId: student.id, instituteId: student.instituteId, isArchived: false },
      select: { id: true, title: true, _count: { select: { cards: true } } },
    });
    if (!deck) throw new AccessError(404, "Deck not found.");
    if (deck._count.cards === 0) throw new AccessError(400, "Add at least one card before sharing this deck.");

    await persistentLimit(`flashcard-share:${student.id}`, 30, 60 * 60 * 1000);

    const recipients = await db.user.findMany({
      where: { ...shareableStudentWhere(student), id: { in: recipientIds } },
      select: { id: true },
    });
    if (recipients.length !== recipientIds.length) throw new AccessError(400, "You can only share with other ICS students.");

    const existing = await db.flashcardDeckShare.findMany({
      where: { deckId, recipientId: { in: recipientIds } },
      select: { recipientId: true, status: true },
    });
    const alreadyPending = new Set(existing.filter((row) => row.status === "PENDING").map((row) => row.recipientId));

    await db.$transaction(recipientIds.map((recipientId) => db.flashcardDeckShare.upsert({
      where: { deckId_recipientId: { deckId, recipientId } },
      create: { deckId, senderId: student.id, recipientId, message },
      update: { status: "PENDING", message, copiedDeckId: null },
    })));

    const notify = recipientIds.filter((id) => !alreadyPending.has(id));
    await Promise.all(notify.map((userId) => createNotification({
      userId,
      type: "REMINDER",
      title: "A classmate shared flashcards",
      message: `${student.name} shared "${deck.title}" (${deck._count.cards} card${deck._count.cards === 1 ? "" : "s"}) with you.`,
      link: "/ics/flashcards?tab=shared",
    })));

    return NextResponse.json({ shared: recipientIds.length }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "The deck could not be shared. Try again.");
  }
}

/** PATCH: add a received deck to your decks (as your own copy) or dismiss it. */
export async function PATCH(request: Request) {
  const denial = await denyLegacyApi(request, "PATCH flashcards/shares/route.ts");
  if (denial) return denial;

  try {
    assertMutationOrigin(request);
    const student = await requireIcsStudent(request);
    const parsed = respondInput.safeParse(await request.json());
    if (!parsed.success) throw new AccessError(400, "Invalid request.");
    const { id, action } = parsed.data;

    const share = await db.flashcardDeckShare.findFirst({
      where: { id, recipientId: student.id },
      select: { id: true, status: true, copiedDeckId: true, sender: { select: { name: true } } },
    });
    if (!share) throw new AccessError(404, "This shared deck is no longer available.");

    if (action === "dismiss") {
      await db.flashcardDeckShare.update({ where: { id }, data: { status: "DISMISSED" } });
      return NextResponse.json({ ok: true });
    }

    const result = await db.$transaction(async (tx) => {
      // Lock the row so a double tap can't create two copies.
      const current = await tx.flashcardDeckShare.updateMany({ where: { id, status: "PENDING" }, data: { status: "ADDED" } });
      if (current.count === 0) return null;
      const source = await tx.flashcardDeck.findFirst({
        where: { shares: { some: { id } }, isArchived: false },
        include: { cards: { orderBy: { orderIndex: "asc" }, take: 500 } },
      });
      if (!source) throw new AccessError(404, "This shared deck is no longer available.");
      const tags = parseTags(source.tags).filter((tag) => tag !== "shared");
      const copy = await tx.flashcardDeck.create({
        data: {
          title: source.title,
          description: source.description || `Shared by ${share.sender.name}`,
          tags: JSON.stringify([...tags, "shared"]),
          color: source.color,
          creatorId: student.id,
          instituteId: student.instituteId,
          cards: {
            create: source.cards.map((card, index) => ({
              front: card.front,
              back: card.back,
              hint: card.hint,
              attachments: card.attachments,
              orderIndex: index,
            })),
          },
        },
      });
      await tx.flashcardDeckShare.update({ where: { id }, data: { copiedDeckId: copy.id } });
      return serializeDeck(copy, source.cards.length);
    });

    if (!result) {
      // Already added earlier (e.g. on another device): return that copy if it still exists.
      const copy = share.copiedDeckId
        ? await db.flashcardDeck.findFirst({ where: { id: share.copiedDeckId, creatorId: student.id }, include: { _count: { select: { cards: true } } } })
        : null;
      if (!copy) throw new AccessError(409, "This deck was already handled.");
      return NextResponse.json({ deck: serializeDeck(copy, copy._count.cards) });
    }
    return NextResponse.json({ deck: result }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "The shared deck could not be added. Try again.");
  }
}

/** DELETE ?id=…: the sender takes back a share the classmate has not added yet. */
export async function DELETE(request: Request) {
  const denial = await denyLegacyApi(request, "DELETE flashcards/shares/route.ts");
  if (denial) return denial;

  try {
    assertMutationOrigin(request);
    const student = await requireIcsStudent(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new AccessError(400, "Missing share id.");
    const removed = await db.flashcardDeckShare.deleteMany({ where: { id, senderId: student.id, status: "PENDING" } });
    if (removed.count === 0) throw new AccessError(404, "This share can no longer be withdrawn.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "The share could not be withdrawn. Try again.");
  }
}
