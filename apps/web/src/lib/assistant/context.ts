import type { CompanionRole } from "@lms/companions";
import { companionInfo, nextUnlock } from "@lms/companions";
import type { AssistantAction, AssistantSource } from "@lms/types";
import { db } from "@/lib/db";
import { totalExpForLevel } from "@/lib/gamification/exp-engine";
import { findIcsHelpGuides } from "@/lib/ics-help-guides";
import { studentProgress, upcomingWork } from "@/lib/companions/state";

type Actor = { id: string; instituteId: string; role: string; name?: string | null };

export interface AssistantContext {
  sources: AssistantSource[];
  /** Plain-text LMS facts for the system prompt. */
  text: string;
  actions: AssistantAction[];
}

const STUDENT_INTENTS: Array<[AssistantSource, RegExp]> = [
  ["deadlines", /\b(due|deadline|assignments?|homework|tasks?|quiz(zes)?|exams?|submit|submission|pending|overdue|missing|todo|to-do|schedule|today|tomorrow|tonight|this week|next week|what should i|what do i|plan|prioriti[sz]e|busy|workload)\b/i],
  ["grades", /\b(grades?|scores?|marks?|gwa|average|passing|failing|results?|points|how am i doing|performance)\b/i],
  ["announcements", /\b(announce\w*|news|updates?|notices?|posted|instructor said|teacher said)\b/i],
  ["codelab", /\b(code ?lab|coding|programming|python|java|javascript|c\+\+|c#|sql|html|css|track|practice problems?)\b/i],
  ["level", /\b(level|xp|exp|rank|companions?|unlock\w*|pets?|badges?|leaderboard|streak|pompom|mochino|sproutty|nyanko|berrybloom|momo|pudgemo|frosti|mochilune)\b/i],
  ["help", /\b(how (do|to|can)|where (is|do|can)|can't find|cannot find|navigate|button|feature|settings|upload|join (a )?class|class code|password|profile|notifications?|lms|app)\b/i],
];

const INSTRUCTOR_INTENTS: Array<[AssistantSource, RegExp]> = [
  ["to_grade", /\b(grade|grading|submissions?|review|check|pending|backlog|turned in|to do|todo)\b/i],
  ["at_risk", /\b(risk|struggl\w*|failing|low|behind|attention|intervention|weak|performance|doing badly|need help)\b/i],
  ["help", /\b(how (do|to|can)|where (is|do|can)|can't find|navigate|button|feature|settings|upload|lms|app)\b/i],
];

const fmtDate = (d: Date) => d.toLocaleString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function detectSources(message: string, role: CompanionRole): AssistantSource[] {
  const intents = role === "STUDENT" ? STUDENT_INTENTS : INSTRUCTOR_INTENTS;
  const found = intents.filter(([, re]) => re.test(message)).map(([source]) => source);
  // An open-ended "what's up / help me" still deserves a quick look at what's due.
  if (role === "STUDENT" && !found.length && /\b(what'?s up|anything|overview|summary|catch me up|help me)\b/i.test(message)) found.push("deadlines");
  if (role === "INSTRUCTOR" && !found.length && /\b(overview|summary|catch me up|anything)\b/i.test(message)) found.push("to_grade");
  return found;
}

async function studentContext(user: Actor, sources: AssistantSource[], message: string): Promise<AssistantContext> {
  const parts: string[] = [];
  const actions: AssistantAction[] = [];

  const enrollments = await db.enrollment.findMany({
    where: { studentId: user.id, status: "APPROVED", course: { instituteId: user.instituteId, isArchived: false } },
    select: { course: { select: { id: true, code: true, title: true, instructor: { select: { name: true } } } } },
    take: 20,
  });
  parts.push(`Enrolled classes: ${enrollments.map((e) => `${e.course.code} “${e.course.title}” (${e.course.instructor?.name ?? "instructor TBA"})`).join("; ") || "none"}.`);
  const courseIds = enrollments.map((e) => e.course.id);

  if (sources.includes("deadlines")) {
    const due = await upcomingWork(user, 24 * 14, 8);
    const overdue = await db.syllabusItem.count({
      where: {
        dueDate: { lt: new Date() }, type: { not: "MATERIAL" }, courseId: { in: courseIds },
        submissions: { none: { studentId: user.id, status: { in: ["SUBMITTED", "GRADED", "RETURNED"] } } },
      },
    });
    parts.push(due.length
      ? `Not yet submitted, due in the next 14 days (soonest first):\n${due.map((d) => `- [${d.course.code}] ${d.title} — due ${fmtDate(d.dueDate!)}`).join("\n")}`
      : "Nothing unsubmitted is due in the next 14 days.");
    parts.push(`Past-due items without a submission: ${overdue}.`);
    for (const d of due.slice(0, 2)) actions.push({ kind: "assignment", label: `Open ${d.title}`.slice(0, 48), courseId: d.courseId, itemId: d.id });
    actions.push({ kind: "calendar", label: "Tasks & calendar" });
  }

  if (sources.includes("grades")) {
    const graded = await db.studentSubmission.findMany({
      where: { studentId: user.id, isReturned: true, grade: { not: null }, syllabusItem: { courseId: { in: courseIds } } },
      select: { grade: true, syllabusItem: { select: { title: true, maxPoints: true, course: { select: { code: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 10,
    });
    parts.push(graded.length
      ? `Recently returned grades:\n${graded.map((g) => `- [${g.syllabusItem.course.code}] ${g.syllabusItem.title}: ${g.grade}/${g.syllabusItem.maxPoints}`).join("\n")}`
      : "No graded work has been returned yet.");
    actions.push({ kind: "grades", label: "View grades" });
  }

  if (sources.includes("announcements")) {
    const posts = await db.announcement.findMany({
      where: { courseId: { in: courseIds } },
      select: { content: true, createdAt: true, course: { select: { code: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    parts.push(posts.length
      ? `Latest announcements:\n${posts.map((p) => `- [${p.course.code}] ${fmtDate(p.createdAt)}: ${p.content.replace(/\s+/g, " ").slice(0, 220)}`).join("\n")}`
      : "No recent announcements.");
    actions.push({ kind: "announcements", label: "Announcements" });
  }

  if (sources.includes("codelab")) {
    const passed = await db.activitySubmission.findMany({
      where: { studentId: user.id, activityType: "codelab", passed: true },
      select: { templateId: true },
      take: 500,
    });
    const best = new Map<string, number>();
    for (const { templateId } of passed) {
      const m = /^([a-z+#]+)-(?:level-)?(\d+)/i.exec(templateId);
      if (m) best.set(m[1], Math.max(best.get(m[1]) ?? 0, Number(m[2])));
    }
    parts.push(best.size
      ? `CodeLab highest passed level per track (30 levels each): ${[...best].map(([lang, lvl]) => `${lang} ${lvl}`).join(", ")}.`
      : "No CodeLab levels passed yet.");
    actions.push({ kind: "codelab", label: "Open CodeLab" });
  }

  if (sources.includes("level")) {
    const { exp, info } = await studentProgress(user.id);
    const next = nextUnlock(info.level, "STUDENT");
    parts.push(`Student level ${info.level} (${exp} XP, ${info.progressPercent}% to level ${info.level + 1}, ${info.expToNextLevel} XP per level now).`);
    parts.push(next
      ? `Next companion: ${next.name} unlocks at level ${next.unlockLevel} (${Math.max(0, totalExpForLevel(next.unlockLevel) - exp)} XP to go). XP comes from finishing classwork, CodeLab levels, flashcards, materials and daily logins.`
      : "All companions are unlocked.");
    actions.push({ kind: "companions", label: "See companions" });
  }

  if (sources.includes("help")) parts.push(helpBlock(message, "STUDENT"));

  return { sources, text: parts.join("\n\n"), actions: dedupe(actions) };
}

async function instructorContext(user: Actor, sources: AssistantSource[], message: string): Promise<AssistantContext> {
  const parts: string[] = [];
  const actions: AssistantAction[] = [];
  const courses = await db.course.findMany({
    where: { instructorId: user.id, instituteId: user.instituteId, isArchived: false },
    select: { id: true, code: true, title: true, _count: { select: { enrollments: { where: { status: "APPROVED" } } } } },
    take: 30,
  });
  const ids = courses.map((c) => c.id);
  parts.push(`Classes you teach: ${courses.map((c) => `${c.code} “${c.title}” (${c._count.enrollments} students)`).join("; ") || "none"}.`);
  const all: AssistantSource[] = ["classes", ...sources];

  if (sources.includes("to_grade")) {
    const pending = await db.studentSubmission.findMany({
      where: { status: "SUBMITTED", grade: null, syllabusItem: { courseId: { in: ids } } },
      select: { syllabusItemId: true, syllabusItem: { select: { title: true, courseId: true, course: { select: { code: true } } } } },
      take: 300,
    });
    const byItem = new Map<string, { title: string; code: string; courseId: string; count: number }>();
    for (const p of pending) {
      const row = byItem.get(p.syllabusItemId) ?? { title: p.syllabusItem.title, code: p.syllabusItem.course.code, courseId: p.syllabusItem.courseId, count: 0 };
      row.count++;
      byItem.set(p.syllabusItemId, row);
    }
    const rows = [...byItem].sort((a, b) => b[1].count - a[1].count);
    parts.push(rows.length
      ? `Ungraded submissions by item:\n${rows.slice(0, 10).map(([, r]) => `- [${r.code}] ${r.title}: ${r.count}`).join("\n")}`
      : "No submissions are waiting to be graded.");
    for (const [itemId, r] of rows.slice(0, 2)) actions.push({ kind: "submissions", label: `Grade ${r.title}`.slice(0, 48), courseId: r.courseId, itemId });
  }

  if (sources.includes("at_risk")) {
    const returned = await db.studentSubmission.findMany({
      where: { isReturned: true, grade: { not: null }, syllabusItem: { courseId: { in: ids }, maxPoints: { gt: 0 } } },
      select: { studentId: true, grade: true, student: { select: { name: true } }, syllabusItem: { select: { maxPoints: true, course: { select: { code: true, id: true } } } } },
      take: 3000,
    });
    const stats = new Map<string, { name: string; code: string; courseId: string; sum: number; n: number }>();
    for (const s of returned) {
      const key = `${s.studentId}:${s.syllabusItem.course.id}`;
      const row = stats.get(key) ?? { name: s.student.name ?? "Student", code: s.syllabusItem.course.code, courseId: s.syllabusItem.course.id, sum: 0, n: 0 };
      row.sum += (s.grade! / (s.syllabusItem.maxPoints || 100)) * 100;
      row.n++;
      stats.set(key, row);
    }
    const low = [...stats.values()].filter((r) => r.n >= 2 && r.sum / r.n < 75).sort((a, b) => a.sum / a.n - b.sum / b.n).slice(0, 8);
    parts.push(low.length
      ? `Students averaging below 75% on returned work (at least 2 graded items):\n${low.map((r) => `- ${r.name} in ${r.code}: ${(r.sum / r.n).toFixed(1)}% over ${r.n} items`).join("\n")}`
      : "No students are averaging below 75% on returned work.");
    if (low[0]) actions.push({ kind: "course", label: `Open ${low[0].code}`, courseId: low[0].courseId });
  }

  if (sources.includes("help")) parts.push(helpBlock(message, "INSTRUCTOR"));
  return { sources: all, text: parts.join("\n\n"), actions: dedupe(actions) };
}

function helpBlock(message: string, role: "STUDENT" | "INSTRUCTOR") {
  const guides = findIcsHelpGuides(message, role);
  return guides.length
    ? `Verified LMS how-to guides (use these exact steps):\n${guides.map((g) => `### ${g.title}\n${g.answer}`).join("\n")}`
    : "No verified guide matches this question; if it's about using the LMS, suggest the Help center or Report a problem.";
}

function dedupe(actions: AssistantAction[]): AssistantAction[] {
  const seen = new Set<string>();
  return actions.filter((a) => {
    const key = JSON.stringify(a);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

export async function gatherContext(user: Actor, role: CompanionRole, message: string): Promise<AssistantContext> {
  const sources = detectSources(message, role);
  return role === "STUDENT" ? studentContext(user, sources, message) : instructorContext(user, sources, message);
}

export { companionInfo };
