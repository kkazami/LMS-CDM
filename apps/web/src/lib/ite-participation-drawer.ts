export interface ParticipationRiskItem {
  riskLevel: string;
}

/**
 * The ITE Participation Drawer is strictly for ITE students only.
 * ICS, IBE, ITE instructors/teachers, admins, and unknown roles/institutes are excluded.
 */
export function canShowIteParticipationDrawer(
  instituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  if (!instituteCode || !userRole) return false;
  return (
    instituteCode.trim().toLowerCase() === "ite" &&
    userRole.trim().toUpperCase() === "STUDENT"
  );
}

/**
 * Exact same condition used by StudentParticipationCard for its warning banner:
 * courses whose riskLevel is "HIGH" or "MEDIUM".
 */
export function isAtRiskParticipationCourse(course: ParticipationRiskItem): boolean {
  return course.riskLevel === "HIGH" || course.riskLevel === "MEDIUM";
}

export function getAtRiskParticipationCourses<T extends ParticipationRiskItem>(
  courses: readonly T[]
): T[] {
  return courses.filter(isAtRiskParticipationCourse);
}

export function countAtRiskParticipationCourses(
  courses: readonly ParticipationRiskItem[]
): number {
  return getAtRiskParticipationCourses(courses).length;
}
