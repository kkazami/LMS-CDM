import type { FlashcardDeck } from "@lms/types";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth-session";
import { AccessError } from "@/lib/super-user-v1/actor";

export type IcsStudent = {
  id: string;
  name: string;
  instituteId: string;
};

/** Deck sharing is an ICS student feature; every share endpoint starts here. */
export async function requireIcsStudent(request: Request): Promise<IcsStudent> {
  const session = await getSession(request);
  if (!session) throw new AccessError(401, "Unauthorized.");
  const { user } = session;
  if (String(user.role).toUpperCase() !== "STUDENT") throw new AccessError(403, "Flashcards are only available to students.");
  if (user.institute?.code?.toLowerCase() !== "ics" || !user.instituteId) {
    throw new AccessError(403, "Sharing flashcard decks is available to ICS students.");
  }
  return { id: user.id, name: user.name, instituteId: user.instituteId };
}

/** Students the user shares an approved course enrollment with. */
export async function classmateIds(student: IcsStudent): Promise<Set<string>> {
  const rows = await db.enrollment.findMany({
    where: {
      status: "APPROVED",
      studentId: { not: student.id },
      course: { instituteId: student.instituteId, enrollments: { some: { studentId: student.id, status: "APPROVED" } } },
    },
    select: { studentId: true },
    distinct: ["studentId"],
    take: 2000,
  });
  return new Set(rows.map((row) => row.studentId));
}

/** Where a recipient may receive a deck: an active ICS student other than the sender. */
export function shareableStudentWhere(student: IcsStudent) {
  return {
    id: { not: student.id },
    instituteId: student.instituteId,
    role: "STUDENT",
    isActive: true,
    activationStatus: "ACTIVE" as const,
  };
}

export function serializeDeck(deck: {
  id: string; title: string; description: string; tags: string; color: string; courseId: string | null;
  creatorId: string; instituteId: string; isArchived: boolean; createdAt: Date; updatedAt: Date;
}, cardCount: number, courseTitle: string | null = null): FlashcardDeck {
  return {
    id: deck.id,
    title: deck.title,
    description: deck.description,
    tags: parseTags(deck.tags),
    color: deck.color,
    courseId: deck.courseId,
    courseTitle,
    creatorId: deck.creatorId,
    instituteId: deck.instituteId,
    isArchived: deck.isArchived,
    cardCount,
    correctCount: 0,
    createdAt: deck.createdAt.toISOString(),
    updatedAt: deck.updatedAt.toISOString(),
  };
}

export function parseTags(tags: string): string[] {
  try {
    const parsed: unknown = JSON.parse(tags);
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === "string") : [];
  } catch {
    return [];
  }
}
