import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  applyActiveSectionAutoOpen,
  buildIteSidebarStorageKey,
  findActiveIteSidebarSectionId,
  groupIteSidebarLinks,
  readIteSidebarCollapsed,
  shouldUseIteGroupedSidebar,
  writeIteSidebarCollapsed,
  type IteSidebarLinkLike,
  type StorageLike,
} from "../ite-sidebar";

function readWebFile(relFromRepo: string): string {
  const fromRoot = path.resolve(process.cwd(), relFromRepo);
  const resolved = fromRoot.includes(
    `${path.sep}apps${path.sep}web${path.sep}apps${path.sep}web`
  )
    ? path.resolve(process.cwd(), relFromRepo.replace(/^apps\/web\//, ""))
    : fromRoot;
  return readFileSync(resolved, "utf8");
}

function makeStudentLinks(): IteSidebarLinkLike[] {
  return [
    { label: "Dashboard", href: "/ite/students" },
    { label: "My Courses", href: "/ite/courses", key: "my-courses" },
    { label: "Learning Materials", href: "/ite/learning-materials" },
    { label: "Announcements", href: "/ite/announcements" },
    { label: "Grades", href: "/ite/grades" },
    { label: "Tasks & Calendar", href: "/ite/tasks" },
    { label: "Flashcards", href: "/ite/flashcards" },
    { label: "Leaderboards", href: "/ite/leaderboards" },
    { label: "Meetings", href: "/ite/meetings" },
    { label: "Practicum", href: "/ite/practicum" },
    { label: "Lecture Videos", href: "/ite/lecture-videos" },
  ];
}

function makeProfessorLinks(): IteSidebarLinkLike[] {
  return [
    { label: "Dashboard", href: "/ite/teachers" },
    { label: "My Classes", href: "/ite/courses", key: "my-courses" },
    { label: "Gradebooks", href: "/ite/gradebooks" },
    { label: "Archived Classes", href: "/ite/courses/archived" },
    { label: "Calendar", href: "/ite/tasks" },
    { label: "Student Analytics", href: "/ite/analytics" },
    { label: "Manage Leaderboard", href: "/ite/manage-leaderboard" },
    { label: "Meetings", href: "/ite/meetings" },
    { label: "Practicum", href: "/ite/practicum" },
    { label: "Lecture Videos", href: "/ite/lecture-videos" },
  ];
}

function makeAdminLinks(): IteSidebarLinkLike[] {
  // Lecture Videos is already excluded by shouldShowLectureVideosInNav for ITE admins
  return [
    { label: "Dashboard", href: "/ite/admin" },
    { label: "Course Management", href: "/ite/admin/courses" },
    { label: "Account Management", href: "/ite/accounts" },
    { label: "Reports", href: "/ite/reports" },
    { label: "Audit Logs", href: "/ite/logs" },
    { label: "Security Tools", href: "/ite/security" },
    { label: "Database Management", href: "/ite/admin/database" },
    { label: "System Settings", href: "/ite/admin/settings" },
    { label: "Support Tickets", href: "/ite/admin/support-tickets" },
  ];
}

describe("ITE Grouped Sidebar gating (session institute === ite only)", () => {
  it("enables only for ITE session institute; ICS, IBE, and others stay unchanged", () => {
    assert.equal(shouldUseIteGroupedSidebar("ite"), true);
    assert.equal(shouldUseIteGroupedSidebar("ITE"), true);
    assert.equal(shouldUseIteGroupedSidebar(" ite "), true);

    assert.equal(shouldUseIteGroupedSidebar("ics"), false);
    assert.equal(shouldUseIteGroupedSidebar("ibe"), false);
    assert.equal(shouldUseIteGroupedSidebar(""), false);
    assert.equal(shouldUseIteGroupedSidebar(null), false);
    assert.equal(shouldUseIteGroupedSidebar(undefined), false);
  });

  it("gates IteSidebarNav in Sidebar.tsx using userInstituteCode ?? instituteCode and leaves ICS/IBE branch intact", () => {
    const sidebarSource = readWebFile("apps/web/src/components/layout/Sidebar.tsx");
    assert.ok(
      sidebarSource.includes(
        "shouldUseIteGroupedSidebar(userInstituteCode ?? instituteCode)"
      )
    );
    assert.ok(sidebarSource.includes("<IteSidebarNav"));
    // Existing ICS/IBE nav branch stays intact right after the ITE branch
    assert.ok(sidebarSource.includes("{isIcs ? sidebarSections.map((section) => {"));
  });
});

describe("ITE Grouped Sidebar link placement per role (every item once, Dashboard ungrouped)", () => {
  it("groups STUDENT items into Learning, Study & progress, Campus, and Program tools (when present)", () => {
    const base = makeStudentLinks();
    const programTools: IteSidebarLinkLike[] = [
      { label: "ICT Lab", href: "/ite/ict-lab" },
      { label: "Lesson Plan Builder", href: "/ite/lesson-plans" },
    ];
    const grouped = groupIteSidebarLinks(base, programTools, "STUDENT");

    assert.equal(grouped.dashboard?.label, "Dashboard");
    assert.deepEqual(
      grouped.sections.map((s) => s.title),
      ["Learning", "Study & progress", "Campus", "Program tools"]
    );
    assert.deepEqual(
      grouped.sections[0].items.map((i) => i.label),
      ["My Courses", "Learning Materials", "Lecture Videos", "Meetings", "Practicum"]
    );
    assert.deepEqual(
      grouped.sections[1].items.map((i) => i.label),
      ["Tasks & Calendar", "Flashcards", "Grades"]
    );
    assert.deepEqual(
      grouped.sections[2].items.map((i) => i.label),
      ["Announcements", "Leaderboards"]
    );
    assert.deepEqual(
      grouped.sections[3].items.map((i) => i.label),
      ["ICT Lab", "Lesson Plan Builder"]
    );

    // Every input item appears exactly once
    const allPlaced = [
      ...(grouped.dashboard ? [grouped.dashboard] : []),
      ...grouped.sections.flatMap((s) => s.items),
    ];
    assert.equal(allPlaced.length, base.length + programTools.length);
    assert.equal(new Set(allPlaced.map((i) => i.href)).size, allPlaced.length);
  });

  it("hides the Program tools section completely when a student has no program tools", () => {
    const grouped = groupIteSidebarLinks(makeStudentLinks(), [], "STUDENT");
    assert.deepEqual(
      grouped.sections.map((s) => s.title),
      ["Learning", "Study & progress", "Campus"]
    );
  });

  it("groups TEACHER and PROFESSOR items into Teaching, Insights & planning, and Campus", () => {
    const base = makeProfessorLinks();
    for (const role of ["TEACHER", "PROFESSOR"]) {
      const grouped = groupIteSidebarLinks(base, [], role);
      assert.equal(grouped.dashboard?.label, "Dashboard");
      assert.deepEqual(
        grouped.sections.map((s) => s.title),
        ["Teaching", "Insights & planning", "Campus"]
      );
      assert.deepEqual(
        grouped.sections[0].items.map((i) => i.label),
        [
          "My Classes",
          "Gradebooks",
          "Archived Classes",
          "Meetings",
          "Lecture Videos",
          "Practicum",
        ]
      );
      assert.deepEqual(
        grouped.sections[1].items.map((i) => i.label),
        ["Calendar", "Student Analytics"]
      );
      assert.deepEqual(
        grouped.sections[2].items.map((i) => i.label),
        ["Manage Leaderboard"]
      );
      const allPlaced = [
        ...(grouped.dashboard ? [grouped.dashboard] : []),
        ...grouped.sections.flatMap((s) => s.items),
      ];
      assert.equal(allPlaced.length, base.length);
      assert.equal(new Set(allPlaced.map((i) => i.href)).size, base.length);
    }
  });

  it("groups ADMIN items into Management, Insights, and System with Lecture Videos absent", () => {
    const base = makeAdminLinks();
    const grouped = groupIteSidebarLinks(base, [], "ADMIN");
    assert.equal(grouped.dashboard?.label, "Dashboard");
    assert.deepEqual(
      grouped.sections.map((s) => s.title),
      ["Management", "Insights", "System"]
    );
    assert.deepEqual(
      grouped.sections[0].items.map((i) => i.label),
      ["Course Management", "Account Management"]
    );
    assert.deepEqual(
      grouped.sections[1].items.map((i) => i.label),
      ["Reports", "Audit Logs"]
    );
    assert.deepEqual(
      grouped.sections[2].items.map((i) => i.label),
      [
        "Security Tools",
        "Database Management",
        "System Settings",
        "Support Tickets",
      ]
    );
    const allPlaced = [
      ...(grouped.dashboard ? [grouped.dashboard] : []),
      ...grouped.sections.flatMap((s) => s.items),
    ];
    assert.equal(allPlaced.length, base.length);
    assert.equal(allPlaced.some((i) => i.label === "Lecture Videos"), false);
  });
});

describe("ITE Grouped Sidebar expanded state, active auto-open, and storage fallback", () => {
  it("defaults to all expanded, persists per user+institute, and falls back safely on storage errors", () => {
    const key = buildIteSidebarStorageKey("user-99", "ITE");
    assert.equal(key, "ite-sidebar-sections:ite:user-99");

    const mem = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v);
      },
    };

    // Default when empty: all expanded ({})
    assert.deepEqual(readIteSidebarCollapsed(key, storage), {});

    // Persist collapsed section
    assert.equal(writeIteSidebarCollapsed(key, { campus: true, learning: false }, storage), true);
    assert.deepEqual(readIteSidebarCollapsed(key, storage), { campus: true, learning: false });

    // Corrupt JSON & throwing storage fall back safely to {}
    mem.set(key, "{not valid json");
    assert.deepEqual(readIteSidebarCollapsed(key, storage), {});

    const broken: StorageLike = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    assert.deepEqual(readIteSidebarCollapsed(key, broken), {});
    assert.equal(writeIteSidebarCollapsed(key, { campus: true }, broken), false);
  });

  it("auto-opens the section containing the active route (including student To-do under Learning)", () => {
    const grouped = groupIteSidebarLinks(makeStudentLinks(), [], "STUDENT");

    const activeGrades = findActiveIteSidebarSectionId(
      grouped.sections,
      "/ite/grades",
      "/ite/grades",
      "ite"
    );
    assert.equal(activeGrades, "study-progress");

    const activeTodo = findActiveIteSidebarSectionId(
      grouped.sections,
      undefined,
      "/ite/assignments",
      "ite"
    );
    assert.equal(activeTodo, "learning");

    // Collapsed section auto-opens when navigated into
    const before = { "study-progress": true, campus: true };
    const after = applyActiveSectionAutoOpen(before, activeGrades);
    assert.deepEqual(after, { "study-progress": false, campus: true });

    // Already expanded section returns same reference
    assert.equal(applyActiveSectionAutoOpen(after, activeGrades), after);
  });
});
