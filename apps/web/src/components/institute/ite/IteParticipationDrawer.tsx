"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronDown, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import {
  canShowIteParticipationDrawer,
  computeBoardMaxHeightPx,
  computeRibbonTopOffset,
  countAtRiskParticipationCourses,
  DEFAULT_HEADER_HEIGHT_DESKTOP_PX,
} from "@/lib/ite-participation-drawer";
import {
  StudentParticipationContent,
  type CourseParticipation,
} from "@/components/institute/ite/StudentParticipationCard";

const BOARD_ID = "ite-participation-drawer";
const BOARD_TITLE_ID = "ite-participation-drawer-title";
const HANGER_RINGS = [0, 1, 2, 3, 4, 5, 6] as const;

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
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT_DESKTOP_PX);
  const [boardMaxHeight, setBoardMaxHeight] = useState(520);

  const boardRef = useRef<HTMLDivElement>(null);
  const ribbonButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Measure the real sticky Topbar header height and re-measure on resize
  useEffect(() => {
    if (!mounted || !isAllowed) return;

    const headerEl =
      document.querySelector<HTMLElement>(".lms-shell header") ??
      document.querySelector<HTMLElement>("header");

    const syncGeometry = () => {
      const measuredBottom = headerEl ? headerEl.getBoundingClientRect().bottom : null;
      const top = computeRibbonTopOffset(measuredBottom, window.innerWidth);
      setHeaderHeight(top);
      setBoardMaxHeight(
        computeBoardMaxHeightPx(top, window.innerHeight, window.innerWidth < 1024)
      );
    };

    syncGeometry();
    window.addEventListener("resize", syncGeometry);

    let observer: ResizeObserver | null = null;
    if (headerEl && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncGeometry);
      observer.observe(headerEl);
    }

    return () => {
      window.removeEventListener("resize", syncGeometry);
      observer?.disconnect();
    };
  }, [mounted, isAllowed]);

  // Single fetch shared between ribbon badge and slide-down board content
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
  useDialogA11y(isOpen, handleClose, boardRef, { autoFocus: true });

  // Always return focus to the hanging ribbon when the board closes
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      requestAnimationFrame(() => ribbonButtonRef.current?.focus());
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
      {/* Light click-outside catcher when open (z-44: stays below Topbar z-50 and Chatbot z-60/70) */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={handleClose}
          className="fixed inset-0 z-[44] bg-slate-950/[0.04] transition-opacity duration-200 motion-reduce:transition-none"
        />
      )}

      {/* Hanging bookmark ribbon tucked flush under the Topbar header, inset from the right edge (z-46 < Topbar z-50) */}
      <button
        ref={ribbonButtonRef}
        type="button"
        id="ite-participation-drawer-tab"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={BOARD_ID}
        aria-label={triggerAriaLabel}
        style={{ top: `${headerHeight}px` }}
        className="group fixed right-[calc(16px+env(safe-area-inset-right,0px))] sm:right-[calc(24px+env(safe-area-inset-right,0px))] z-[46] flex min-h-[48px] min-w-[44px] flex-col items-center justify-start pt-2 pb-3.5 px-2.5 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F1219] transition-transform duration-200 ease-out hover:translate-y-[3px] focus-visible:translate-y-[3px] motion-reduce:transition-none motion-reduce:transform-none"
      >
        {/* Notched swallowtail bookmark background */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-md transition-[filter] duration-200 group-hover:brightness-110 motion-reduce:transition-none"
          style={{
            backgroundColor: theme.colors.primary,
            clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 9px), 0 100%)",
          }}
        />
        {/* Subtle inner vertical stitch detail */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[3px] top-0 bottom-[6px] border-x border-white/25"
        />

        {/* Ribbon icon + chevron */}
        <span className="relative z-10 flex flex-col items-center gap-0.5">
          <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
          <ChevronDown
            className={`h-3 w-3 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
              isOpen ? "rotate-180" : "rotate-0"
            }`}
            aria-hidden="true"
          />
        </span>

        {/* At-risk count badge (same HIGH || MEDIUM condition; hidden at 0) */}
        {atRiskCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -left-1.5 top-1.5 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-none text-slate-950 ring-2 ring-white dark:ring-[#161B27] shadow-xs"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {/* Slide-down whiteboard / flip-chart panel attached beneath the ribbon (z-45 < Topbar z-50 & Chatbot z-60/70) */}
      <div
        id={BOARD_ID}
        ref={boardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={BOARD_TITLE_ID}
        aria-hidden={!isOpen}
        tabIndex={-1}
        style={{
          top: `${headerHeight + 46}px`,
          maxHeight: `${boardMaxHeight}px`,
        }}
        className={`fixed right-[calc(16px+env(safe-area-inset-right,0px))] sm:right-[calc(24px+env(safe-area-inset-right,0px))] z-[45] flex w-[min(92vw,400px)] max-w-[calc(100vw-32px)] flex-col rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#161B27] shadow-[0_14px_36px_rgba(15,23,36,0.16)] dark:shadow-[0_16px_42px_rgba(2,6,23,0.6)] origin-top transition-[transform,opacity,visibility] duration-300 ease-out motion-reduce:transition-none ${
          isOpen
            ? "translate-y-0 scale-y-100 opacity-100 visible pointer-events-auto"
            : "-translate-y-3 scale-y-95 opacity-0 invisible pointer-events-none"
        }`}
      >
        {/* Top-edge flip-chart / binder ring detail (ITE-only styling) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 inset-x-7 flex items-center justify-between"
        >
          {HANGER_RINGS.map((idx) => (
            <span key={idx} className="relative flex flex-col items-center">
              <span
                className="h-3.5 w-2 rounded-full border-[1.75px] bg-transparent shadow-xs"
                style={{ borderColor: theme.colors.primary }}
              />
              <span className="-mt-1 h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600 ring-1 ring-slate-200 dark:ring-white/15" />
            </span>
          ))}
        </div>

        {/* Pinned board header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-white/10 shrink-0 rounded-t-2xl bg-slate-50/70 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${theme.colors.primary}1A` }}
            >
              <Activity className="h-4 w-4" style={{ color: theme.colors.primary }} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id={BOARD_TITLE_ID}
                className="text-sm font-semibold text-slate-900 dark:text-white truncate"
              >
                My Participation
              </h2>
              {atRiskCount > 0 && (
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                  {atRiskCount} {atRiskCount === 1 ? "course needs" : "courses need"} attention
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close My Participation board"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable board body (reuses the single fetch and StudentParticipationContent) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5">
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
    </>,
    document.body
  );
}
