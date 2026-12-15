import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  isIteAdminSession,
  shouldRenderChatbotWidget,
  shouldShowIteProfileReportProblem,
  shouldShowLectureVideosInNav,
} from "../ite-admin-nav";
import { resolveIteCompanionVariant } from "../ite-chatbot-drag";

function readWebFile(relFromRepo: string): string {
  const fromRoot = path.resolve(process.cwd(), relFromRepo);
  const resolved = fromRoot.includes(
    `${path.sep}apps${path.sep}web${path.sep}apps${path.sep}web`
  )
    ? path.resolve(process.cwd(), relFromRepo.replace(/^apps\/web\//, ""))
    : fromRoot;
  return readFileSync(resolved, "utf8");
}

describe("ITE Admin Lecture Videos navigation gate (session institute + role === ADMIN)", () => {
  it("hides Lecture Videos ONLY for ITE admins and preserves every other user type across the 7 cases", () => {
    // 1. ITE admin (session ite, route ite, role ADMIN) -> hidden
    assert.equal(isIteAdminSession("ite", "ADMIN"), true);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "ADMIN",
      }),
      false
    );

    // 2. ICS admin (session ics, route ics, role ADMIN) -> unchanged (never had Lecture Videos)
    assert.equal(isIteAdminSession("ics", "ADMIN"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ics",
        routeInstituteCode: "ics",
        userRole: "ADMIN",
      }),
      false
    );

    // 3. IBE admin (session ibe, route ibe, role ADMIN) -> unchanged (never had Lecture Videos)
    assert.equal(isIteAdminSession("ibe", "ADMIN"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ibe",
        routeInstituteCode: "ibe",
        userRole: "ADMIN",
      }),
      false
    );

    // 4. SUPER_USER -> excluded from ITE admin gate (uses SuperUserShell, never ITE admin)
    assert.equal(isIteAdminSession("ite", "SUPER_USER"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "SUPER_USER",
      }),
      false
    );

    // 5. ITE teacher / professor -> keeps Lecture Videos
    assert.equal(isIteAdminSession("ite", "TEACHER"), false);
    assert.equal(isIteAdminSession("ite", "PROFESSOR"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "TEACHER",
      }),
      true
    );
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "PROFESSOR",
      }),
      true
    );

    // 6. ITE student -> keeps Lecture Videos
    assert.equal(isIteAdminSession("ite", "STUDENT"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "STUDENT",
      }),
      true
    );

    // 7. ICS admin on an /ite/ URL -> uses session institute (ics), NOT the URL segment
    assert.equal(isIteAdminSession("ics", "ADMIN"), false);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ics",
        routeInstituteCode: "ite",
        userRole: "ADMIN",
      }),
      true
    );
  });

  it("threads session userInstituteCode from [institute]/layout.tsx into Sidebar and MobileMoreSheet", () => {
    const layoutSource = readWebFile(
      "apps/web/src/app/(dashboard)/[institute]/layout.tsx"
    );
    const dashboardLayoutSource = readWebFile(
      "apps/web/src/components/layout/DashboardLayout.tsx"
    );
    const sidebarSource = readWebFile(
      "apps/web/src/components/layout/Sidebar.tsx"
    );
    const moreSheetSource = readWebFile(
      "apps/web/src/components/layout/MobileMoreSheet.tsx"
    );

    assert.ok(layoutSource.includes("userInstituteCode={userInstituteCode}"));
    assert.ok(dashboardLayoutSource.includes("userInstituteCode={userInstituteCode}"));
    assert.ok(dashboardLayoutSource.includes("shouldRenderChatbotWidget(sessionInstitute, userRole)"));
    assert.ok(sidebarSource.includes("shouldShowLectureVideosInNav"));
    assert.ok(moreSheetSource.includes("shouldShowLectureVideosInNav"));
  });
});

describe("ITE Admin Chatbot removal gate (session institute + role === ADMIN)", () => {
  it("removes ChatbotWidget ONLY for ITE admins and keeps every other user type unchanged across all 7 cases", () => {
    // 1. ITE admin -> no chatbot, no companion, Lecture Videos hidden
    assert.equal(shouldRenderChatbotWidget("ite", "ADMIN"), false);
    assert.equal(shouldRenderChatbotWidget("ITE", "admin"), false);
    assert.equal(resolveIteCompanionVariant("ite", "ADMIN"), null);
    assert.equal(
      shouldShowLectureVideosInNav({
        sessionInstituteCode: "ite",
        routeInstituteCode: "ite",
        userRole: "ADMIN",
      }),
      false
    );

    // 2. ICS admin -> chatbot unchanged (default widget, no ITE companion)
    assert.equal(shouldRenderChatbotWidget("ics", "ADMIN"), true);
    assert.equal(resolveIteCompanionVariant("ics", "ADMIN"), null);

    // 3. IBE admin -> chatbot unchanged (default widget, no ITE companion)
    assert.equal(shouldRenderChatbotWidget("ibe", "ADMIN"), true);
    assert.equal(resolveIteCompanionVariant("ibe", "ADMIN"), null);

    // 4. SUPER_USER -> unchanged (excluded from ITE admin gate; uses SuperUserShell)
    assert.equal(shouldRenderChatbotWidget("ite", "SUPER_USER"), true);
    assert.equal(resolveIteCompanionVariant("ite", "SUPER_USER"), null);

    // 5. ITE teacher & professor -> keeps capybara faculty companion
    assert.equal(shouldRenderChatbotWidget("ite", "TEACHER"), true);
    assert.equal(shouldRenderChatbotWidget("ite", "PROFESSOR"), true);
    assert.equal(resolveIteCompanionVariant("ite", "TEACHER"), "faculty");
    assert.equal(resolveIteCompanionVariant("ite", "PROFESSOR"), "faculty");

    // 6. ITE student -> keeps lazy owl companion
    assert.equal(shouldRenderChatbotWidget("ite", "STUDENT"), true);
    assert.equal(resolveIteCompanionVariant("ite", "STUDENT"), "student-owl");

    // 7. ICS admin on an /ite/ URL -> gated by session institute ("ics"), NOT the URL path
    assert.equal(shouldRenderChatbotWidget("ics", "ADMIN"), true);
    assert.equal(resolveIteCompanionVariant("ics", "ADMIN"), null);
  });

  it("does not render ChatbotWidget when showChatbotWidget is false in DashboardLayout", () => {
    const dashboardLayoutSource = readWebFile(
      "apps/web/src/components/layout/DashboardLayout.tsx"
    );
    assert.ok(
      dashboardLayoutSource.includes(
        "showChatbotWidget ? <ChatbotWidget theme={theme} draggableConfig={iteChatbotDraggableConfig} /> : null"
      )
    );
  });
});

describe("ITE Topbar profile menu Report a problem gate (session institute === ite only)", () => {
  it("shows Report a problem ONLY for ITE student, teacher, professor, and admin; excludes ICS, IBE, and SUPER_USER", () => {
    assert.equal(shouldShowIteProfileReportProblem("ite", "STUDENT"), true);
    assert.equal(shouldShowIteProfileReportProblem("ite", "TEACHER"), true);
    assert.equal(shouldShowIteProfileReportProblem("ite", "PROFESSOR"), true);
    assert.equal(shouldShowIteProfileReportProblem("ite", "ADMIN"), true);
    assert.equal(shouldShowIteProfileReportProblem("ITE", "student"), true);

    // ICS, IBE, SUPER_USER, and unknown/empty values stay unchanged (false)
    assert.equal(shouldShowIteProfileReportProblem("ics", "STUDENT"), false);
    assert.equal(shouldShowIteProfileReportProblem("ics", "PROFESSOR"), false);
    assert.equal(shouldShowIteProfileReportProblem("ics", "ADMIN"), false);
    assert.equal(shouldShowIteProfileReportProblem("ibe", "STUDENT"), false);
    assert.equal(shouldShowIteProfileReportProblem("ibe", "ADMIN"), false);
    assert.equal(shouldShowIteProfileReportProblem("ite", "SUPER_USER"), false);
    assert.equal(shouldShowIteProfileReportProblem("", "STUDENT"), false);
    assert.equal(shouldShowIteProfileReportProblem(null, "ADMIN"), false);
  });

  it("places Report a problem between Help and Logout in Topbar.tsx gated by session userInstituteCode", () => {
    const topbarSource = readWebFile("apps/web/src/components/layout/Topbar.tsx");
    const dashboardLayoutSource = readWebFile(
      "apps/web/src/components/layout/DashboardLayout.tsx"
    );

    assert.ok(
      topbarSource.includes(
        "shouldShowIteProfileReportProblem(userInstituteCode ?? instituteCode, userRole)"
      )
    );
    assert.ok(
      dashboardLayoutSource.includes("userInstituteCode={userInstituteCode}")
    );

    const helpIdx = topbarSource.indexOf("href={`/${instituteCode}/help`}");
    const reportIdx = topbarSource.indexOf("href={`/${instituteCode}/report-a-problem`}");
    const logoutIdx = topbarSource.indexOf("onClick={handleLogout}");
    assert.ok(helpIdx !== -1 && reportIdx > helpIdx && logoutIdx > reportIdx);
  });
});
