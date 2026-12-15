import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BOARD_MAX_HEIGHT_CAP_PX,
  canShowIteParticipationDrawer,
  computeAssemblyTranslateY,
  computeBoardMaxHeightPx,
  computeHangingBoardHorizontalLayout,
  computeRibbonTopOffset,
  countAtRiskParticipationCourses,
  DEFAULT_BOARD_HEIGHT_FALLBACK_PX,
  DEFAULT_HEADER_HEIGHT_DESKTOP_PX,
  DEFAULT_HEADER_HEIGHT_MOBILE_PX,
  formatCalendarMonthSubtitle,
  getAtRiskParticipationCourses,
  getNextBoardPhase,
  HEADER_SEAM_OVERLAP_PX,
  isAtRiskParticipationCourse,
  isBoardHiddenFromAssistiveTech,
  reduceActiveHangingBoard,
  RIBBON_GAP_DESKTOP_PX,
  RIBBON_GAP_MOBILE_PX,
  RIBBON_WIDTH_PX,
} from "../ite-participation-drawer";

describe("ITE Participation Drawer gating", () => {
  it("allows ITE students (case- and whitespace-insensitive)", () => {
    assert.equal(canShowIteParticipationDrawer("ite", "STUDENT"), true);
    assert.equal(canShowIteParticipationDrawer("ITE", "student"), true);
    assert.equal(canShowIteParticipationDrawer(" ite ", " STUDENT "), true);
  });

  it("rejects ICS and IBE users regardless of role", () => {
    assert.equal(canShowIteParticipationDrawer("ics", "STUDENT"), false);
    assert.equal(canShowIteParticipationDrawer("ICS", "STUDENT"), false);
    assert.equal(canShowIteParticipationDrawer("ibe", "STUDENT"), false);
    assert.equal(canShowIteParticipationDrawer("IBE", "STUDENT"), false);
    assert.equal(canShowIteParticipationDrawer("ics", "PROFESSOR"), false);
    assert.equal(canShowIteParticipationDrawer("ibe", "TEACHER"), false);
  });

  it("rejects ITE teachers, professors, admins, and missing/unknown values", () => {
    assert.equal(canShowIteParticipationDrawer("ite", "TEACHER"), false);
    assert.equal(canShowIteParticipationDrawer("ite", "PROFESSOR"), false);
    assert.equal(canShowIteParticipationDrawer("ite", "INSTRUCTOR"), false);
    assert.equal(canShowIteParticipationDrawer("ite", "ADMIN"), false);
    assert.equal(canShowIteParticipationDrawer("ite", ""), false);
    assert.equal(canShowIteParticipationDrawer("ite", null), false);
    assert.equal(canShowIteParticipationDrawer("", "STUDENT"), false);
    assert.equal(canShowIteParticipationDrawer(undefined, "STUDENT"), false);
  });
});

describe("ITE Participation Drawer badge count matches StudentParticipationCard warning banner", () => {
  it("counts only courses with riskLevel HIGH or MEDIUM", () => {
    const courses = [
      { courseId: "c1", riskLevel: "LOW" },
      { courseId: "c2", riskLevel: "MEDIUM" },
      { courseId: "c3", riskLevel: "HIGH" },
      { courseId: "c4", riskLevel: "LOW" },
      { courseId: "c5", riskLevel: "HIGH" },
    ];

    assert.equal(isAtRiskParticipationCourse({ riskLevel: "HIGH" }), true);
    assert.equal(isAtRiskParticipationCourse({ riskLevel: "MEDIUM" }), true);
    assert.equal(isAtRiskParticipationCourse({ riskLevel: "LOW" }), false);
    assert.equal(isAtRiskParticipationCourse({ riskLevel: "NONE" }), false);

    const flagged = getAtRiskParticipationCourses(courses);
    assert.deepEqual(
      flagged.map((c) => c.courseId),
      ["c2", "c3", "c5"]
    );
    assert.equal(countAtRiskParticipationCourses(courses), 3);
  });

  it("returns 0 when no courses are at risk or list is empty", () => {
    assert.equal(countAtRiskParticipationCourses([]), 0);
    assert.equal(
      countAtRiskParticipationCourses([{ riskLevel: "LOW" }, { riskLevel: "LOW" }]),
      0
    );
  });
});

describe("ITE Participation hanging ribbon header-offset and board height math", () => {
  it("overlaps the measured header bottom by 1px to prevent sub-pixel seams and falls back safely", () => {
    assert.equal(HEADER_SEAM_OVERLAP_PX, 1);
    assert.equal(computeRibbonTopOffset(57.4, 1280), 56);
    assert.equal(computeRibbonTopOffset(56.8, 1280), 55);
    assert.equal(computeRibbonTopOffset(48, 390), 47);
    // Out-of-range or missing measurements fall back safely with the 1px seam overlap
    assert.equal(
      computeRibbonTopOffset(null, 1280),
      DEFAULT_HEADER_HEIGHT_DESKTOP_PX - HEADER_SEAM_OVERLAP_PX
    );
    assert.equal(
      computeRibbonTopOffset(undefined, 390),
      DEFAULT_HEADER_HEIGHT_MOBILE_PX - HEADER_SEAM_OVERLAP_PX
    );
    assert.equal(
      computeRibbonTopOffset(0, 1280),
      DEFAULT_HEADER_HEIGHT_DESKTOP_PX - HEADER_SEAM_OVERLAP_PX
    );
    assert.equal(
      computeRibbonTopOffset(500, 390),
      DEFAULT_HEADER_HEIGHT_MOBILE_PX - HEADER_SEAM_OVERLAP_PX
    );
  });

  it("caps board max-height to min(70dvh, 560px) and reserves MobileBottomNav space on narrow viewports", () => {
    // Tall desktop viewport caps at 560px
    assert.equal(computeBoardMaxHeightPx(55, 1000, false), BOARD_MAX_HEIGHT_CAP_PX);
    // Medium desktop viewport uses 70% of height (490px)
    assert.equal(computeBoardMaxHeightPx(55, 700, false), 490);
    // Short mobile viewport leaves room for header + bottom ribbon + MobileBottomNav
    const mobileMax = computeBoardMaxHeightPx(47, 600, true);
    assert.ok(mobileMax <= 600 - 47 - 50 - 92, "Board must stay clear of MobileBottomNav");
    assert.ok(mobileMax >= 220, "Board keeps a usable scrollable minimum height");
  });

  it("computes closed and open GPU translateY offsets for the unified board+ribbon assembly", () => {
    assert.equal(computeAssemblyTranslateY(true, 380), 0);
    assert.equal(computeAssemblyTranslateY(true, null), 0);
    assert.equal(computeAssemblyTranslateY(false, 380.4), -380);
    assert.equal(computeAssemblyTranslateY(false, 512.7), -513);
    // Safe fallbacks when board height is not yet measured or invalid
    assert.equal(computeAssemblyTranslateY(false, null), -DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
    assert.equal(computeAssemblyTranslateY(false, 0), -DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
    assert.equal(computeAssemblyTranslateY(false, -10), -DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
    assert.equal(computeAssemblyTranslateY(false, Number.NaN), -DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
  });

  it("tracks slide phases so assistive-tech hiding applies only once fully closed and reduced motion is instant", () => {
    assert.equal(getNextBoardPhase(true, false), "opening");
    assert.equal(getNextBoardPhase(false, false), "closing");
    assert.equal(getNextBoardPhase(true, true), "open");
    assert.equal(getNextBoardPhase(false, true), "closed");

    // Visible during opening, open, and closing so the slide never cuts off
    assert.equal(isBoardHiddenFromAssistiveTech("opening"), false);
    assert.equal(isBoardHiddenFromAssistiveTech("open"), false);
    assert.equal(isBoardHiddenFromAssistiveTech("closing"), false);
    // Hidden only once fully closed
    assert.equal(isBoardHiddenFromAssistiveTech("closed"), true);
  });
});

describe("ITE two-ribbon coordinator & horizontal layout math", () => {
  it("enforces only one hanging board open at a time (open A, open B closes A, outside/Escape closes)", () => {
    let active = reduceActiveHangingBoard(null, { type: "toggle", id: "participation" });
    assert.equal(active, "participation");

    // Opening Calendar while Participation is open closes Participation
    active = reduceActiveHangingBoard(active, { type: "toggle", id: "calendar" });
    assert.equal(active, "calendar");

    // Toggling the already-open board closes it
    active = reduceActiveHangingBoard(active, { type: "toggle", id: "calendar" });
    assert.equal(active, null);

    // Explicit open + close on Escape / outside click
    active = reduceActiveHangingBoard(active, { type: "open", id: "participation" });
    assert.equal(active, "participation");
    // Closing a different ID is a no-op
    assert.equal(
      reduceActiveHangingBoard(active, { type: "close", id: "calendar" }),
      "participation"
    );
    // Closing the active ID or close_all resets to null
    assert.equal(
      reduceActiveHangingBoard(active, { type: "close", id: "participation" }),
      null
    );
    assert.equal(
      reduceActiveHangingBoard("calendar", { type: "close_all" }),
      null
    );
  });

  it("places the Calendar ribbon to the left of Participation with clear gap and clamps both boards inside viewport", () => {
    // Desktop 1280px
    const partDesktop = computeHangingBoardHorizontalLayout(0, 1280, 400);
    const calDesktop = computeHangingBoardHorizontalLayout(1, 1280, 420);
    assert.equal(
      calDesktop.ribbonRightPx - partDesktop.ribbonRightPx,
      RIBBON_WIDTH_PX + RIBBON_GAP_DESKTOP_PX
    );
    assert.equal(calDesktop.boardWidthPx, 420);
    assert.equal(calDesktop.boardRightPx, calDesktop.ribbonRightPx);
    assert.equal(calDesktop.ribbonMarginRightPx, 0);

    // Narrow mobile 390px: ribbons stay side by side with 10px gap; Calendar board clamps inside viewport
    const partMobile = computeHangingBoardHorizontalLayout(0, 390, 400);
    const calMobile = computeHangingBoardHorizontalLayout(1, 390, 420);
    assert.equal(
      calMobile.ribbonRightPx - partMobile.ribbonRightPx,
      RIBBON_WIDTH_PX + RIBBON_GAP_MOBILE_PX
    );
    assert.ok(calMobile.boardRightPx >= 8, "Right margin >= 8px on narrow screen");
    assert.ok(
      calMobile.boardRightPx + calMobile.boardWidthPx <= 390 - 8,
      "Left margin >= 8px on narrow screen"
    );
    assert.equal(
      calMobile.boardRightPx + calMobile.ribbonMarginRightPx,
      calMobile.ribbonRightPx
    );
  });

  it("formats calendar month subtitle safely from YYYY-MM-DD", () => {
    assert.equal(formatCalendarMonthSubtitle("2026-12-15"), "December 2026");
    assert.equal(formatCalendarMonthSubtitle("2026-01-03"), "January 2026");
    assert.equal(formatCalendarMonthSubtitle("invalid"), null);
    assert.equal(formatCalendarMonthSubtitle(null), null);
  });
});
