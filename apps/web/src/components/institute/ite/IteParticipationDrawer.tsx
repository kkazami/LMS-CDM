"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronLeft, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import {
  canShowIteParticipationDrawer,
  countAtRiskParticipationCourses,
} from "@/lib/ite-participation-drawer";
import {
  StudentParticipationContent,
  type CourseParticipation,
} from "@/components/institute/ite/StudentParticipationCard";

const DRAWER_ID = "ite-participation-drawer";
const DRAWER_TITLE_ID = "ite-participation-drawer-title";

interface IteParticipationDrawerProps {
  theme: InstituteTheme;
  instituteCode: string;
  userRole?: string;
}

export default function IteParticipationDrawer({
  theme,
  instituteCode,
  userRole = "STUDENT",
}: IteParticipationDrawerProps) {
  const isAllowed = canShowIteParticipationDrawer(instituteCode, userRole);

  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [courses, setCourses] = useState<CourseParticipation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const drawerRef = useRef<HTMLDivElement>(null);
  const tabButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isAllowed) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/ite/students/my-participation", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (!cancelled) {
          setCourses(data.courses ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load participation data.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAllowed]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Focus trap + Escape key handling while open
  useDialogA11y(isOpen, handleClose, drawerRef, { autoFocus: true });

  // Always return focus to the docked tab when the drawer closes
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      requestAnimationFrame(() => tabButtonRef.current?.focus());
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (!isAllowed || !mounted) {
    return null;
  }

  const atRiskCount = countAtRiskParticipationCourses(courses);
  const badgeLabel = atRiskCount > 9 ? "9+" : String(atRiskCount);
  const triggerAriaLabel =
    atRiskCount > 0
      ? `My Participation (${atRiskCount} ${atRiskCount === 1 ? "course needs" : "courses need"} attention)`
      : "My Participation";

  return createPortal(
    <>
      {/* Collapsed / toggle tab docked flush to the viewport right edge (below chatbot bubble z-60 & panel z-70) */}
      <button
        ref={tabButtonRef}
        type="button"
        id="ite-participation-drawer-tab"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={DRAWER_ID}
        aria-label={triggerAriaLabel}
        className="fixed right-0 top-[54%] -translate-y-1/2 z-[55] flex flex-col items-center justify-center gap-1.5 rounded-l-2xl pl-2.5 pr-[calc(0.625rem+env(safe-area-inset-right,0px))] py-3 text-white shadow-lg border border-r-0 border-white/20 dark:border-white/15 cursor-pointer hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 transition-[filter,transform] duration-200 motion-reduce:transition-none"
        style={{ backgroundColor: theme.colors.primary }}
      >
        <div className="relative flex items-center justify-center">
          <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
          {atRiskCount > 0 && (
            <span
              className="absolute -top-2 -left-2.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-none text-slate-950 ring-2 ring-white dark:ring-[#161B27]"
              aria-hidden="true"
            >
              {badgeLabel}
            </span>
          )}
        </div>
        <ChevronLeft
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
            isOpen ? "rotate-180" : "rotate-0"
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Soft backdrop covering the entire viewport */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`fixed inset-0 z-[54] bg-slate-950/35 backdrop-blur-[1px] transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Clipped viewport shell prevents any horizontal scrollbar while the drawer slides off-screen */}
      <div className="fixed inset-0 z-[55] overflow-hidden pointer-events-none">
        {/* Slide-over drawer (flush with viewport right edge, full height on all viewports) */}
        <div
          id={DRAWER_ID}
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={DRAWER_TITLE_ID}
          aria-hidden={!isOpen}
          tabIndex={-1}
          className={`fixed inset-y-0 right-0 flex h-dvh w-[min(92vw,400px)] sm:w-[400px] flex-col bg-white dark:bg-[#161B27] border-l border-slate-200 dark:border-white/10 shadow-2xl pr-[env(safe-area-inset-right,0px)] transition-[transform,visibility] duration-300 ease-out motion-reduce:transition-none ${
            isOpen
              ? "translate-x-0 visible pointer-events-auto"
              : "translate-x-full invisible pointer-events-none"
          }`}
        >
          {/* Drawer header */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${theme.colors.primary}1A` }}
              >
                <Activity className="h-4 w-4" style={{ color: theme.colors.primary }} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id={DRAWER_TITLE_ID}
                  className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                >
                  My Participation
                </h2>
                {atRiskCount > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    {atRiskCount} {atRiskCount === 1 ? "course needs" : "courses need"} attention
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close My Participation drawer"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Drawer body (shares the exact same fetch and content as StudentParticipationCard) */}
          <div className="flex-1 overflow-y-auto p-5">
            <StudentParticipationContent
              theme={theme}
              instituteCode={instituteCode}
              courses={courses}
              loading={loading}
              error={error}
              emptyMessage="No course participation data yet."
            />
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}
