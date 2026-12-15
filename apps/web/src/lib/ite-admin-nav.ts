/**
 * Pure session-scoped navigation helpers for ITE administrators.
 *
 * IMPORTANT: Always evaluate the logged-in user's own session institute
 * (`session.user.institute.code`), never the URL route segment.
 */

export function isIteAdminSession(
  sessionInstituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  if (!sessionInstituteCode || !userRole) return false;
  return (
    sessionInstituteCode.trim().toLowerCase() === "ite" &&
    userRole.trim().toUpperCase() === "ADMIN"
  );
}

export interface LectureVideosNavInput {
  /** The logged-in user's own institute from the session (`session.user.institute.code`). */
  sessionInstituteCode: string | null | undefined;
  /** The current route institute segment (`/[institute]/...`). */
  routeInstituteCode: string | null | undefined;
  /** The logged-in user's role from the session (`session.user.role`). */
  userRole: string | null | undefined;
}

/**
 * Decides whether the "Lecture Videos" link appears in Sidebar / MobileMoreSheet.
 * - Hidden for ITE administrators (session institute `ite` AND role strictly `ADMIN`).
 * - Preserved as-is for ITE students, ITE teachers/professors, and all non-ITE-admin contexts.
 */
export function shouldShowLectureVideosInNav({
  sessionInstituteCode,
  routeInstituteCode,
  userRole,
}: LectureVideosNavInput): boolean {
  if (isIteAdminSession(sessionInstituteCode, userRole)) {
    return false;
  }
  const routeIsIte = (routeInstituteCode ?? "").trim().toLowerCase() === "ite";
  if (!routeIsIte) return false;

  const role = (userRole ?? "").trim().toUpperCase();
  return (
    role === "STUDENT" ||
    role === "PROFESSOR" ||
    role === "TEACHER" ||
    role === "ADMIN"
  );
}

/**
 * Decides whether `DashboardLayout` should render `ChatbotWidget`.
 * - Hidden (`false`) ONLY for ITE administrators (session institute `ite` AND role strictly `ADMIN`).
 * - Unchanged (`true`) for ICS admins, IBE admins, SUPER_USER, ITE students, ITE teachers/professors,
 *   and any non-ITE-admin session.
 */
export function shouldRenderChatbotWidget(
  sessionInstituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  return !isIteAdminSession(sessionInstituteCode, userRole);
}

/**
 * Decides whether the Topbar profile dropdown includes "Report a problem".
 * - Shown (`true`) ONLY for ITE session users (STUDENT, TEACHER, PROFESSOR, ADMIN).
 * - Hidden (`false`) for ICS, IBE, SUPER_USER, unknown roles, and non-ITE sessions
 *   (decided from `session.user.institute.code`, never the URL segment).
 */
export function shouldShowIteProfileReportProblem(
  sessionInstituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  if (!sessionInstituteCode || !userRole) return false;
  if (sessionInstituteCode.trim().toLowerCase() !== "ite") return false;
  const role = userRole.trim().toUpperCase();
  return (
    role === "STUDENT" ||
    role === "PROFESSOR" ||
    role === "TEACHER" ||
    role === "ADMIN"
  );
}
