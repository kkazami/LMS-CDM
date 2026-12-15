"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Network,
  BookOpen,
  ClipboardCheck,
  Megaphone,
  ListTodo,
  Trophy,
  PanelLeftClose,
  PanelLeftOpen,
  GraduationCap,
  BarChart2,
  Users,
  FileText,
  ShieldCheck,
  HardDrive,
  Library,
  Archive,
  CalendarDays,
  FlaskConical,
  Code2,
  ChevronDown,
  MessageSquareQuote,
  NotebookPen,
  Video,
  Film,
  X,
  LifeBuoy,
  MessageCircleWarning,
  FileSpreadsheet,
  Briefcase,
  Cpu,
  Music,
  SlidersHorizontal,
} from "lucide-react";
import FlashcardIcon from "@/components/icons/FlashcardIcon";
import type { InstituteTheme } from "@/lib/theme";
import type { IteSidebarProgramTool } from "@/lib/ite-programs/features";
import {
  canIbeProgramAccessFeature,
  type IbeStudentProgramCode,
} from "@/lib/ibe-programs/features";
import { getNavigationPath } from "@/lib/navigation-path";
import { ohmwardDestination } from "@/features/interactive-activities/ohmward/domain/eligibility";
import { shouldShowLectureVideosInNav } from "@/lib/ite-admin-nav";
import { shouldUseIteGroupedSidebar } from "@/lib/ite-sidebar";
import IteSidebarNav from "@/components/institute/ite/IteSidebarNav";


import type { ComponentType } from "react";

interface NavLink {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

const sidebarSections = [
  "Overview",
  "Classes",
  "Study tools",
  "Teaching tools",
  "Management",
  "System",
  "Community",
  "Program tools",
  "Help",
] as const;

type SidebarLink = NavLink & {
  section: (typeof sidebarSections)[number];
  key?: string;
};

export interface EnrolledCourseSummary {
  id: string;
  title: string;
  code: string;
}

interface SidebarProps {
  instituteCode: string;
  /** Logged-in session user's own institute code (`session.user.institute.code`), never the URL segment. */
  userInstituteCode?: string;
  /** Logged-in user id for scoping ITE sidebar section persistence. */
  userId?: string;
  theme: InstituteTheme;
  userRole: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileDrawer?: boolean;
  onCloseMobileDrawer?: () => void;
  /** When true, renders the "Interactive Labs" nav entry. Must be completely absent from DOM when false. */
  isEligibleForActivities?: boolean;
  isEligibleForOhmward?: boolean;
  /** When true, renders the "Knowledge Exchange" nav entry. Must be completely absent from DOM when false. */
  isEligibleForKnowledgeExchange?: boolean;
  /** When true, renders the "Practicum" nav entry (ITE students and instructors only). */
  isEligibleForPracticum?: boolean;
  /** When true, renders the "Meetings" nav entry (ITE students and instructors only). */
  isEligibleForMeetings?: boolean;
  /** Available program-specific tools for the ITE student ("Program tools" group). */
  iteProgramTools?: IteSidebarProgramTool[];
  /** Resolved IBE student program code ("BSBA HRM" | "BS ENTREP" | null) for program-scoped sidebar links. */
  ibeProgramCode?: IbeStudentProgramCode | null;
  /** Enrolled courses for the student to render under the "My Courses" accordion. */
  enrolledCourses?: EnrolledCourseSummary[];
}

/** Sidebar link ID for "My Courses" — used to detect the accordion item. */
const MY_COURSES_KEY = "my-courses";

function getProgramToolIcon(toolId: string): ComponentType<{ className?: string }> {
  switch (toolId) {
    case "ict-lab":
      return Cpu;
    case "nursery-songs-youtube-categories":
    case "nursery-song-library":
      return Music;
    case "matatag-curriculum-guide":
      return BookOpen;
    case "interactive-educational-charts":
    case "visual-kit":
      return FlaskConical;
    case "lesson-plan-builder":
      return BookOpen;
    case "financial-statements":
      return FileSpreadsheet;
    case "mock-interview":
      return Briefcase;
    case "wordwise":
      return BookOpen;
    case "business-plan":
      return NotebookPen;
    case "learning-hub":
      return Library;
    case "hall-of-fame":
      return GraduationCap;
    default:
      return BookOpen;
  }
}

export const getStudentLinks = (code: string): SidebarLink[] => [
  { label: "Dashboard", section: "Overview", href: `/${code}/students`, icon: LayoutDashboard },
  { label: "My Courses", section: "Classes", href: `/${code}/courses`, icon: BookOpen, key: MY_COURSES_KEY },
  { label: "Learning Materials", section: "Classes", href: `/${code}/learning-materials`, icon: Library },
  { label: "Announcements", section: "Community", href: `/${code}/announcements`, icon: Megaphone },
  { label: "Grades", section: "Classes", href: `/${code}/grades`, icon: GraduationCap },
  { label: "Tasks & Calendar", section: "Classes", href: `/${code}/tasks`, icon: ListTodo },
  { label: "Flashcards", section: "Study tools", href: `/${code}/flashcards`, icon: FlashcardIcon },
  { label: "Leaderboards", section: "Community", href: `/${code}/leaderboards`, icon: Trophy },
];

/**
 * Shared ITE student navigation destinations for Sidebar and FocusFloatingBar.
 */
export function getIteStudentNavLinks(
  code: string,
  options?: {
    isEligibleForPracticum?: boolean;
    isEligibleForMeetings?: boolean;
    isEligibleForLectureVideos?: boolean;
    iteProgramTools?: IteSidebarProgramTool[];
  }
): NavLink[] {
  const base = getStudentLinks(code).map(({ key, section, ...item }) => item);
  const isIte = code.toLowerCase() === "ite";
  const includeMeetings = options?.isEligibleForMeetings ?? isIte;
  const includePracticum = options?.isEligibleForPracticum ?? true;
  const includeLectureVideos = options?.isEligibleForLectureVideos ?? isIte;
  const list = [...base];
  if (includeMeetings) {
    list.push({ label: "Meetings", href: `/${code}/meetings`, icon: Video });
  }
  if (includePracticum) {
    list.push({ label: "Practicum", href: `/${code}/practicum`, icon: NotebookPen });
  }
  if (includeLectureVideos) {
    list.push({ label: "Lecture Videos", href: `/${code}/lecture-videos`, icon: Film });
  }
  if (isIte && options?.iteProgramTools?.length) {
    for (const tool of options.iteProgramTools) {
      list.push({
        label: tool.title,
        href: tool.href,
        icon: getProgramToolIcon(tool.id),
      });
    }
  }
  return list;
}

const getProfessorLinks = (code: string): SidebarLink[] => [
  { label: "Dashboard", section: "Overview", href: `/${code}/teachers`, icon: LayoutDashboard },
  { label: "My Classes", section: "Classes", href: `/${code}/courses`, icon: BookOpen, key: MY_COURSES_KEY },
  { label: "Gradebooks", section: "Classes", href: `/${code}/gradebooks`, icon: FileSpreadsheet },
  { label: "Archived Classes", section: "Classes", href: `/${code}/courses/archived`, icon: Archive },
  { label: "Calendar", section: "Classes", href: `/${code}/tasks`, icon: CalendarDays },
  ...(code === "ics" ? [{ label: "Organizational Chart", section: "Teaching tools" as const, href: `/${code}/organization`, icon: Network }] : []),
  ...(code.toLowerCase() === "ibe"
    ? [{ label: "Consultation Management", section: "Classes" as const, href: `/${code}/consultation-management`, icon: CalendarDays }]
    : []),

  { label: "Student Analytics", section: "Teaching tools", href: `/${code}/analytics`, icon: BarChart2 },
  { label: "Manage Leaderboard", section: "Teaching tools", href: `/${code}/manage-leaderboard`, icon: Trophy },
];

const getAdminLinks = (code: string): SidebarLink[] => [
  { label: "Dashboard", section: "Overview", href: `/${code}/admin`, icon: LayoutDashboard },
  { label: "Course Management", section: "Management", href: `/${code}/admin/courses`, icon: Library },
  { label: "Account Management", section: "Management", href: `/${code}/accounts`, icon: Users },
  ...(code === "ics" ? [{ label: "Faculty & Program Heads", section: "Management" as const, href: `/${code}/admin/faculty`, icon: Network }] : []),
  { label: "Reports", section: "System", href: `/${code}/reports`, icon: BarChart2 },
  { label: "Audit Logs", section: "System", href: `/${code}/logs`, icon: FileText },
  { label: "Security Tools", section: "System", href: `/${code}/security`, icon: ShieldCheck },
  { label: "Database Management", section: "System", href: `/${code}/admin/database`, icon: HardDrive },
  { label: "System Settings", section: "System", href: `/${code}/admin/settings`, icon: SlidersHorizontal },
  { label: "Support Tickets", section: "Help", href: `/${code}/admin/support-tickets`, icon: LifeBuoy },
];

function getLinks(instituteCode: string, role: string): SidebarLink[] {
  const r = role.toUpperCase();
  if (r === "PROFESSOR" || r === "TEACHER") return getProfessorLinks(instituteCode);
  if (r === "ADMIN") return getAdminLinks(instituteCode);
  return getStudentLinks(instituteCode);
}

export default function Sidebar({
  instituteCode,
  userInstituteCode,
  userId,
  theme,
  userRole,
  isCollapsed,
  onToggleCollapse,
  isMobileDrawer = false,
  onCloseMobileDrawer,
  isEligibleForActivities,
  isEligibleForOhmward,
  isEligibleForKnowledgeExchange,
  isEligibleForPracticum,
  isEligibleForMeetings,
  iteProgramTools,
  ibeProgramCode,
  enrolledCourses,
}: SidebarProps) {
  const pathname = getNavigationPath(usePathname(), instituteCode);
  const [isMyCoursesOpen, setIsMyCoursesOpen] = useState(false);

  const isStudent = userRole.toUpperCase() === "STUDENT";
  const isProfessor = userRole.toUpperCase() === "PROFESSOR" || userRole.toUpperCase() === "TEACHER";
  const isAdmin = userRole.toUpperCase() === "ADMIN";
  const isIcs = instituteCode.toLowerCase() === "ics";
  const isIte = instituteCode.toLowerCase() === "ite";

  // Build link list identically on both server and client (avoids hydration mismatch)
  let links = getLinks(instituteCode, userRole);
  const ohmwardHref = isEligibleForOhmward && ohmwardDestination(instituteCode, userRole);
  if (ohmwardHref) links = [...links, { label: "Ohmward", section: isProfessor ? "Teaching tools" : "Study tools", href: ohmwardHref, icon: FlaskConical }];

  if (isEligibleForActivities) {
    if (isProfessor) {
      links = [
        ...links,
        { label: "CodeLab", section: "Teaching tools", href: `/${instituteCode}/activities/codelab/instructor`, icon: Code2 },
      ];
    } else if (isStudent) {
      links = [
        ...links,
        { label: "CodeLab", section: "Study tools", href: `/${instituteCode}/activities/codelab`, icon: Code2 },
      ];
    }
  }

  const meetingsEligible =
    (isEligibleForMeetings ?? isIte) && (isStudent || isProfessor);
  if (meetingsEligible) {
    links = [...links, { label: "Meetings", section: "Classes", href: `/${instituteCode}/meetings`, icon: Video }];
  }

  if (isEligibleForPracticum && (isStudent || isProfessor)) {
    links = [...links, { label: "Practicum", section: "Classes", href: `/${instituteCode}/practicum`, icon: NotebookPen }];
  }

  if (
    shouldShowLectureVideosInNav({
      sessionInstituteCode: userInstituteCode ?? instituteCode,
      routeInstituteCode: instituteCode,
      userRole,
    })
  ) {
    links = [
      ...links,
      { label: "Lecture Videos", section: isAdmin ? "Management" : "Classes", href: `/${instituteCode}/lecture-videos`, icon: Film },
    ];
  }

  if (isEligibleForKnowledgeExchange) {
    links = [
      ...links,
      {
        label: "Knowledge Exchange",
        section: "Community",
        href: `/${instituteCode}/knowledge-exchange`,
        icon: MessageSquareQuote,
      },
    ];
  }

  if (isStudent && instituteCode.toLowerCase() === "ibe") {
    links = [
      ...links,
      {
        label: "Consultation & Scheduling",
        section: "Classes",
        href: `/${instituteCode}/consultation`,
        icon: CalendarDays,
      },
    ];
  }

  const iteVisibleProgramTools =
    isStudent && isIte && iteProgramTools && iteProgramTools.length > 0
      ? iteProgramTools.map((tool) => ({
          id: tool.id,
          label: tool.title,
          href: tool.href,
          icon: getProgramToolIcon(tool.id),
        }))
      : [];

  const ibeVisibleProgramTools =
    isStudent && instituteCode.toLowerCase() === "ibe"
      ? [
          ...(canIbeProgramAccessFeature(ibeProgramCode, "mock-interview")
            ? [
                {
                  id: "mock-interview",
                  label: "Mock Interview",
                  href: `/${instituteCode}/mock-interview`,
                  icon: Briefcase,
                },
              ]
            : []),
          ...(canIbeProgramAccessFeature(ibeProgramCode, "wordwise")
            ? [
                {
                  id: "wordwise",
                  label: "IBE WordWise",
                  href: `/${instituteCode}/wordwise`,
                  icon: BookOpen,
                },
              ]
            : []),
          ...(canIbeProgramAccessFeature(ibeProgramCode, "financial-statements")
            ? [
                {
                  id: "financial-statements",
                  label: "Financial Statement Generator",
                  href: `/${instituteCode}/financial-statements`,
                  icon: FileSpreadsheet,
                },
              ]
            : []),
          ...(canIbeProgramAccessFeature(ibeProgramCode, "business-plan")
            ? [
                {
                  id: "business-plan",
                  label: "Business Plan Guide",
                  href: `/${instituteCode}/business-plan`,
                  icon: NotebookPen,
                },
              ]
            : []),
          ...(canIbeProgramAccessFeature(ibeProgramCode, "hall-of-fame")
            ? [
                {
                  id: "hall-of-fame",
                  label: "Hall of Fame",
                  href: `/${instituteCode}/hall-of-fame`,
                  icon: GraduationCap,
                },
              ]
            : []),
          ...(canIbeProgramAccessFeature(ibeProgramCode, "learning-hub")
            ? [
                {
                  id: "learning-hub",
                  label: "IBE Learning Hub",
                  href: `/${instituteCode}/learning-hub`,
                  icon: Library,
                },
              ]
            : []),
        ]
      : [];

  const visibleProgramTools =
    iteVisibleProgramTools.length > 0
      ? iteVisibleProgramTools
      : ibeVisibleProgramTools;

  const programToolLinks = visibleProgramTools.map((tool): SidebarLink => ({ ...tool, section: "Program tools" }));
  if (isIcs) {
    links = [
      ...links,
      { label: "Report a problem", section: "Help", href: `/${instituteCode}/report-a-problem`, icon: MessageCircleWarning },
      { label: "Help center", section: "Help", href: `/${instituteCode}/help`, icon: LifeBuoy },
    ];
  }

  // Find the active link by getting the longest href that matches the current pathname
  const activeLink = [...links, ...programToolLinks]
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (link) => pathname === link.href || pathname.startsWith(link.href + "/") || (
        isProfessor && link.href === `/${instituteCode}/activities/codelab/instructor` &&
        pathname.startsWith(`/${instituteCode}/activities/codelab/`)
      )
    );

  const handleMyCoursesToggle = () => {
    if (isCollapsed) {
      onToggleCollapse?.();
      setIsMyCoursesOpen(true);
      return;
    }
    setIsMyCoursesOpen((prev) => !prev);
  };

  const handleMyCoursesKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleMyCoursesToggle();
    }
  };

  const handleLinkClick = () => {
    if (isMobileDrawer && onCloseMobileDrawer) {
      onCloseMobileDrawer();
    }
  };

  function renderLink(item: SidebarLink) {
    const Icon = item.icon;
    const active = activeLink?.href === item.href;

    // Render "My Courses" as an accordion for students and professors
    if ((isStudent || isProfessor) && item.key === MY_COURSES_KEY) {
      const isSubActive =
        (pathname === `/${instituteCode}/courses` ||
          pathname.startsWith(`/${instituteCode}/courses/`)) &&
        !pathname.startsWith(`/${instituteCode}/courses/archived`);

      return (
        <div key={item.href} id="sidebar-my-courses-accordion">
          {/* Accordion header */}
          <div
            role="button"
            tabIndex={0}
            id="sidebar-my-courses-toggle"
            aria-expanded={!isCollapsed && isMyCoursesOpen}
          aria-controls={!isCollapsed ? "sidebar-my-courses-links" : undefined}
          title={isCollapsed || item.section === "Program tools" ? item.label : undefined}
            onClick={handleMyCoursesToggle}
            onKeyDown={handleMyCoursesKeyDown}
            className={`group flex items-center gap-2 px-3 py-2.5 text-sm font-medium transition-all cursor-pointer select-none ${
              isSubActive && !isMyCoursesOpen
                ? "border-l-[3px] font-semibold rounded-r-xl rounded-l-none"
                : "border-l-[3px] border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8] rounded-xl"
            }`}
            style={
              isSubActive && !isMyCoursesOpen
                ? {
                    borderColor: theme.colors.primary,
                    backgroundColor: `${theme.colors.primary}1A`,
                    color: "var(--institute-ink)",
                  }
                : undefined
            }
          >
            <Icon className="h-5 w-5 shrink-0 group-hover:scale-105 transition-transform duration-150" />
            <span
              className={`min-w-0 truncate transition-all duration-300 flex-1 min-w-0 ${
                isCollapsed ? "w-0 opacity-0" : "opacity-100"
              }`}
            >
              {item.label}
            </span>
            {!isCollapsed && (
              <span className="shrink-0">
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 text-slate-400 dark:text-[#555C72] ${
                    isMyCoursesOpen ? "rotate-0" : "-rotate-90"
                  }`}
                />
              </span>
            )}
          </div>

          {/* Accordion content */}
          {!isCollapsed && (
            <div
              id="sidebar-my-courses-links"
            inert={!isMyCoursesOpen}
            className="overflow-hidden transition-all duration-300 ease-in-out"
              style={{
                maxHeight: isMyCoursesOpen ? `${((enrolledCourses?.length ?? 0) + 2) * 44}px` : "0px",
                opacity: isMyCoursesOpen ? 1 : 0,
              }}
            >
              <div className="flex flex-col gap-0.5 mt-1">
                {/* To-do sub-link (Students only) */}
                {isStudent && (
                  <Link
                    id="sidebar-my-courses-todo"
                    href={`/${instituteCode}/assignments`}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-2 rounded-xl pl-8 pr-3 py-2 text-xs font-medium transition-colors ${
                      pathname === `/${instituteCode}/assignments` ||
                      pathname.startsWith(`/${instituteCode}/assignments/`)
                        ? "font-semibold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8]"
                    }`}
                    style={
                      pathname === `/${instituteCode}/assignments` ||
                      pathname.startsWith(`/${instituteCode}/assignments/`)
                        ? {
                            backgroundColor: `${theme.colors.primary}1A`,
                            color: "var(--institute-ink)",
                          }
                        : undefined
                    }
                  >
                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                    <span className="truncate">To-do</span>
                  </Link>
                )}

                {/* Enrolled course sub-links */}
                {enrolledCourses?.map((course) => {
                  const courseHref = `/${instituteCode}/courses/${course.id}`;
                  const isCourseActive =
                    pathname === courseHref || pathname.startsWith(courseHref + "/");

                  return (
                    <Link
                      key={course.id}
                      id={`sidebar-course-${course.id}`}
                      href={courseHref}
                      onClick={handleLinkClick}
                      className={`flex items-center gap-2 rounded-xl pl-8 pr-3 py-2 text-xs font-medium transition-colors ${
                        isCourseActive
                          ? "font-semibold"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8]"
                      }`}
                      style={
                        isCourseActive
                          ? {
                              backgroundColor: `${theme.colors.primary}1A`,
                              color: "var(--institute-ink)",
                            }
                          : undefined
                      }
                    >
                      <BookOpen className="h-4 w-4 shrink-0" />
                      <span className="truncate">{course.code}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Regular flat nav link
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={handleLinkClick}
        aria-current={active ? "page" : undefined}
        title={isCollapsed || item.section === "Program tools" ? item.label : undefined}
        className={`group flex items-center gap-2 px-3 py-2.5 text-sm font-medium transition-all ${
          active
            ? "border-l-[3px] font-semibold rounded-r-xl rounded-l-none"
            : "border-l-[3px] border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8] rounded-xl"
        }`}
        style={
          active
            ? {
                borderColor: theme.colors.primary,
                backgroundColor: `${theme.colors.primary}1A`,
                color: "var(--institute-ink)",
              }
            : undefined
        }
      >
        <Icon className="h-5 w-5 shrink-0 group-hover:scale-105 transition-transform duration-150" />
        <span
          className={`${isIcs ? "min-w-0 truncate" : "overflow-hidden whitespace-nowrap"} ${item.section === "Program tools" ? "text-ellipsis" : ""} transition-all duration-300 ${
            isCollapsed ? "w-0 opacity-0" : "opacity-100"
          }`}
        >
          {item.label}
        </span>
      </Link>
    );
  }

  return (
    <aside
      className={`dashboard-sidebar scroll-pt-16 ${
        isMobileDrawer
          ? "flex h-full w-full shrink-0 border-r flex-col overflow-y-auto overflow-x-hidden bg-white dark:bg-[#12151E] border-slate-200/80 dark:border-white/5 shadow-2xl"
          : `hidden h-dvh border-r flex-col lg:fixed lg:top-0 lg:bottom-0 lg:left-0 lg:z-30 lg:flex transition-all duration-300 ease-in-out overflow-y-auto overflow-x-hidden bg-white dark:bg-[#12151E] border-slate-200/80 dark:border-white/5 shadow-xs ${
              isCollapsed ? "w-18" : "w-72"
            }`
      }`}
    >
      {/* Header with logo + collapse toggle */}
      <div className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white px-4 dark:border-white/5 dark:bg-[#12151E]">
        <div
          className={`flex items-center gap-2 overflow-hidden transition-all duration-300 flex-1 min-w-0 ${
            !isMobileDrawer && isCollapsed ? "opacity-0 w-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <Link
            href={`/${instituteCode}`}
            onClick={handleLinkClick}
            className="flex items-center gap-2 group"
          >
            <Image src="/brand/lms-mark.svg" alt="" width={30} height={30} className="shrink-0" unoptimized />
            <span
              className="text-lg font-bold text-slate-900 dark:text-[#F0F2F8] tracking-tight whitespace-nowrap transition-colors"
            >
              CdM LMS
            </span>
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0 bg-(--brand-gold)"
            />
          </Link>
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobileDrawer}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8] transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-[#8B92A5] dark:hover:bg-white/5 dark:hover:text-[#F0F2F8] transition-colors cursor-pointer"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        ) : null}
      </div>

      {shouldUseIteGroupedSidebar(userInstituteCode ?? instituteCode) ? (
        <IteSidebarNav
          links={links}
          programToolLinks={programToolLinks}
          userRole={userRole}
          sessionInstituteCode={userInstituteCode ?? instituteCode}
          instituteCode={instituteCode}
          userId={userId}
          pathname={pathname}
          activeHref={activeLink?.href}
          isSidebarCollapsed={Boolean(isCollapsed)}
          renderLink={renderLink}
        />
      ) : (
      <nav aria-label="LMS navigation" className={`flex shrink-0 flex-col p-3 ${isIcs ? "gap-3" : "gap-1"}`}>
        {isIcs ? sidebarSections.map((section) => {
          const items = links.filter((item) => item.section === section);
          if (!items.length) return null;

          return (
            <div
              key={section}
              role="group"
              aria-label={section}
              className="flex flex-col gap-0.5 border-t border-slate-200/80 pt-2 first:border-t-0 first:pt-0 dark:border-white/10"
            >
              {!isCollapsed && (
                <p aria-hidden="true" className="px-3 pb-1 text-xs font-bold tracking-wide text-secondary-theme">{section}</p>
              )}
              {items.map(renderLink)}
            </div>
          );
        }) : (
          <>
            {links.map(renderLink)}
            {programToolLinks.length > 0 && (
              <div role="group" aria-label="Program tools" className="mt-2 flex flex-col gap-1 border-t border-slate-200/80 pt-2 dark:border-white/5">
                {programToolLinks.map(renderLink)}
              </div>
            )}
          </>
        )}
      </nav>
      )}
    </aside>
  );
}
