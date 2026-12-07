import type { Prisma } from "@prisma/client";
import {
  COMPANIONS, companionInfo, isCompanionId, nextUnlock, resolveCompanion, unlockedBetween, unlockedCompanions,
  type CompanionId, type CompanionRole,
} from "@lms/companions";
import type { CompanionNudge, CompanionState, UserPreferences } from "@lms/types";
import { db } from "@/lib/db";
import { visibleSyllabusForms } from "@/lib/forms/visibility";
import { computeLevelInfo, totalExpForLevel } from "@/lib/gamification/exp-engine";

type Prefs = Partial<UserPreferences> & { [key: string]: unknown };

export function parsePreferences(raw: string | null | undefined): Prefs {
  try {
    const value = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value as Prefs : {};
  } catch {
    return {};
  }
}

/** Merge keys into User.preferences with optimistic concurrency (retries on a racing write). */
export async function updatePreferences(userId: string, patch: Prefs): Promise<Prefs> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { preferences: true } });
    if (!user) throw new Error("User not found");
    const next = { ...parsePreferences(user.preferences), ...patch };
    const result = await db.user.updateMany({
      where: { id: userId, preferences: user.preferences },
      data: { preferences: JSON.stringify(next) },
    });
    if (result.count === 1) return next;
  }
  throw new Error("Preferences changed while saving. Please try again.");
}

type Actor = { id: string; instituteId: string; role: string };

export async function studentProgress(userId: string) {
  const profile = await db.gamificationProfile.findUnique({ where: { studentId: userId }, select: { exp: true } });
  const exp = profile?.exp ?? 0;
  return { exp, info: computeLevelInfo(exp) };
}

function studentCourseScope(user: Actor): Prisma.CourseWhereInput {
  return { instituteId: user.instituteId, isArchived: false, enrollments: { some: { studentId: user.id, status: "APPROVED" } } };
}

/** Classwork due in the next `hours` that the student hasn't turned in. */
export async function upcomingWork(user: Actor, hours = 48, take = 5) {
  const now = new Date();
  return db.syllabusItem.findMany({
    where: {
      dueDate: { gte: now, lte: new Date(now.getTime() + hours * 3_600_000) },
      type: { not: "MATERIAL" },
      course: studentCourseScope(user),
      submissions: { none: { studentId: user.id, status: { in: ["SUBMITTED", "GRADED", "RETURNED"] } } },
      AND: [
        { OR: [{ targetGroups: { none: {} } }, { targetGroups: { some: { group: { members: { some: { studentId: user.id } } } } } }] },
        await visibleSyllabusForms(),
      ],
    },
    select: { id: true, title: true, dueDate: true, courseId: true, course: { select: { code: true } } },
    orderBy: { dueDate: "asc" },
    take,
  });
}

async function nudgesFor(user: Actor, role: CompanionRole, exp: number, level: number): Promise<CompanionNudge[]> {
  const nudges: CompanionNudge[] = [];
  try {
    if (role === "STUDENT") {
      const due = await upcomingWork(user, 48, 3);
      if (due.length === 1) {
        nudges.push({ id: `due-${due[0].id}`, text: `“${due[0].title}” is due soon. Want to take a look?`,
          action: { kind: "assignment", label: "Open it", courseId: due[0].courseId, itemId: due[0].id } });
      } else if (due.length > 1) {
        nudges.push({ id: `due-${due.map((d) => d.id).join(".")}`, text: `You have ${due.length} things due in the next 2 days.`,
          action: { kind: "calendar", label: "See deadlines" } });
      }
      const next = nextUnlock(level, role);
      if (next) {
        const xp = Math.max(0, totalExpForLevel(next.unlockLevel) - exp);
        nudges.push({ id: `unlock-${next.id}`, text: `${xp} XP until ${next.name} joins you at level ${next.unlockLevel}!`,
          action: { kind: "companions", label: "See companions" } });
      }
    } else {
      const pending = await db.studentSubmission.findFirst({
        where: { status: "SUBMITTED", grade: null, syllabusItem: { course: { instructorId: user.id, isArchived: false } } },
        select: { syllabusItemId: true, syllabusItem: { select: { title: true, courseId: true } } },
        orderBy: { updatedAt: "asc" },
      });
      if (pending) {
        const count = await db.studentSubmission.count({
          where: { status: "SUBMITTED", grade: null, syllabusItem: { course: { instructorId: user.id, isArchived: false } } },
        });
        nudges.push({ id: `grade-${count}`, text: count === 1 ? "One submission is waiting for your review." : `${count} submissions are waiting for your review.`,
          action: { kind: "submissions", label: "Start grading", courseId: pending.syllabusItem.courseId, itemId: pending.syllabusItemId } });
      }
    }
  } catch {
    // Nudges are optional; never block the companion.
  }
  return nudges;
}

export async function getCompanionState(user: Actor & { preferences?: string | null }, role: CompanionRole, options: { nudges?: boolean } = {}): Promise<CompanionState> {
  const stored = await db.user.findUnique({ where: { id: user.id }, select: { preferences: true } });
  let prefs = parsePreferences(stored?.preferences);

  let exp = 0, level = 1, progressPercent = 100, expToNextLevel = 0;
  if (role === "STUDENT") {
    const progress = await studentProgress(user.id);
    exp = progress.exp;
    level = progress.info.level;
    progressPercent = progress.info.progressPercent;
    expToNextLevel = Math.max(0, progress.info.expToNextLevel - progress.info.currentLevelProgress);
  }

  // First visit: remember the current level so only future unlocks are celebrated.
  let seen = typeof prefs.companion_seen_level === "number" ? prefs.companion_seen_level : null;
  if (role === "STUDENT" && seen === null) {
    prefs = await updatePreferences(user.id, { companion_seen_level: level }).catch(() => prefs);
    seen = level;
  }

  const unlockedIds = unlockedCompanions(level, role);
  const next = nextUnlock(level, role);
  const newlyUnlocked = role === "STUDENT" && seen !== null && level > seen ? unlockedBetween(seen, level) : [];

  return {
    role,
    level,
    exp,
    progressPercent,
    expToNextLevel,
    selectedId: resolveCompanion(prefs.companion_id, level, role),
    unlockedIds,
    nextUnlock: next ? { id: next.id, name: next.name, level: next.unlockLevel } : null,
    newlyUnlocked,
    hidden: prefs.companion_hidden === true,
    nudges: options.nudges === false ? [] : await nudgesFor(user, role, exp, level),
  };
}

export function validCompanionChoice(id: unknown, level: number, role: CompanionRole): id is CompanionId {
  return isCompanionId(id) && unlockedCompanions(level, role).includes(id);
}

export { COMPANIONS, companionInfo };
