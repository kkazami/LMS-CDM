import { NextResponse } from "next/server";
import type { FlashcardShareRecipient, FlashcardShareStatus } from "@lms/types";
import { db } from "@/lib/db";
import { AccessError, accountErrorResponse } from "@/lib/super-user-v1/actor";
import { denyLegacyApi } from "@/lib/super-user-v1/legacy-entry-guard";
import { classmateIds, requireIcsStudent, shareableStudentWhere } from "@/lib/flashcards/sharing";

export const dynamic = "force-dynamic";

/**
 * GET /api/flashcards/shares/recipients?q=&deckId=
 * Without q: the student's classmates (shared approved enrollments).
 * With q (2+ characters): ICS students matching name or student number, classmates first.
 */
export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, "GET flashcards/shares/recipients/route.ts");
  if (denial) return denial;

  try {
    const student = await requireIcsStudent(request);
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
    const deckId = url.searchParams.get("deckId");

    const classmates = await classmateIds(student);
    const base = shareableStudentWhere(student);
    const users = await db.user.findMany({
      where: q.length >= 2
        ? { ...base, OR: [{ name: { contains: q, mode: "insensitive" } }, { studentNumber: { contains: q, mode: "insensitive" } }] }
        : { ...base, id: { in: [...classmates].slice(0, 500) } },
      select: { id: true, name: true, section: true, avatarUrl: true },
      orderBy: { name: "asc" },
      take: q.length >= 2 ? 30 : 200,
    });

    const statuses = new Map<string, FlashcardShareStatus>();
    if (deckId && users.length) {
      const shares = await db.flashcardDeckShare.findMany({
        where: { deckId, senderId: student.id, recipientId: { in: users.map((user) => user.id) } },
        select: { recipientId: true, status: true },
      });
      for (const share of shares) statuses.set(share.recipientId, share.status as FlashcardShareStatus);
    }

    const recipients: FlashcardShareRecipient[] = users
      .map((user) => ({
        id: user.id,
        name: user.name,
        section: user.section,
        avatarUrl: user.avatarUrl,
        isClassmate: classmates.has(user.id),
        shareStatus: statuses.get(user.id) ?? null,
      }))
      .sort((a, b) => Number(b.isClassmate) - Number(a.isClassmate) || a.name.localeCompare(b.name));

    return NextResponse.json({ recipients }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AccessError) return accountErrorResponse(error);
    return NextResponse.json({ message: "Classmates could not be loaded. Try again." }, { status: 503 });
  }
}
