import { db } from "@/lib/db";
import { REPORT_BUILDERS } from "./builders";
import { endOfDay, startOfDay, type AdminReport, type ReportCatalogEntry, type ReportQuery, type ReportType } from "./types";

export const REPORT_CATALOG: Record<ReportType, Omit<ReportCatalogEntry, "type">> = {
  accounts: {
    title: "User Accounts Summary",
    description: "Accounts by role and status, new and active users, year levels and sections.",
  },
  courses: {
    title: "Course & Enrollment Report",
    description: "Course offerings, assigned instructors, enrolled students and pending requests.",
  },
  attendance: {
    title: "Attendance Report",
    description: "Sessions held, attendance rates by course, requests and students needing attention.",
  },
  academic: {
    title: "Academic Performance Report",
    description: "Assessments, submissions, grading progress, missing work and score distribution.",
  },
  activity: {
    title: "System Activity Report",
    description: "Audit-logged actions by category and day, security events and top actors.",
  },
  learning: {
    title: "Learning Activity Usage",
    description: "Use of CodeLab, Ohmward, flashcards, Knowledge Exchange, notes and tasks.",
  },
  support: {
    title: "Support & Backup Status",
    description: "Support ticket volume and resolution time, plus backup operations.",
  },
};

export function reportCatalog(): ReportCatalogEntry[] {
  return (Object.keys(REPORT_CATALOG) as ReportType[]).map((type) => ({ type, ...REPORT_CATALOG[type] }));
}

export async function generateAdminReport(
  type: ReportType,
  query: ReportQuery,
  actor: { name: string; instituteId: string },
): Promise<AdminReport> {
  const institute = await db.institute.findUniqueOrThrow({ where: { id: actor.instituteId }, select: { code: true, name: true } });
  const built = await REPORT_BUILDERS[type]({ instituteId: actor.instituteId, from: startOfDay(query.from), to: endOfDay(query.to) });
  return {
    type,
    ...REPORT_CATALOG[type],
    institute,
    period: { from: query.from, to: query.to },
    generatedAt: new Date().toISOString(),
    generatedBy: actor.name,
    ...built,
  };
}

export * from "./types";
