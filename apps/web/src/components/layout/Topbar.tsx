"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Settings, User, Shield, HelpCircle, LogOut, Sun, Moon, FileText, ArrowLeft, Flag } from "lucide-react";
import { shouldShowIteProfileReportProblem } from "@/lib/ite-admin-nav";
import { PolicyLink } from "@/components/legal/PolicyNavigation";
import { getInstituteName } from "@lms/types";
import type { InstituteTheme } from "@/lib/theme";
import UserAvatar from "@/components/common/UserAvatar";
import NotificationBell from "@/components/layout/NotificationBell";
import SearchModal from "@/components/layout/SearchModal";
import TopbarFocusButton from "@/components/focus/TopbarFocusButton";
import type { IbeStudentProgramCode } from "@/lib/ibe-programs/features";


import { useTheme } from "@/lib/theme-context";
import { triggerNativeHaptic, logoutFromNative } from "@/lib/mobile-bridge";


type TopbarProps = {
  theme: InstituteTheme;
  instituteName: string;
  userName: string;
  userRole: string;
  instituteCode: string;
  /** Logged-in session user's own institute code (`session.user.institute.code`), never the URL segment. */
  userInstituteCode?: string;
  studentNumber?: string | null;
  avatarUrl?: string | null;
  exp?: number;
  isEligibleForActivities?: boolean;
  isEligibleForPracticum?: boolean;
  isEligibleForMeetings?: boolean;
  ibeProgramCode?: IbeStudentProgramCode | null;
  enrolledCourses?: { id: string; title: string; code: string }[];
};

export default function Topbar({
  theme,
  instituteName,
  userName,
  userRole,
  instituteCode,
  userInstituteCode,
  studentNumber,
  avatarUrl,
  exp = 0,
  isEligibleForActivities,
  isEligibleForPracticum,
  isEligibleForMeetings,
  ibeProgramCode,
  enrolledCourses,
}: TopbarProps) {
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const { themeMode, toggleTheme } = useTheme();
  // Shortcut hint: "Ctrl K" by default, "⌘K" on Apple platforms (set after mount to avoid hydration mismatch).
  const [isMac, setIsMac] = useState(false);
  const isIte = (instituteCode || "").toLowerCase() === "ite";
  const resolvedInstituteName = getInstituteName(instituteCode, instituteName);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent));
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        // Esc closes the user menu and hands focus back to its trigger.
        setIsDropdownOpen((open) => {
          if (open) profileButtonRef.current?.focus();
          return false;
        });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close dropdowns whenever route changes
  useEffect(() => {
    setIsDropdownOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  async function handleLogout() {
    try {
      triggerNativeHaptic("light");
      logoutFromNative();

      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = `/login?institute=${instituteCode}&force=true`;
    } catch (error) {
      console.error("Logout failed", error);
      window.location.href = `/login?institute=${instituteCode}&force=true`;
    }
  }

  let dynamicTitle = "Dashboard";

  const titleMap: Record<string, string> = {
    // Student
    students: "Student Dashboard",
    courses: "My Courses",
    announcements: "Announcements",
    assignments: "To-do",
    tasks: "Tasks & Calendar",
    grades: "Grades",
    flashcards: "Flashcards",
    "knowledge-exchange": "Knowledge Exchange",
    organization: "Organizational Chart",
    labs: "Practical Labs",
    practicum: "Practicum",
    "lecture-videos": "Lecture Videos",
    "ict-lab": "ICT Lab",
    meetings: "Meetings",
    leaderboards: "Leaderboards",
    // Professor
    teachers: "Teacher Dashboard",
    classes: "My Classes",
    analytics: "Student Analytics",
    gradebooks: "Gradebooks",
    "create-tasks": "Create Tasks",
    "manage-leaderboard": "Manage Leaderboard",
    // Admin
    admin: "Administrator Dashboard",
    "admin/courses": "Course Management",
    "admin/database": "Database Management",
    "admin/support-tickets": "Support Tickets",
    faculty: "Faculty & Program Heads",
    accounts: "Account Management",
    onboarding: "Students and Classes",
    permissions: "Permission Matrix",
    logs: "Audit Logs",
    backup: "Backup & Recovery",
    security: "Security Tools",
    // Course Management
    "course-management": "Course Management",
    stream: "Stream",
    classwork: "Classwork",
    people: "People",
    // Activities
    codelab: "CodeLab",
    instructor: "CodeLab Analytics",
    // Shared
    settings: "Settings",
    profile: "Profile",
    privacy: "Privacy Settings",
    "learning-materials": "Learning Materials",
    help: "Help & Support",
    "report-a-problem": "Help",
    "academic-operations": "Academic Operations",
    "business-plan": "Business Plan Guide",
    "learning-hub": "Learning Hub",
    "hall-of-fame": "Hall of Fame",
    "mock-interview": "Mock Interview",
    wordwise: "IBE WordWise",
    "financial-statements": "Financial Statements",
    consultation: "Consultation & Scheduling",
    "consultation-management": "Consultation Management",
    arena: "Quiz Arena",
    notifications: "Notifications",
  };

  const routeSegments = pathname.split('/').filter(Boolean);
  const [, section, subsection] = routeSegments;
  const knownSegment = [`${section}/${subsection}`, ...routeSegments.slice(1).reverse()]
    .find((part) => Object.hasOwn(titleMap, part));
  if (knownSegment) dynamicTitle = titleMap[knownSegment];
  const role = userRole.toUpperCase();
  const home = `/${instituteCode}/${role === 'STUDENT' ? 'students' : role === 'SUPER_USER' ? 'academic-operations' : role === 'ADMIN' ? 'admin' : 'teachers'}`;
  const parentFeature = routeSegments.slice(1, -1).find(part => titleMap[part]);
  const backHref = section === 'report-a-problem'
    ? `/${instituteCode}/help`
    : parentFeature ? `/${instituteCode}/${parentFeature}` : home;
  const showBack = pathname !== home;

  if (pathname.endsWith('/activities/codelab/instructor')) {
    dynamicTitle = 'CodeLab';
  }
  if (pathname === '/ics/activities/ohmward' || pathname.startsWith('/ics/activities/ohmward/')) {
    dynamicTitle = 'Ohmward';
  }
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#1A1D27] sm:bg-white/95 sm:dark:bg-[#1A1D27]/95 sm:backdrop-blur-md transition-colors duration-200 min-h-12 sm:min-h-14 flex flex-col justify-center">
      <div className="flex items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-4 lg:px-8 py-1.5 sm:py-3">
        {/* Left Side: Institute Badge + Dynamic Title */}
        <div className="flex flex-1 min-w-0 items-center gap-1.5 sm:gap-2.5">
          {showBack && <Link href={backHref} aria-label="Back to previous section" title="Back" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><ArrowLeft className="h-4 w-4" /></Link>}
          {/* Mobile Institute Badge & Title */}
          <div className="md:hidden flex items-center gap-1.5 min-w-0 flex-1">

              <span
                className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-white shrink-0 shadow-xs flex items-center"
                style={{ backgroundColor: `${theme.colors.primary}18`, color: "var(--institute-ink)" }}
              >
                {instituteCode.toUpperCase()}
              </span>
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-[#F0F2F8] whitespace-normal min-w-0 flex-1" title={dynamicTitle}>
              {dynamicTitle}
            </h1>
          </div>

          {/* Desktop & Tablet Title & Institute Badge / Switcher */}
          <div className="hidden md:flex items-center gap-3 min-w-0 flex-1">

              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/3 shadow-xs">
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: `${theme.colors.primary}18`, color: "var(--institute-ink)" }}
                >
                  {instituteCode.toUpperCase()}
                </span>
                <div className="hidden 2xl:flex flex-col min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 leading-none mb-0.5">
                    Campus
                  </span>
                  <span className="text-xs font-bold text-slate-800 dark:text-[#F0F2F8] truncate max-w-35 lg:max-w-50 leading-tight">
                    {resolvedInstituteName}
                  </span>
                </div>
              </div>

            <div className="h-6 w-px bg-slate-200 dark:bg-white/10 shrink-0" />

            <h1 className="text-sm lg:text-base xl:text-lg font-bold tracking-tight text-slate-900 dark:text-[#F0F2F8] whitespace-normal leading-tight">
              {dynamicTitle}
            </h1>
          </div>
        </div>

        {/* Right Side Controls */}
        <div className="flex flex-none items-center justify-end gap-1 sm:gap-1.5 lg:gap-2.5 shrink-0">
          {/* Search bar Desktop (Wide only on xl+) */}
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setSearchModalOpen(true);
            }}
            className={`topbar-search-trigger hidden w-full max-w-xs xl:max-w-sm 2xl:max-w-md items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-[#3D4460] bg-slate-100/80 dark:bg-[#1E2132] px-3.5 py-2 2xl:flex transition-all text-left cursor-pointer ${
              isIte
                ? "hover:border-blue-500/50 dark:hover:border-blue-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                : ""
            }`}
            style={{
              borderColor: undefined,
              maxWidth: dynamicTitle === 'Ohmward' ? '14rem' : undefined,
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Search className="h-4 w-4 text-slate-400 dark:text-[#8B92A5] shrink-0" />
              <span className="text-sm text-slate-500 dark:text-[#94A3B8] truncate">
                Search courses, notes, or peers...
              </span>
            </div>
            <kbd className="hidden shrink-0 whitespace-nowrap sm:inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-[#8B92A5]">
              {isMac ? "⌘K" : "Ctrl K"}
            </kbd>
          </button>

          {/* Mobile & Tablet Compact Search Button - only on sm+ to keep mobile header clean */}
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setSearchModalOpen(true);
            }}
            className={`topbar-search-trigger flex 2xl:hidden relative rounded-lg sm:rounded-xl border border-slate-200 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#22263A] p-1 sm:p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer shadow-xs active:scale-95 h-8 w-8 sm:h-10 sm:w-10 items-center justify-center shrink-0 ${
              isIte
                ? "hover:border-blue-500/50 dark:hover:border-blue-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                : ""
            }`}
            aria-label="Search"
          >
            <Search className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
          </button>

          {/* Focus Mode trigger button (ITE students only) */}
          <TopbarFocusButton pathname={pathname} />

          {/* Offline indicator (ITE students only) */}


          {/* Light / Dark Mode Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            aria-pressed={themeMode === "dark"}
            className="relative rounded-lg sm:rounded-xl border border-slate-200 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#22263A] p-1 sm:p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer shadow-xs active:scale-95 h-8 w-8 sm:h-10 sm:w-10 flex items-center justify-center shrink-0 touch-manipulation"
            title={`Switch to ${themeMode === "light" ? "Dark" : "Light"} mode`}
          >
            {themeMode === "dark" ? (
              <Sun className="h-3.5 w-3.5 sm:h-5 sm:w-5 text-amber-400 transition-transform duration-300 rotate-0 hover:rotate-45" />
            ) : (
              <Moon className="h-3.5 w-3.5 sm:h-5 sm:w-5 text-slate-600 transition-transform duration-300 -rotate-12 hover:rotate-0" />
            )}
          </button>

          {/* Settings link - visible on 2xl+ screens (always available in user menu) */}
          <Link
            href={`/${instituteCode}/settings`}
            className="hidden 2xl:flex relative rounded-xl border border-slate-200 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#22263A] p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer shadow-xs active:scale-95 h-10 w-10 items-center justify-center shrink-0 touch-manipulation"
            aria-label="Settings"
          >
            <Settings className="h-5 w-5" />
          </Link>

          <NotificationBell theme={theme} />

          {/* User Profile Avatar with Left Separator */}
          <div className="relative pl-1 sm:pl-2 border-l border-slate-200 dark:border-white/10" ref={dropdownRef}>
            <button
              ref={profileButtonRef}
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-1 sm:gap-2.5 rounded-lg sm:rounded-xl border border-slate-200 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#22263A] p-0.5 sm:px-2.5 sm:py-1.5 hover:bg-slate-50 dark:hover:bg-white/5 transition-all cursor-pointer shadow-xs h-8 sm:h-10 shrink-0 touch-manipulation active:scale-95"
              aria-expanded={isDropdownOpen}
              aria-label="Open profile menu"
              aria-haspopup="true"
            >
              {/* Tablet Compact User Info (1024px - 1279px) */}
              <div className="text-right hidden lg:block xl:hidden min-w-0 max-w-25">
                <p className="text-xs font-bold text-slate-900 dark:text-[#F0F2F8] truncate">{userName}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8B92A5] truncate">{userRole === "ADMIN" ? "Administrator" : userRole}</p>
              </div>

              {/* Desktop Full User Info (1280px+) */}
              <div className="text-right hidden xl:block min-w-0 max-w-37.5 2xl:max-w-50">
                <div className="flex items-center justify-end gap-1.5 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-[#F0F2F8] truncate">{userName}</p>
                </div>
                <div className="flex items-center gap-1.5 justify-end">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8B92A5] shrink-0">
                    {userRole === "ADMIN" ? "Administrator" : userRole}
                  </p>
                </div>
              </div>
              <UserAvatar
                name={userName}
                avatarUrl={avatarUrl}
                size="sm"
                color={theme.colors.primary}
                className="h-7 w-7 sm:h-8 sm:w-8 text-xs"
              />
            </button>

            <div
              inert={!isDropdownOpen}
              aria-hidden={!isDropdownOpen}
              className={`absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#22263A] border border-slate-200 dark:border-[rgba(255,255,255,0.1)] py-1.5 shadow-xl transition-all duration-200 origin-top-right ${
                isDropdownOpen
                  ? "opacity-100 scale-100 pointer-events-auto"
                  : "opacity-0 scale-95 pointer-events-none"
              }`}
              style={{ transformOrigin: "top right" }}
            >
              <div className="border-b border-(--border-color) px-4 py-3">
                <p className="text-sm font-semibold text-(--text-primary) wrap-break-word">{userName}</p>
                <p className="mt-1 text-xs text-(--text-secondary)">{userRole === "ADMIN" ? "Administrator" : userRole}</p>
                {studentNumber && <p className="mt-1 text-xs text-(--text-secondary)">Student ID: {studentNumber}</p>}
              </div>
              <Link
                href={`/${instituteCode}/profile`}
                onClick={() => setIsDropdownOpen(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors font-medium"
              >
                <User className="mr-3 h-4 w-4 text-slate-400 dark:text-[#8B92A5]" aria-hidden="true" />
                Profile
              </Link>
              <Link
                href={`/${instituteCode}/settings`}
                onClick={() => setIsDropdownOpen(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors font-medium"
              >
                <Settings className="mr-3 h-4 w-4 text-slate-400 dark:text-[#8B92A5]" aria-hidden="true" />
                Settings
              </Link>
              <Link
                href={`/${instituteCode}/privacy`}
                onClick={() => setIsDropdownOpen(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors font-medium"
              >
                <Shield className="mr-3 h-4 w-4 text-slate-400 dark:text-[#8B92A5]" aria-hidden="true" />
                Privacy Settings
              </Link>
              <PolicyLink href="/terms" onClick={() => setIsDropdownOpen(false)} className="flex items-center px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-[#F0F2F8] dark:hover:bg-white/5">
                <FileText className="mr-3 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                Terms and Conditions
              </PolicyLink>
              <PolicyLink href="/privacy" onClick={() => setIsDropdownOpen(false)} className="flex items-center px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-[#F0F2F8] dark:hover:bg-white/5">
                <Shield className="mr-3 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                Privacy Policy
              </PolicyLink>
              <Link
                href={`/${instituteCode}/help`}
                onClick={() => setIsDropdownOpen(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors font-medium"
              >
                <HelpCircle className="mr-3 h-4 w-4 text-slate-400 dark:text-[#8B92A5]" aria-hidden="true" />
                Help
              </Link>
              {shouldShowIteProfileReportProblem(userInstituteCode ?? instituteCode, userRole) && (
                <Link
                  href={`/${instituteCode}/report-a-problem`}
                  onClick={() => setIsDropdownOpen(false)}
                  className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-[#F0F2F8] hover:bg-slate-50 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2563eb] dark:focus-visible:outline-[#60a5fa] transition-colors font-medium"
                >
                  <Flag className="mr-3 h-4 w-4 text-slate-400 dark:text-[#8B92A5]" aria-hidden="true" />
                  Report a problem
                </Link>
              )}


              <button
                onClick={handleLogout}
                className="flex w-full items-center px-4 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors font-semibold cursor-pointer border-t border-slate-200/60 dark:border-white/5"
              >
                <LogOut className="mr-3 h-4 w-4 text-rose-500" aria-hidden="true" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Global Command / Search Palette Modal */}
      <SearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        instituteCode={instituteCode}
        theme={theme}
        userRole={userRole === "ADMIN" ? "Administrator" : userRole}
        enrolledCourses={enrolledCourses}
        isEligibleForActivities={isEligibleForActivities}
        isEligibleForMeetings={isEligibleForMeetings}
        isEligibleForPracticum={isEligibleForPracticum}
        ibeProgramCode={ibeProgramCode}
      />
    </header>
  );
}
