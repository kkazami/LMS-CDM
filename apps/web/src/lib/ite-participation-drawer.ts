export interface ParticipationRiskItem {
  riskLevel: string;
}

export const DEFAULT_HEADER_HEIGHT_MOBILE_PX = 48;
export const DEFAULT_HEADER_HEIGHT_DESKTOP_PX = 56;
export const HEADER_SEAM_OVERLAP_PX = 1;
export const MIN_MEASURED_HEADER_HEIGHT_PX = 40;
export const MAX_MEASURED_HEADER_HEIGHT_PX = 120;
export const BOARD_MAX_HEIGHT_CAP_PX = 560;
export const BOARD_MIN_HEIGHT_PX = 220;
export const RIBBON_HEIGHT_PX = 50;
export const DEFAULT_BOARD_HEIGHT_FALLBACK_PX = 420;
export const BOARD_OPEN_DURATION_MS = 300;
export const BOARD_CLOSE_DURATION_MS = 250;

export type BoardSlidePhase = "closed" | "opening" | "open" | "closing";

/**
 * The ITE Participation control is strictly for ITE students only.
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

/**
 * Computes the top offset (px) for the clip wrapper so the board and ribbon sit flush against
 * the Topbar header's bottom edge with a 1px overlap (prevents sub-pixel gaps at 100%/110%/125% zoom).
 * Because the assembly is z-[45] < Topbar z-50, the 1px overlap tucks cleanly behind the header.
 */
export function computeRibbonTopOffset(
  measuredHeaderBottom: number | null | undefined,
  viewportWidth: number
): number {
  if (
    typeof measuredHeaderBottom === "number" &&
    Number.isFinite(measuredHeaderBottom) &&
    measuredHeaderBottom >= MIN_MEASURED_HEADER_HEIGHT_PX &&
    measuredHeaderBottom <= MAX_MEASURED_HEADER_HEIGHT_PX
  ) {
    return Math.max(0, Math.floor(measuredHeaderBottom) - HEADER_SEAM_OVERLAP_PX);
  }
  const fallback =
    viewportWidth >= 640
      ? DEFAULT_HEADER_HEIGHT_DESKTOP_PX
      : DEFAULT_HEADER_HEIGHT_MOBILE_PX;
  return Math.max(0, fallback - HEADER_SEAM_OVERLAP_PX);
}

/**
 * Computes the compact slide-down board max-height (px) so it stays within min(70dvh, 560px)
 * and reserves space for the bottom-attached ribbon plus MobileBottomNav on narrow viewports.
 */
export function computeBoardMaxHeightPx(
  headerHeight: number,
  viewportHeight: number,
  isNarrowViewport: boolean
): number {
  const ribbonClearance = RIBBON_HEIGHT_PX;
  const bottomReserve = isNarrowViewport ? 92 : 24;
  const available = Math.max(
    BOARD_MIN_HEIGHT_PX,
    viewportHeight - headerHeight - ribbonClearance - bottomReserve
  );
  return Math.min(
    Math.round(viewportHeight * 0.7),
    BOARD_MAX_HEIGHT_CAP_PX,
    available
  );
}

/**
 * Computes the GPU translateY offset (px) for the unified board+ribbon assembly.
 * Open: 0 (board unrolled below header, ribbon at bottom edge of board).
 * Closed: -boardHeight (board rolled up behind header, only ribbon visible below header).
 */
export function computeAssemblyTranslateY(
  isOpen: boolean,
  measuredBoardHeight: number | null | undefined
): number {
  if (isOpen) return 0;
  if (
    typeof measuredBoardHeight === "number" &&
    Number.isFinite(measuredBoardHeight) &&
    measuredBoardHeight > 0
  ) {
    return -Math.round(measuredBoardHeight);
  }
  return -DEFAULT_BOARD_HEIGHT_FALLBACK_PX;
}

/**
 * Computes the next slide phase when toggling open/closed.
 * Under reduced motion, switches directly between "open" and "closed" (instant, no slide).
 */
export function getNextBoardPhase(
  nextOpen: boolean,
  prefersReducedMotion: boolean
): BoardSlidePhase {
  if (nextOpen) {
    return prefersReducedMotion ? "open" : "opening";
  }
  return prefersReducedMotion ? "closed" : "closing";
}

/**
 * The board is hidden from assistive tech and the tab order ONLY once fully closed.
 * While opening, open, or closing, it stays visible so the slide is never cut off.
 */
export function isBoardHiddenFromAssistiveTech(phase: BoardSlidePhase): boolean {
  return phase === "closed";
}
