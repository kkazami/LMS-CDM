export type UserRole = "STUDENT" | "PROFESSOR" | "TEACHER" | "ADMIN" | string;
export type TargetRole = "STUDENT" | "PROFESSOR" | "TEACHER" | "ADMIN" | "classmate" | "instructor" | string;

export interface DrawerPermissionParams {
  userRole: UserRole;
  targetRole: TargetRole;
  instituteCode: string;
  action?: "row_click" | "message_button";
}

/**
 * Pure decision: determines whether the private comment/feedback drawer can be opened.
 *
 * Rules:
 * - ICS and ITE students can open the drawer through the explicit instructor message button.
 * - Instructors and admins can open the drawer for students.
 */
export function canOpenFeedbackDrawer({
  userRole,
  targetRole,
  instituteCode,
  action = "row_click",
}: DrawerPermissionParams): boolean {
  const normUserRole = (userRole || "").toUpperCase();
  const normTarget = (targetRole || "").toUpperCase();
  const institute = (instituteCode || "").toLowerCase();
  const isStudent = normUserRole === "STUDENT";
  const isInstructorOrAdmin = normUserRole === "PROFESSOR" || normUserRole === "TEACHER" || normUserRole === "ADMIN";

  if (isStudent) {
    return (institute === "ite" || institute === "ics") && action === "message_button"
      && ["PROFESSOR", "TEACHER", "INSTRUCTOR"].includes(normTarget);
  }
  return isInstructorOrAdmin && (normTarget === "STUDENT" || normTarget === "CLASSMATE");
}

export interface FeedbackDrawerCopy {
  displayName: string;
  subtitle: string;
  emptyStateTitle: string;
  emptyStateSubtitle: string;
  inputPlaceholder: string;
}

/**
 * Pure helper: resolves drawer labels and placeholder copy depending on whether
 * an instructor is giving feedback to a student or a student is messaging an instructor.
 */
export function getFeedbackDrawerCopy({
  userRole,
  targetRole,
  targetName,
  instituteCode,
}: {
  userRole: UserRole;
  targetRole?: TargetRole;
  targetName?: string | null;
  instituteCode?: string;
}): FeedbackDrawerCopy {
  const normUserRole = (userRole || "").toUpperCase();
  const normTarget = (targetRole || "").toUpperCase();
  const isIte = (instituteCode || "").toLowerCase() === "ite";
  const isStudentToInstructor =
    normUserRole === "STUDENT" &&
    (normTarget === "PROFESSOR" || normTarget === "TEACHER" || normTarget === "INSTRUCTOR");

  const displayName = (targetName && targetName.trim()) || (isStudentToInstructor ? "Instructor" : "Student");

  if (isStudentToInstructor) {
    return {
      displayName,
      subtitle: isIte ? "Private message channel with instructor" : "Private message channel",
      emptyStateTitle: "No messages yet",
      emptyStateSubtitle: "Send a private message to your instructor",
      inputPlaceholder: "Write a message to your instructor...",
    };
  }

  return {
    displayName,
    subtitle: "Private feedback channel",
    emptyStateTitle: "No messages yet",
    emptyStateSubtitle: "Send private feedback about this student's progress",
    inputPlaceholder: "Write private feedback...",
  };
}

export interface CourseCommentContext {
  id: string;
  instructorId: string | null;
  isArchived: boolean;
  instituteCode?: string | null;
}

export interface PrivateCommentAccessParams {
  userId: string;
  userRole: UserRole;
  targetUserId: string;
  course: CourseCommentContext | null;
  enrollmentStatus?: string | null;
}

export interface CommentAccessResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Pure authorization decision for reading or sending private comments.
 *
 * Rules:
 * - Both user identity and target identity must be provided and cannot be identical.
 * - Course must exist.
 * - ADMIN is allowed across courses (including archived).
 * - Instructors (PROFESSOR / TEACHER) are allowed only for courses where course.instructorId === userId (including archived, matching HEAD).
 * - Students are allowed in ICS and ITE (loaded from the course in the database), only when the course is active,
 *   ONLY when actively enrolled (status === "APPROVED"), and ONLY when messaging or reading their own thread with the
 *   course instructor (targetUserId === course.instructorId).
 * - Other institutes and student messages to anyone besides the assigned instructor are denied.
 */
export function evaluatePrivateCommentAccess({
  userId,
  userRole,
  targetUserId,
  course,
  enrollmentStatus,
}: PrivateCommentAccessParams): CommentAccessResult {
  if (!userId || !targetUserId) {
    return { allowed: false, reason: "Missing participant identity" };
  }

  if (userId === targetUserId) {
    return { allowed: false, reason: "Self-messaging is not permitted" };
  }

  if (!course) {
    return { allowed: false, reason: "Course not found" };
  }

  const normUserRole = (userRole || "").toUpperCase();
  const effectiveInstitute = (course.instituteCode || "").toLowerCase();

  // Course owner / instructor: allowed when course.instructorId === userId (any role, matching HEAD)
  if (course.instructorId && course.instructorId === userId) {
    return { allowed: true };
  }

  // Admin access (allowed across courses and states, matching HEAD)
  if (normUserRole === "ADMIN") {
    return { allowed: true };
  }

  // Student access: applies only when user is STUDENT
  if (normUserRole === "STUDENT") {
    // Archived courses block the student path
    if (course.isArchived) {
      return { allowed: false, reason: "Course is archived" };
    }

    if (effectiveInstitute !== "ite" && effectiveInstitute !== "ics") {
      return { allowed: false, reason: "Student messaging is only supported in ICS and ITE" };
    }

    // Must be actively enrolled (APPROVED status only; pending, dropped, or null are rejected)
    if (enrollmentStatus !== "APPROVED") {
      return { allowed: false, reason: "Student must have an APPROVED enrollment in the course" };
    }

    // Counterpart must be the assigned course instructor
    if (!course.instructorId || targetUserId !== course.instructorId) {
      return { allowed: false, reason: "Student counterpart must be the course instructor" };
    }

    return { allowed: true };
  }

  // Non-instructor, non-admin, non-student user (e.g. instructor of another course, or other role)
  if (normUserRole === "PROFESSOR" || normUserRole === "TEACHER" || normUserRole === "INSTRUCTOR") {
    return { allowed: false, reason: "Instructor does not teach this course" };
  }

  return { allowed: false, reason: "Unauthorized: only course instructor, admin, or enrolled student" };
}

