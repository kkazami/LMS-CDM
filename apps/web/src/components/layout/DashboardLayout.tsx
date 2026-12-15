"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Sidebar from "@/components/layout/Sidebar";
import type { EnrolledCourseSummary } from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import NavigationProgress from "@/components/layout/NavigationProgress";
import Toaster from "@/components/common/Toast";
import { AvatarProvider } from "@/lib/avatar-context";
import { ThemeProvider } from "@/lib/theme-context";
import { ChatbotProvider } from "@/lib/chatbot-context";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import type { InstituteTheme } from "@/lib/theme";
import type { IteSidebarProgramTool } from "@/lib/ite-programs/features";
import type { IbeStudentProgramCode } from "@/lib/ibe-programs/features";
import NotesDock from "@/components/workspace/NotesDock";
import { NotesProvider } from "@/components/workspace/NotesProvider";
import notesStyles from "@/components/workspace/notes-dock.module.css";
import { canUseNotesBoard } from "@/lib/workspace";
import { canUseCompanionFor } from "@/lib/companions/access";
import { CompanionProvider } from "@/features/companion/CompanionProvider";
import {
  buildIteChatbotStorageKey,
  resolveIteCompanionVariant,
} from "@/lib/ite-chatbot-drag";
import { shouldRenderChatbotWidget } from "@/lib/ite-admin-nav";

const ChatbotWidget = dynamic(() => import("@/components/common/ChatbotWidget"));
const BadgeToastProvider = dynamic(() => import("@/components/common/BadgeToast"));
const LoginRewardModal = dynamic(() => import("@/components/common/LoginRewardModal"));
const FloatingStudyTimer = dynamic(() => import("@/components/common/FloatingStudyTimer"));
const CompanionRoot = dynamic(() => import("@/features/companion/CompanionRoot"), { ssr: false });
import FocusModeProvider from "@/components/focus/FocusModeProvider";
import { DraftRecoveryProvider } from "@/features/interactive-activities/ohmward/components/DraftRecovery";

interface DashboardLayoutProps {
  instituteCode: string;
  /** Logged-in session user's own institute code (`session.user.institute.code`), never the URL segment. */
  userInstituteCode?: string;
  instituteName: string;
  userName: string;
  userRole: string;
  studentNumber?: string | null;
  avatarUrl?: string | null;
  theme: InstituteTheme;
  /** Whether this user qualifies for ICS Interactive Activities. Controls sidebar entry visibility. */
  isEligibleForActivities?: boolean;
  isEligibleForOhmward?: boolean;
  /** Whether this user qualifies for Knowledge Exchange. Controls sidebar entry visibility. */
  isEligibleForKnowledgeExchange?: boolean;
  /** Whether this user qualifies for the ITE Practicum module. Controls the sidebar entry. */
  isEligibleForPracticum?: boolean;
  /** Whether this user qualifies for the ITE Meetings module. Controls the sidebar entry. */
  isEligibleForMeetings?: boolean;
  /** Whether this user qualifies for ITE Focus Mode (ITE students only). */
  isEligibleForFocusMode?: boolean;
  /** Available program-specific tools for the ITE student ("Program tools" sidebar group). */
  iteProgramTools?: IteSidebarProgramTool[];
  /** Resolved IBE student program code ("BSBA HRM" | "BS ENTREP" | null) for program-scoped nav & search. */
  ibeProgramCode?: IbeStudentProgramCode | null;
  /** Enrolled courses for student sidebar accordion. */
  enrolledCourses?: EnrolledCourseSummary[];
  /** Gamification total EXP for LevelBadge */
  exp?: number;
  /** Current login streak */
  streakCurrent?: number;
  /** EXP actually granted by today's daily login reward (0 = nothing granted, modal hidden). */
  loginRewardExp?: number;
  userId?: string;
  children: React.ReactNode;
}

export default function DashboardLayout({
  instituteCode,
  userInstituteCode,
  instituteName,
  userName,
  userRole,
  studentNumber,
  avatarUrl,
  theme,
  isEligibleForActivities,
  isEligibleForOhmward,
  isEligibleForKnowledgeExchange,
  isEligibleForPracticum,
  isEligibleForMeetings,
  isEligibleForFocusMode,
  iteProgramTools,
  ibeProgramCode,
  enrolledCourses,
  exp = 0,
  streakCurrent = 0,
  loginRewardExp = 0,
  userId,
  children,
}: DashboardLayoutProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [nativeFeature, setNativeFeature] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setNativeFeature(document.documentElement.dataset.nativeFeature === 'true');
    sync();
    window.addEventListener('lms:native-ready', sync);
    return () => window.removeEventListener('lms:native-ready', sync);
  }, []);

  useEffect(() => {
    const prev = document.body.getAttribute("data-institute");
    document.body.setAttribute("data-institute", instituteCode.toLowerCase());
    return () => {
      if (prev !== null) {
        document.body.setAttribute("data-institute", prev);
      } else {
        document.body.removeAttribute("data-institute");
      }
    };
  }, [instituteCode]);

  const isStudent = userRole.toUpperCase() === "STUDENT";
  const canUseQuickNotes = canUseNotesBoard(instituteCode, userRole);
  // ICS students and instructors get a companion + the LMS-aware assistant instead of the generic chatbot.
  const hasCompanion = canUseCompanionFor(instituteCode, userRole) && !!userId;
  const sessionInstitute = userInstituteCode ?? instituteCode;
  // Draggable companion is strictly for ITE students (owl) and ITE teachers/professors (capybara).
  // ICS, IBE, ADMIN, and unknown roles receive undefined (original default widget).
  // ITE ADMINs do not render ChatbotWidget at all (gated by session institute, never URL).
  const showChatbotWidget = shouldRenderChatbotWidget(sessionInstitute, userRole);
  const iteCompanionVariant = resolveIteCompanionVariant(sessionInstitute, userRole);
  const iteChatbotDraggableConfig = iteCompanionVariant
    ? {
        storageKey: buildIteChatbotStorageKey(userId, sessionInstitute),
        avoidRightTab: iteCompanionVariant === "student-owl",
        userName,
        variant: iteCompanionVariant,
      }
    : undefined;

  const layoutContent = (
    <div
      data-institute={instituteCode.toLowerCase()}
      className="lms-shell min-h-dvh bg-canvas text-primary-theme transition-colors duration-200 overflow-x-clip max-w-full"
      style={{
        "--institute-accent": theme.colors.primary,
        "--focus-ring": theme.colors.primary,
      } as React.CSSProperties}
    >
      {/* Navigation Progress Bar */}
      <Suspense fallback={null}>
        <NavigationProgress color={theme.colors.primary} />
      </Suspense>

      <div className="flex">
        <Sidebar
          instituteCode={instituteCode}
          userInstituteCode={userInstituteCode}
          userId={userId}
          theme={theme}
          userRole={userRole}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isEligibleForActivities={isEligibleForActivities}
          isEligibleForOhmward={isEligibleForOhmward}
          isEligibleForKnowledgeExchange={isEligibleForKnowledgeExchange}
          iteProgramTools={iteProgramTools}
          ibeProgramCode={ibeProgramCode}
          isEligibleForPracticum={isEligibleForPracticum}
          isEligibleForMeetings={isEligibleForMeetings}
          enrolledCourses={enrolledCourses}
        />

        <div className={`dashboard-workspace-shell min-w-0 flex-1 overflow-x-clip max-w-full transition-all duration-300 ${
          isSidebarCollapsed ? "lg:pl-18" : "lg:pl-72"
        } ${canUseQuickNotes ? notesStyles.lane : ""}`} style={canUseQuickNotes ? { "--notes-workspace-inset": isSidebarCollapsed ? "4.5rem" : "18rem" } as React.CSSProperties : undefined}>
          <Topbar
            theme={theme}
            instituteName={instituteName}
            userName={userName}
            userRole={userRole}
            studentNumber={studentNumber}
            avatarUrl={avatarUrl ?? null}
            instituteCode={instituteCode}
            userInstituteCode={userInstituteCode}
            exp={exp}
            isEligibleForActivities={isEligibleForActivities}
            isEligibleForPracticum={isEligibleForPracticum}
            isEligibleForMeetings={isEligibleForMeetings}
            ibeProgramCode={ibeProgramCode}
            enrolledCourses={enrolledCourses}
          />

          <main className="min-w-0 px-4 py-4 lg:px-8 lg:py-8 pb-[calc(120px+env(safe-area-inset-bottom,0px))] lg:pb-8">
            <AvatarProvider initialAvatarUrl={avatarUrl ?? null}>
              {isEligibleForOhmward && userId ? <DraftRecoveryProvider key={userId} ownerId={userId}>{children}</DraftRecoveryProvider> : children}
            </AvatarProvider>
          </main>
          {canUseQuickNotes && nativeFeature !== true && (
            <Suspense fallback={null}>
              <NotesDock instituteCode={instituteCode} userId={userId} isStudent={isStudent} />
            </Suspense>
          )}
        </div>
      </div>

      {/* Toast Notifications */}
      <Toaster />

      {/* Mobile Bottom Navigation */}
      <div data-native-chrome>
      <MobileBottomNav
        isEligibleForOhmward={isEligibleForOhmward}
        instituteCode={instituteCode}
        userInstituteCode={userInstituteCode}
        primaryColor={theme.colors.primary}
        userRole={userRole}
        userName={userName}
        avatarUrl={avatarUrl ?? null}
        isEligibleForActivities={isEligibleForActivities}
        isEligibleForKnowledgeExchange={isEligibleForKnowledgeExchange}
        iteProgramTools={iteProgramTools}
        ibeProgramCode={ibeProgramCode}
      />
      </div>

      {/* Student Gamification Widgets */}
      {isStudent && (
        <>
          <BadgeToastProvider instituteCode={instituteCode} />
          {/* The native app shows its own reward, so not inside its WebViews. */}
          {loginRewardExp > 0 && nativeFeature === false && (
            <LoginRewardModal
              userId={userId}
              streakCurrent={streakCurrent}
              expEarned={loginRewardExp}
              totalExp={exp}
              instituteCode={instituteCode}
              accent={theme.colors.primary}
            />
          )}
          {nativeFeature === false && <FloatingStudyTimer />}
        </>
      )}

      {/* ICS companion + assistant; ITE admins have no chatbot; all other institutes/roles keep the CdM Assistant widget. */}
      {nativeFeature === false && (hasCompanion ? <CompanionRoot /> : showChatbotWidget ? <ChatbotWidget theme={theme} draggableConfig={iteChatbotDraggableConfig} /> : null)}
    </div>
  );

  const wrappedContent = isEligibleForFocusMode ? (
    <FocusModeProvider>{layoutContent}</FocusModeProvider>
  ) : (
    layoutContent
  );

  const withNotes = canUseQuickNotes ? <NotesProvider key={userId} userId={userId}>{wrappedContent}</NotesProvider> : wrappedContent;

  return (
    <ThemeProvider>
      <ChatbotProvider userName={userName} userRole={userRole}>
        {hasCompanion && userId
          ? <CompanionProvider key={userId} institute={instituteCode.toLowerCase()} userId={userId} userName={userName}>{withNotes}</CompanionProvider>
          : withNotes}
      </ChatbotProvider>
    </ThemeProvider>
  );
}
