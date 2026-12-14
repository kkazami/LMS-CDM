import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canShowIteParticipationDrawer,
  countAtRiskParticipationCourses,
  getAtRiskParticipationCourses,
  isAtRiskParticipationCourse,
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
