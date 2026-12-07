import { canonicalRole } from "@/lib/super-user-v1/capabilities";
import type { CompanionRole } from "@lms/companions";

type CompanionUser = { role: string; institute?: { code: string } | null };

/** Companions and the ICS assistant are for ICS students and instructors only. */
export function companionRole(user: CompanionUser | null | undefined): CompanionRole | null {
  if (!user || user.institute?.code?.toLowerCase() !== "ics") return null;
  const role = canonicalRole(user.role);
  return role === "STUDENT" ? "STUDENT" : role === "INSTRUCTOR" ? "INSTRUCTOR" : null;
}

export function canUseCompanion(user: CompanionUser | null | undefined): boolean {
  return companionRole(user) !== null;
}

/** Layout-level check when only the codes are at hand. */
export function canUseCompanionFor(instituteCode: string, userRole: string): boolean {
  return companionRole({ role: userRole, institute: { code: instituteCode } }) !== null;
}
