import { db } from "@/lib/db";
import { normalizeRole } from "@/lib/admin-types";
import { getSetting } from "@/lib/system-settings";
import { auditCategory } from "@/lib/audit-categories";
import { orSchemaPending } from "@/lib/schema-pending";

export { auditCategory };
import { manilaDate, type ReportMetric, type ReportSection, type ReportType } from "./types";

/**
 * Report builders. Every query is scoped to one institute and the requested
 * period; results are aggregate counts plus short, bounded lists.
 */

export interface BuildContext {
  instituteId: string;
  from: Date;
  to: Date;
}

export interface BuiltReport {
  summary: ReportMetric[];
  sections: ReportSection[];
  notes: string[];
}

/** Roles shown in institute reports (dedicated operator / super-user accounts are excluded). */
const INSTITUTE_ROLES = ["ADMIN", "admin", "STUDENT", "student", "PROFESSOR", "professor", "INSTRUCTOR", "instructor", "TEACHER", "teacher"];
const ROLE_LABEL = { ADMIN: "Administrator", INSTRUCTOR: "Instructor", STUDENT: "Student" } as const;
const SUBMITTED = ["SUBMITTED", "GRADED", "RETURNED"];

const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—");
const round1 = (n: number) => Math.round(n * 10) / 10;

// ─── 1. User accounts ───────────────────────────────────────────────────────

async function accounts({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const base = { instituteId, role: { in: INSTITUTE_ROLES } };
  const [byStatus, created, activeSessions, yearLevels, sections] = await Promise.all([
    db.user.groupBy({ by: ["role", "isActive", "activationStatus"], where: base, _count: { _all: true } }),
    db.user.groupBy({ by: ["role"], where: { ...base, createdAt: { gte: from, lte: to } }, _count: { _all: true } }),
    db.session.findMany({
      where: { lastSeenAt: { gte: from, lte: to }, user: base },
      select: { userId: true },
      distinct: ["userId"],
    }),
    db.user.groupBy({ by: ["yearLevel"], where: { ...base, role: { in: ["STUDENT", "student"] } }, _count: { _all: true } }),
    db.user.groupBy({
      by: ["section"],
      where: { ...base, role: { in: ["STUDENT", "student"] } },
      _count: { _all: true },
      orderBy: { _count: { section: "desc" } },
      take: 20,
    }),
  ]);

  const roles = new Map<keyof typeof ROLE_LABEL, { total: number; active: number; suspended: number; pending: number; created: number }>();
  const bucket = (role: string) => {
    const key = normalizeRole(role);
    if (!roles.has(key)) roles.set(key, { total: 0, active: 0, suspended: 0, pending: 0, created: 0 });
    return roles.get(key)!;
  };
  for (const row of byStatus) {
    const b = bucket(row.role);
    const n = row._count._all;
    b.total += n;
    if (!row.isActive) b.suspended += n;
    else if (row.activationStatus === "PENDING_ACTIVATION") b.pending += n;
    else b.active += n;
  }
  for (const row of created) bucket(row.role).created += row._count._all;

  const order: (keyof typeof ROLE_LABEL)[] = ["STUDENT", "INSTRUCTOR", "ADMIN"];
  const roleRows = order.filter((r) => roles.has(r)).map((r) => ({ role: ROLE_LABEL[r], ...roles.get(r)! }));
  const sum = (k: "total" | "active" | "suspended" | "pending" | "created") => roleRows.reduce((a, r) => a + r[k], 0);

  return {
    summary: [
      { label: "Total accounts", value: sum("total") },
      { label: "Students", value: roles.get("STUDENT")?.total ?? 0 },
      { label: "Instructors", value: roles.get("INSTRUCTOR")?.total ?? 0 },
      { label: "Active users in period", value: activeSessions.length, hint: "Signed in at least once" },
      { label: "New accounts in period", value: sum("created") },
      { label: "Suspended", value: sum("suspended") },
    ],
    sections: [
      {
        title: "Accounts by role and status",
        columns: [
          { key: "role", label: "Role" },
          { key: "total", label: "Total", align: "right" },
          { key: "active", label: "Active", align: "right" },
          { key: "pending", label: "Pending activation", align: "right" },
          { key: "suspended", label: "Suspended", align: "right" },
          { key: "created", label: "New in period", align: "right" },
        ],
        rows: roleRows,
        totals: { role: "Total", total: sum("total"), active: sum("active"), pending: sum("pending"), suspended: sum("suspended"), created: sum("created") },
        chart: { kind: "bar", xKey: "role", series: [{ key: "active", label: "Active" }, { key: "pending", label: "Pending" }, { key: "suspended", label: "Suspended" }] },
      },
      {
        title: "Students by year level",
        columns: [
          { key: "yearLevel", label: "Year level" },
          { key: "students", label: "Students", align: "right" },
        ],
        rows: yearLevels
          .map((r) => ({ yearLevel: r.yearLevel || "Not set", students: r._count._all }))
          .sort((a, b) => a.yearLevel.localeCompare(b.yearLevel)),
        chart: { kind: "pie", xKey: "yearLevel", series: [{ key: "students", label: "Students" }] },
      },
      {
        title: "Largest student sections",
        description: "Top 20 sections by number of student accounts.",
        columns: [
          { key: "section", label: "Section" },
          { key: "students", label: "Students", align: "right" },
        ],
        rows: sections.map((r) => ({ section: r.section || "Not set", students: r._count._all })),
      },
    ],
    notes: ["Active users counts accounts with a sign-in session seen during the period."],
  };
}

// ─── 2. Courses & enrollment ────────────────────────────────────────────────

async function courses({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const list = await db.course.findMany({
    where: { instituteId },
    select: {
      id: true,
      code: true,
      title: true,
      section: true,
      isArchived: true,
      instructor: { select: { name: true } },
      _count: { select: { syllabusItems: true } },
    },
    orderBy: [{ isArchived: "asc" }, { code: "asc" }],
  });
  const ids = list.map((c) => c.id);
  const [enrollments, newEnrollments] = await Promise.all([
    db.enrollment.groupBy({ by: ["courseId", "status"], where: { courseId: { in: ids } }, _count: { _all: true } }),
    db.enrollment.count({ where: { courseId: { in: ids }, createdAt: { gte: from, lte: to } } }),
  ]);
  const counts = new Map<string, Record<string, number>>();
  for (const e of enrollments) {
    const m = counts.get(e.courseId) ?? {};
    m[e.status] = (m[e.status] ?? 0) + e._count._all;
    counts.set(e.courseId, m);
  }

  const rows = list.map((c) => {
    const m = counts.get(c.id) ?? {};
    return {
      course: `${c.code}${c.section ? ` (${c.section})` : ""}`,
      title: c.title,
      instructor: c.instructor?.name ?? "Unassigned",
      students: m.APPROVED ?? 0,
      pending: m.PENDING ?? 0,
      classwork: c._count.syllabusItems,
      status: c.isArchived ? "Archived" : "Active",
    };
  });
  const active = rows.filter((r) => r.status === "Active");
  const totalStudents = active.reduce((a, r) => a + r.students, 0);

  return {
    summary: [
      { label: "Active courses", value: active.length },
      { label: "Archived courses", value: rows.length - active.length },
      { label: "Courses without instructor", value: active.filter((r) => r.instructor === "Unassigned").length },
      { label: "Approved enrollments", value: totalStudents },
      { label: "Pending enrollment requests", value: active.reduce((a, r) => a + r.pending, 0) },
      { label: "New enrollments in period", value: newEnrollments },
    ],
    sections: [
      {
        title: "Course offerings",
        columns: [
          { key: "course", label: "Course" },
          { key: "title", label: "Title" },
          { key: "instructor", label: "Instructor" },
          { key: "students", label: "Students", align: "right" },
          { key: "pending", label: "Pending", align: "right" },
          { key: "classwork", label: "Classwork items", align: "right" },
          { key: "status", label: "Status" },
        ],
        rows,
        totals: {
          course: "Total",
          title: "",
          instructor: "",
          students: rows.reduce((a, r) => a + r.students, 0),
          pending: rows.reduce((a, r) => a + r.pending, 0),
          classwork: rows.reduce((a, r) => a + r.classwork, 0),
          status: "",
        },
      },
      {
        title: "Enrollment by course (top 15 active)",
        columns: [
          { key: "course", label: "Course" },
          { key: "students", label: "Students", align: "right" },
        ],
        rows: [...active].sort((a, b) => b.students - a.students).slice(0, 15).map((r) => ({ course: r.course, students: r.students })),
        chart: { kind: "bar", xKey: "course", series: [{ key: "students", label: "Students" }] },
      },
    ],
    notes: ["Students counts approved enrollments. Pending counts join requests awaiting approval."],
  };
}

// ─── 3. Attendance ──────────────────────────────────────────────────────────

async function attendance({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const sessions = await db.attendanceSession.findMany({
    where: { course: { instituteId }, opensAt: { gte: from, lte: to }, state: { not: "CANCELLED" } },
    select: { id: true, courseId: true, sessionDate: true, course: { select: { code: true, section: true } } },
  });
  const sessionIds = sessions.map((s) => s.id);
  const [records, requests, perStudent] = await Promise.all([
    db.attendanceRecord.groupBy({ by: ["sessionId", "status"], where: { sessionId: { in: sessionIds }, required: true }, _count: { _all: true } }),
    db.attendanceRequest.groupBy({ by: ["state"], where: { record: { sessionId: { in: sessionIds } } }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({ by: ["studentId", "status"], where: { sessionId: { in: sessionIds }, required: true }, _count: { _all: true } }),
  ]);

  type Tally = { PRESENT: number; TARDY: number; ABSENT: number; EXCUSED: number; UNMARKED: number };
  const empty = (): Tally => ({ PRESENT: 0, TARDY: 0, ABSENT: 0, EXCUSED: 0, UNMARKED: 0 });
  const sessionCourse = new Map(sessions.map((s) => [s.id, s.courseId]));
  const courseLabel = new Map(sessions.map((s) => [s.courseId, `${s.course.code}${s.course.section ? ` (${s.course.section})` : ""}`]));
  const byCourse = new Map<string, { sessions: number; t: Tally }>();
  for (const s of sessions) {
    const c = byCourse.get(s.courseId) ?? { sessions: 0, t: empty() };
    c.sessions += 1;
    byCourse.set(s.courseId, c);
  }
  const overall = empty();
  for (const r of records) {
    const key = (r.status ?? "UNMARKED") as keyof Tally;
    const c = byCourse.get(sessionCourse.get(r.sessionId)!)!;
    c.t[key] += r._count._all;
    overall[key] += r._count._all;
  }
  const rate = (t: Tally) => pct(t.PRESENT + t.TARDY, t.PRESENT + t.TARDY + t.ABSENT + t.EXCUSED);

  const students = new Map<string, Tally>();
  for (const r of perStudent) {
    const t = students.get(r.studentId) ?? empty();
    t[(r.status ?? "UNMARKED") as keyof Tally] += r._count._all;
    students.set(r.studentId, t);
  }
  const low = [...students.entries()]
    .map(([id, t]) => {
      const marked = t.PRESENT + t.TARDY + t.ABSENT + t.EXCUSED;
      return { id, t, marked, ratio: marked ? (t.PRESENT + t.TARDY) / marked : 1 };
    })
    .filter((s) => s.marked >= 3)
    .sort((a, b) => a.ratio - b.ratio)
    .slice(0, 15);
  const names = new Map(
    (await db.user.findMany({ where: { id: { in: low.map((s) => s.id) } }, select: { id: true, name: true, studentNumber: true, section: true } })).map((u) => [u.id, u]),
  );

  const courseRows = [...byCourse.entries()]
    .map(([id, c]) => ({
      course: courseLabel.get(id) ?? id,
      sessions: c.sessions,
      present: c.t.PRESENT,
      tardy: c.t.TARDY,
      absent: c.t.ABSENT,
      excused: c.t.EXCUSED,
      unmarked: c.t.UNMARKED,
      rate: rate(c.t),
      rateValue: round1(((c.t.PRESENT + c.t.TARDY) / Math.max(1, c.t.PRESENT + c.t.TARDY + c.t.ABSENT + c.t.EXCUSED)) * 100),
    }))
    .sort((a, b) => a.course.localeCompare(b.course));
  const requestCount = (s: string) => requests.find((r) => r.state === s)?._count._all ?? 0;

  return {
    summary: [
      { label: "Sessions held", value: sessions.length },
      { label: "Courses with sessions", value: byCourse.size },
      { label: "Overall attendance rate", value: rate(overall), hint: "Present + tardy over marked records" },
      { label: "Absences", value: overall.ABSENT },
      { label: "Attendance requests", value: requests.reduce((a, r) => a + r._count._all, 0) },
      { label: "Requests pending review", value: requestCount("PENDING") },
    ],
    sections: [
      {
        title: "Attendance by course",
        columns: [
          { key: "course", label: "Course" },
          { key: "sessions", label: "Sessions", align: "right" },
          { key: "present", label: "Present", align: "right" },
          { key: "tardy", label: "Tardy", align: "right" },
          { key: "absent", label: "Absent", align: "right" },
          { key: "excused", label: "Excused", align: "right" },
          { key: "unmarked", label: "Unmarked", align: "right" },
          { key: "rate", label: "Attendance rate", align: "right" },
        ],
        rows: courseRows.map(({ rateValue: _r, ...r }) => r),
        totals: {
          course: "All courses",
          sessions: sessions.length,
          present: overall.PRESENT,
          tardy: overall.TARDY,
          absent: overall.ABSENT,
          excused: overall.EXCUSED,
          unmarked: overall.UNMARKED,
          rate: rate(overall),
        },
      },
      {
        title: "Attendance rate by course (%)",
        columns: [
          { key: "course", label: "Course" },
          { key: "rateValue", label: "Rate (%)", align: "right" },
        ],
        rows: courseRows.map((r) => ({ course: r.course, rateValue: r.rateValue })),
        chart: { kind: "bar", xKey: "course", series: [{ key: "rateValue", label: "Attendance rate (%)" }] },
      },
      {
        title: "Attendance requests by status",
        columns: [
          { key: "state", label: "Status" },
          { key: "count", label: "Requests", align: "right" },
        ],
        rows: ["PENDING", "ACCEPTED", "DECLINED", "SUPERSEDED"].map((s) => ({ state: s.charAt(0) + s.slice(1).toLowerCase(), count: requestCount(s) })),
      },
      {
        title: "Students needing attention",
        description: "Lowest attendance rates among students with at least 3 marked sessions.",
        columns: [
          { key: "student", label: "Student" },
          { key: "studentNumber", label: "Student no." },
          { key: "section", label: "Section" },
          { key: "absent", label: "Absences", align: "right" },
          { key: "rate", label: "Attendance rate", align: "right" },
        ],
        rows: low.map((s) => ({
          student: names.get(s.id)?.name ?? "Unknown",
          studentNumber: names.get(s.id)?.studentNumber ?? "",
          section: names.get(s.id)?.section ?? "",
          absent: s.t.ABSENT,
          rate: pct(s.ratio * s.marked, s.marked),
        })),
      },
    ],
    notes: ["Only required attendance records are counted. Cancelled sessions are excluded."],
  };
}

// ─── 4. Academic performance ────────────────────────────────────────────────

async function academic({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const now = new Date();
  const list = await db.course.findMany({
    where: { instituteId, isArchived: false },
    select: { id: true, code: true, section: true, _count: { select: { enrollments: { where: { status: "APPROVED" } } } } },
    orderBy: { code: "asc" },
  });
  const ids = list.map((c) => c.id);
  const [items, submissions] = await Promise.all([
    db.syllabusItem.findMany({
      where: { courseId: { in: ids }, type: { not: "MATERIAL" }, OR: [{ dueDate: { gte: from, lte: to } }, { dueDate: null, createdAt: { gte: from, lte: to } }] },
      select: { id: true, courseId: true, dueDate: true, maxPoints: true },
    }),
    db.studentSubmission.findMany({
      where: { syllabusItem: { courseId: { in: ids } }, submittedAt: { gte: from, lte: to }, status: { in: SUBMITTED } },
      select: { syllabusItemId: true, grade: true, status: true, syllabusItem: { select: { courseId: true, maxPoints: true } } },
    }),
  ]);

  const stats = new Map(list.map((c) => [c.id, { assessments: 0, pastDue: 0, submitted: 0, graded: 0, awaiting: 0, scoreSum: 0, scored: 0, onTimeForPastDue: 0 }]));
  const pastDueIds = new Set<string>();
  for (const i of items) {
    const s = stats.get(i.courseId)!;
    s.assessments += 1;
    if (i.dueDate && i.dueDate < now) {
      s.pastDue += 1;
      pastDueIds.add(i.id);
    }
  }
  const buckets = { "90–100%": 0, "80–89%": 0, "75–79%": 0, "Below 75%": 0 };
  for (const sub of submissions) {
    const s = stats.get(sub.syllabusItem.courseId)!;
    s.submitted += 1;
    if (pastDueIds.has(sub.syllabusItemId)) s.onTimeForPastDue += 1;
    if (sub.grade != null) {
      s.graded += 1;
      if (sub.syllabusItem.maxPoints && sub.syllabusItem.maxPoints > 0) {
        const p = (sub.grade / sub.syllabusItem.maxPoints) * 100;
        s.scoreSum += p;
        s.scored += 1;
        if (p >= 90) buckets["90–100%"] += 1;
        else if (p >= 80) buckets["80–89%"] += 1;
        else if (p >= 75) buckets["75–79%"] += 1;
        else buckets["Below 75%"] += 1;
      }
    } else s.awaiting += 1;
  }

  const rows = list.map((c) => {
    const s = stats.get(c.id)!;
    const expected = s.pastDue * c._count.enrollments;
    return {
      course: `${c.code}${c.section ? ` (${c.section})` : ""}`,
      students: c._count.enrollments,
      assessments: s.assessments,
      submitted: s.submitted,
      graded: s.graded,
      awaiting: s.awaiting,
      missing: Math.max(0, expected - s.onTimeForPastDue),
      average: s.scored ? `${(s.scoreSum / s.scored).toFixed(1)}%` : "—",
    };
  });
  const totalScored = Object.values(buckets).reduce((a, b) => a + b, 0);
  const total = (k: "submitted" | "graded" | "awaiting" | "missing" | "assessments") => rows.reduce((a, r) => a + r[k], 0);
  const allScores = [...stats.values()].reduce((a, s) => ({ sum: a.sum + s.scoreSum, n: a.n + s.scored }), { sum: 0, n: 0 });

  return {
    summary: [
      { label: "Assessments in period", value: total("assessments") },
      { label: "Submissions received", value: total("submitted") },
      { label: "Graded", value: total("graded") },
      { label: "Awaiting grading", value: total("awaiting") },
      { label: "Missing (past due)", value: total("missing") },
      { label: "Average score", value: allScores.n ? `${(allScores.sum / allScores.n).toFixed(1)}%` : "—" },
    ],
    sections: [
      {
        title: "Coursework and grading by course",
        columns: [
          { key: "course", label: "Course" },
          { key: "students", label: "Students", align: "right" },
          { key: "assessments", label: "Assessments", align: "right" },
          { key: "submitted", label: "Submitted", align: "right" },
          { key: "graded", label: "Graded", align: "right" },
          { key: "awaiting", label: "Awaiting grading", align: "right" },
          { key: "missing", label: "Missing (past due)", align: "right" },
          { key: "average", label: "Average score", align: "right" },
        ],
        rows,
        totals: { course: "Total", students: rows.reduce((a, r) => a + r.students, 0), assessments: total("assessments"), submitted: total("submitted"), graded: total("graded"), awaiting: total("awaiting"), missing: total("missing"), average: "" },
        chart: { kind: "bar", xKey: "course", series: [{ key: "graded", label: "Graded" }, { key: "awaiting", label: "Awaiting grading" }, { key: "missing", label: "Missing" }] },
      },
      {
        title: "Score distribution",
        description: "Graded submissions with a point value, as a percentage of maximum points.",
        columns: [
          { key: "band", label: "Score band" },
          { key: "count", label: "Submissions", align: "right" },
          { key: "share", label: "Share", align: "right" },
        ],
        rows: Object.entries(buckets).map(([band, count]) => ({ band, count, share: pct(count, totalScored) })),
        chart: { kind: "pie", xKey: "band", series: [{ key: "count", label: "Submissions" }] },
      },
    ],
    notes: [
      "Assessments are non-material classwork due in the period (or created in it when no due date is set).",
      "Missing = approved students × past-due assessments − submissions received for them.",
    ],
  };
}

// ─── 5. System activity (audit) ─────────────────────────────────────────────

export function auditScope(instituteId: string) {
  // Same scope as the Audit Logs page: both sides belong to this institute (dedicated operator roles excluded).
  return {
    admin: { instituteId, role: { in: INSTITUTE_ROLES } },
    target: { instituteId, role: { in: INSTITUTE_ROLES } },
    NOT: { action: { startsWith: "OPERATOR_" } },
  };
}

async function activity({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const where = { ...auditScope(instituteId), createdAt: { gte: from, lte: to } };
  const [byAction, byActor, recent] = await Promise.all([
    db.auditLog.groupBy({ by: ["action"], where, _count: { _all: true } }),
    db.auditLog.groupBy({ by: ["adminId"], where, _count: { _all: true }, orderBy: { _count: { adminId: "desc" } }, take: 10 }),
    db.auditLog.findMany({ where, select: { createdAt: true }, orderBy: { createdAt: "asc" }, take: 20_000 }),
  ]);
  const actors = new Map(
    (await db.user.findMany({ where: { id: { in: byActor.map((a) => a.adminId) } }, select: { id: true, name: true, role: true } })).map((u) => [u.id, u]),
  );

  const categories = new Map<string, number>();
  for (const a of byAction) categories.set(auditCategory(a.action), (categories.get(auditCategory(a.action)) ?? 0) + a._count._all);
  const days = new Map<string, number>();
  for (const r of recent) days.set(manilaDate(r.createdAt), (days.get(manilaDate(r.createdAt)) ?? 0) + 1);
  const total = byAction.reduce((a, r) => a + r._count._all, 0);
  const security = byAction.filter((a) => auditCategory(a.action) === "Authentication & security");
  const securityTotal = security.reduce((a, r) => a + r._count._all, 0);

  return {
    summary: [
      { label: "Recorded actions", value: total },
      { label: "Distinct action types", value: byAction.length },
      { label: "Active administrators", value: byActor.filter((a) => normalizeRole(actors.get(a.adminId)?.role ?? "") === "ADMIN").length },
      { label: "Security events", value: securityTotal },
      { label: "Busiest day", value: [...days.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—" },
    ],
    sections: [
      {
        title: "Actions by category",
        columns: [
          { key: "category", label: "Category" },
          { key: "count", label: "Actions", align: "right" },
          { key: "share", label: "Share", align: "right" },
        ],
        rows: [...categories.entries()].sort((a, b) => b[1] - a[1]).map(([category, count]) => ({ category, count, share: pct(count, total) })),
        chart: { kind: "pie", xKey: "category", series: [{ key: "count", label: "Actions" }] },
      },
      {
        title: "Daily activity",
        columns: [
          { key: "date", label: "Date" },
          { key: "count", label: "Actions", align: "right" },
        ],
        rows: [...days.entries()].map(([date, count]) => ({ date, count })),
        chart: { kind: "line", xKey: "date", series: [{ key: "count", label: "Actions" }] },
      },
      {
        title: "Most frequent actions",
        columns: [
          { key: "action", label: "Action" },
          { key: "category", label: "Category" },
          { key: "count", label: "Times", align: "right" },
        ],
        rows: [...byAction].sort((a, b) => b._count._all - a._count._all).slice(0, 20).map((a) => ({ action: a.action, category: auditCategory(a.action), count: a._count._all })),
      },
      {
        title: "Top actors",
        columns: [
          { key: "name", label: "User" },
          { key: "role", label: "Role" },
          { key: "count", label: "Actions", align: "right" },
        ],
        rows: byActor.map((a) => ({ name: actors.get(a.adminId)?.name ?? "Unknown", role: ROLE_LABEL[normalizeRole(actors.get(a.adminId)?.role ?? "")], count: a._count._all })),
      },
    ],
    notes: ["Source: the immutable audit log. Dates use Asia/Manila time."],
  };
}

// ─── 6. Learning activity usage ─────────────────────────────────────────────

async function learning({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const period = { gte: from, lte: to };
  const [codelab, codelabUsers, otherActivities, ohmAttempts, ohmPassed, flashReviews, flashUsers, kxPosts, kxAnswers, notes, tasks, submissions] = await Promise.all([
    db.activitySubmission.count({ where: { activityType: "codelab", submittedAt: period, template: { course: { instituteId } } } }),
    db.activitySubmission.findMany({ where: { activityType: "codelab", submittedAt: period, template: { course: { instituteId } } }, select: { studentId: true }, distinct: ["studentId"] }),
    db.activitySubmission.count({ where: { activityType: { not: "codelab" }, submittedAt: period, template: { course: { instituteId } } } }),
    db.ohmwardAttempt.count({ where: { instituteId, submittedAt: period } }),
    db.ohmwardProgress.count({ where: { instituteId, firstPassedAt: period } }),
    db.flashcardProgress.count({ where: { lastReviewedAt: period, user: { instituteId } } }),
    db.flashcardProgress.findMany({ where: { lastReviewedAt: period, user: { instituteId } }, select: { userId: true }, distinct: ["userId"] }),
    db.kxPost.count({ where: { instituteId, createdAt: period, isDeleted: false } }),
    db.kxAnswer.count({ where: { createdAt: period, post: { instituteId } } }),
    db.note.count({ where: { instituteId, createdAt: period } }),
    db.taskItem.count({ where: { instituteId, createdAt: period } }),
    db.studentSubmission.count({ where: { submittedAt: period, status: { in: SUBMITTED }, syllabusItem: { course: { instituteId } } } }),
  ]);

  const rows = [
    { module: "Coursework submissions", metric: "Submissions turned in", value: submissions },
    { module: "CodeLab", metric: "Programming submissions", value: codelab },
    { module: "CodeLab", metric: "Students who submitted", value: codelabUsers.length },
    { module: "Interactive activities", metric: "Other activity submissions", value: otherActivities },
    { module: "Ohmward", metric: "Level attempts submitted", value: ohmAttempts },
    { module: "Ohmward", metric: "Levels passed for the first time", value: ohmPassed },
    { module: "Flashcards", metric: "Cards reviewed", value: flashReviews },
    { module: "Flashcards", metric: "Learners who studied", value: flashUsers.length },
    { module: "Knowledge Exchange", metric: "Questions & discussions posted", value: kxPosts },
    { module: "Knowledge Exchange", metric: "Answers posted", value: kxAnswers },
    { module: "Personal study tools", metric: "Notes created", value: notes },
    { module: "Personal study tools", metric: "Tasks created", value: tasks },
  ];

  return {
    summary: [
      { label: "Coursework submissions", value: submissions },
      { label: "CodeLab submissions", value: codelab },
      { label: "Ohmward attempts", value: ohmAttempts },
      { label: "Flashcard reviews", value: flashReviews },
      { label: "Knowledge Exchange posts", value: kxPosts + kxAnswers },
    ],
    sections: [
      {
        title: "Usage by learning module",
        columns: [
          { key: "module", label: "Module" },
          { key: "metric", label: "Measure" },
          { key: "value", label: "Count", align: "right" },
        ],
        rows,
      },
      {
        title: "Activity volume by module",
        columns: [
          { key: "module", label: "Module" },
          { key: "value", label: "Events", align: "right" },
        ],
        rows: [
          { module: "Coursework", value: submissions },
          { module: "CodeLab", value: codelab },
          { module: "Ohmward", value: ohmAttempts },
          { module: "Flashcards", value: flashReviews },
          { module: "Knowledge Exchange", value: kxPosts + kxAnswers },
          { module: "Notes & tasks", value: notes + tasks },
        ],
        chart: { kind: "bar", xKey: "module", series: [{ key: "value", label: "Events" }] },
      },
    ],
    notes: ["Flashcard reviews count cards whose latest review fell in the period."],
  };
}

// ─── 7. Support & system status ─────────────────────────────────────────────

async function support({ instituteId, from, to }: BuildContext): Promise<BuiltReport> {
  const targetHours = Number(await getSetting(instituteId, "support.responseTargetHours"));
  const [byStatus, byCategory, resolved, stale, backups, lastGood] = await Promise.all([
    db.supportTicket.groupBy({ by: ["status"], where: { instituteId, createdAt: { gte: from, lte: to } }, _count: { _all: true } }),
    db.supportTicket.groupBy({ by: ["category"], where: { instituteId, createdAt: { gte: from, lte: to } }, _count: { _all: true } }),
    db.supportTicket.findMany({ where: { instituteId, resolvedAt: { gte: from, lte: to } }, select: { createdAt: true, resolvedAt: true } }),
    db.supportTicket.findMany({
      where: { instituteId, status: { in: ["OPEN", "IN_PROGRESS"] }, createdAt: { lt: new Date(Date.now() - targetHours * 3_600_000) } },
      select: { subject: true, category: true, priority: true, status: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 20,
    }),
    db.backupRun.findMany({
      where: { instituteId, startedAt: { gte: from, lte: to } },
      select: { kind: true, status: true, sizeBytes: true, rowCount: true, startedAt: true, finishedAt: true },
      orderBy: { startedAt: "desc" },
      take: 50,
    }).catch(orSchemaPending([])),
    db.backupRun.findFirst({ where: { instituteId, status: "SUCCEEDED" }, select: { finishedAt: true }, orderBy: { startedAt: "desc" } }).catch(orSchemaPending(null)),
  ]);
  const total = byStatus.reduce((a, r) => a + r._count._all, 0);
  const open = byStatus.filter((r) => r.status === "OPEN" || r.status === "IN_PROGRESS").reduce((a, r) => a + r._count._all, 0);
  const hours = resolved.map((r) => (r.resolvedAt!.getTime() - r.createdAt.getTime()) / 3_600_000);
  const avgHours = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null;
  const days = (d: Date) => Math.floor((Date.now() - d.getTime()) / 86_400_000);
  const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

  return {
    summary: [
      { label: "Tickets opened in period", value: total },
      { label: "Still open", value: open },
      { label: "Resolved in period", value: resolved.length },
      { label: "Average resolution time", value: avgHours == null ? "—" : `${avgHours.toFixed(1)} h` },
      { label: "Backups in period", value: backups.length },
      { label: "Last successful backup", value: lastGood?.finishedAt ? manilaDate(lastGood.finishedAt) : "Never" },
    ],
    sections: [
      {
        title: "Support tickets by status",
        columns: [
          { key: "status", label: "Status" },
          { key: "count", label: "Tickets", align: "right" },
        ],
        rows: byStatus.map((r) => ({ status: title(r.status), count: r._count._all })),
        chart: { kind: "pie", xKey: "status", series: [{ key: "count", label: "Tickets" }] },
      },
      {
        title: "Support tickets by category",
        columns: [
          { key: "category", label: "Category" },
          { key: "count", label: "Tickets", align: "right" },
        ],
        rows: byCategory.map((r) => ({ category: title(r.category), count: r._count._all })),
      },
      {
        title: `Unresolved tickets past the ${targetHours}-hour response target`,
        columns: [
          { key: "subject", label: "Subject" },
          { key: "category", label: "Category" },
          { key: "priority", label: "Priority" },
          { key: "status", label: "Status" },
          { key: "age", label: "Age (days)", align: "right" },
        ],
        rows: stale.map((t) => ({ subject: t.subject, category: title(t.category), priority: title(t.priority), status: title(t.status), age: days(t.createdAt) })),
      },
      {
        title: "Backup operations",
        columns: [
          { key: "started", label: "Started" },
          { key: "kind", label: "Type" },
          { key: "status", label: "Status" },
          { key: "rows", label: "Rows", align: "right" },
          { key: "size", label: "Size (KB)", align: "right" },
          { key: "duration", label: "Duration (s)", align: "right" },
        ],
        rows: backups.map((b) => ({
          started: b.startedAt.toISOString().replace("T", " ").slice(0, 16) + " UTC",
          kind: title(b.kind),
          status: title(b.status),
          rows: b.rowCount,
          size: round1(b.sizeBytes / 1024),
          duration: b.finishedAt ? round1((b.finishedAt.getTime() - b.startedAt.getTime()) / 1000) : "—",
        })),
      },
    ],
    notes: ["Backups are listed from Database Management > Backups."],
  };
}

export const REPORT_BUILDERS: Record<ReportType, (ctx: BuildContext) => Promise<BuiltReport>> = {
  accounts,
  courses,
  attendance,
  academic,
  activity,
  learning,
  support,
};
