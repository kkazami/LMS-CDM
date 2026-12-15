"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronDown, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import {
  BOARD_CLOSE_DURATION_MS,
  BOARD_OPEN_DURATION_MS,
  canShowIteParticipationDrawer,
  computeAssemblyTranslateY,
  computeBoardMaxHeightPx,
  computeRibbonTopOffset,
  countAtRiskParticipationCourses,
  DEFAULT_BOARD_HEIGHT_FALLBACK_PX,
  DEFAULT_HEADER_HEIGHT_DESKTOP_PX,
  getNextBoardPhase,
  isBoardHiddenFromAssistiveTech,
  type BoardSlidePhase,
} from "@/lib/ite-participation-drawer";
import {
  StudentParticipationContent,
  type CourseParticipation,
} from "@/components/institute/ite/StudentParticipationCard";
import styles from "./IteParticipationDrawer.module.css";

const BOARD_ID = "ite-participation-drawer";
const BOARD_TITLE_ID = "ite-participation-drawer-title";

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
  const [phase, setPhase] = useState<BoardSlidePhase>("closed");
  const [hasMeasuredBoard, setHasMeasuredBoard] = useState(false);
  const [courses, setCourses] = useState<CourseParticipation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT_DESKTOP_PX);
  const [boardMaxHeight, setBoardMaxHeight] = useState(500);
  const [boardHeight, setBoardHeight] = useState(DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [shouldFadeBadge, setShouldFadeBadge] = useState(false);

  const assemblyRef = useRef<HTMLDivElement>(null);
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const ribbonButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const hasFadedBadgeRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Track tab visibility and prefers-reduced-motion to pause idle float when hidden/reduced
  useEffect(() => {
    if (!mounted || !isAllowed) return;

    setIsTabVisible(document.visibilityState === "visible");
    const onVisibility = () => setIsTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onMotion = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.("change", onMotion);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener?.("change", onMotion);
    };
  }, [mounted, isAllowed]);

  // Measure the real sticky Topbar header height and re-measure on resize or sidebar toggle
  useEffect(() => {
    if (!mounted || !isAllowed) return;

    const headerEl =
      document.querySelector<HTMLElement>(".lms-shell header") ??
      document.querySelector<HTMLElement>("header");
    const workspaceShellEl = document.querySelector<HTMLElement>(".dashboard-workspace-shell");

    const syncHeaderGeometry = () => {
      const measuredBottom = headerEl ? headerEl.getBoundingClientRect().bottom : null;
      const top = computeRibbonTopOffset(measuredBottom, window.innerWidth);
      setHeaderHeight(top);
      setBoardMaxHeight(
        computeBoardMaxHeightPx(top, window.innerHeight, window.innerWidth < 1024)
      );
    };

    syncHeaderGeometry();
    window.addEventListener("resize", syncHeaderGeometry);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncHeaderGeometry);
      if (headerEl) observer.observe(headerEl);
      if (workspaceShellEl) observer.observe(workspaceShellEl);
    }

    return () => {
      window.removeEventListener("resize", syncHeaderGeometry);
      observer?.disconnect();
    };
  }, [mounted, isAllowed]);

  // Measure the board container height with ResizeObserver so closed translateY hides it exactly
  useEffect(() => {
    if (!mounted || !isAllowed) return;
    const el = boardWrapRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) {
        setBoardHeight(Math.ceil(h));
        setHasMeasuredBoard(true);
      }
    };

    measure();
    window.addEventListener("resize", measure);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }

    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [mounted, isAllowed, loading, courses.length]);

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

  const atRiskCount = countAtRiskParticipationCourses(courses);

  // Gentle one-time fade on the badge when at-risk count > 0 on initial load
  useEffect(() => {
    if (!mounted || loading || prefersReducedMotion || !isTabVisible) return;
    if (atRiskCount > 0 && !hasFadedBadgeRef.current) {
      hasFadedBadgeRef.current = true;
      setShouldFadeBadge(true);
      const timer = window.setTimeout(() => setShouldFadeBadge(false), 950);
      return () => window.clearTimeout(timer);
    }
  }, [mounted, loading, atRiskCount, prefersReducedMotion, isTabVisible]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setPhase(getNextBoardPhase(false, prefersReducedMotion));
  }, [prefersReducedMotion]);

  const handleToggle = useCallback(() => {
    setIsOpen((prev) => {
      const next = !prev;
      setPhase(getNextBoardPhase(next, prefersReducedMotion));
      return next;
    });
  }, [prefersReducedMotion]);

  // Fallback timer to settle opening/closing phases (cancelled immediately on rapid re-clicks)
  useEffect(() => {
    if (phase === "opening") {
      const timer = window.setTimeout(() => setPhase("open"), BOARD_OPEN_DURATION_MS + 30);
      return () => window.clearTimeout(timer);
    }
    if (phase === "closing") {
      const timer = window.setTimeout(() => setPhase("closed"), BOARD_CLOSE_DURATION_MS + 30);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  const handleAssemblyTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.target !== assemblyRef.current || event.propertyName !== "transform") {
        return;
      }
      setPhase((curr) => {
        if (curr === "opening") return "open";
        if (curr === "closing") return "closed";
        return curr;
      });
    },
    []
  );

  // Close on clicks outside the unified assembly (no full-screen dim; page underneath stays usable)
  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && assemblyRef.current && !assemblyRef.current.contains(target)) {
        handleClose();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, handleClose]);

  // Focus trap + Escape key handling while open
  useDialogA11y(isOpen, handleClose, boardRef, { autoFocus: true });

  // Return focus to the ribbon when the board closes
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      requestAnimationFrame(() => ribbonButtonRef.current?.focus());
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (!isAllowed || !mounted) {
    return null;
  }

  const badgeLabel = atRiskCount > 9 ? "9+" : String(atRiskCount);
  const ribbonAriaLabel = isOpen
    ? "Close participation tracker"
    : atRiskCount > 0
      ? `Open participation tracker (${atRiskCount} ${atRiskCount === 1 ? "course needs" : "courses need"} attention)`
      : "Open participation tracker";

  const translateY = computeAssemblyTranslateY(isOpen, boardHeight);
  const assemblyMotionClass =
    !hasMeasuredBoard || prefersReducedMotion
      ? styles.assemblyInstant
      : isOpen
        ? styles.assemblyOpening
        : styles.assemblyClosing;

  const enableRibbonFloat = !isOpen && !prefersReducedMotion && isTabVisible;
  const hiddenFromAT = isBoardHiddenFromAssistiveTech(phase);

  return createPortal(
    /* Clip wrapper starts flush at the header bottom edge (z-45 < Topbar z-50 & Chatbot z-60/70).
       overflow: hidden clips the rolled-up board cleanly behind the header while pointer-events-none
       keeps the underlying page completely interactive. */
    <div
      style={{ top: `${headerHeight}px` }}
      className="fixed bottom-0 right-[calc(10px+env(safe-area-inset-right,0px))] sm:right-[calc(18px+env(safe-area-inset-right,0px))] z-[45] overflow-hidden px-1.5 pb-6 pointer-events-none"
    >
      {/* Unified board + bottom-attached pull-tab ribbon moving together via a single GPU translateY */}
      <div
        ref={assemblyRef}
        onTransitionEnd={handleAssemblyTransitionEnd}
        style={{ transform: `translateY(${translateY}px)` }}
        className={`flex flex-col items-end ${styles.assembly} ${assemblyMotionClass}`}
      >
        {/* Flush header-attached board wrapper (stays fully opaque while sliding; no opacity fade) */}
        <div ref={boardWrapRef} className="relative z-10">
          <div
            id={BOARD_ID}
            ref={boardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={BOARD_TITLE_ID}
            aria-hidden={hiddenFromAT}
            inert={hiddenFromAT || undefined}
            tabIndex={-1}
            style={{ maxHeight: `${boardMaxHeight}px` }}
            className={`relative flex w-[min(92vw,400px)] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-t-none rounded-b-2xl border-x border-b border-t-0 border-slate-200/80 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#1A1D27] shadow-[0_14px_28px_-6px_rgba(15,23,42,0.14),0_6px_12px_-4px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_32px_-6px_rgba(2,6,23,0.58),0_8px_14px_-4px_rgba(2,6,23,0.4)] ${
              isOpen
                ? "pointer-events-auto visible"
                : hiddenFromAT
                  ? "pointer-events-none invisible"
                  : "pointer-events-none visible"
            }`}
          >
            {/* Subtle connector strip along the top edge blending the board out of the header border */}
            <div
              aria-hidden="true"
              className="h-[5px] w-full shrink-0 bg-slate-200/75 dark:bg-white/[0.06] border-b border-slate-200/60 dark:border-white/[0.05]"
            />

            {/* Pinned board header */}
            <div className="flex items-center justify-between gap-3 px-5 pt-3.5 pb-3.5 border-b border-slate-200/70 dark:border-[rgba(255,255,255,0.07)] shrink-0 bg-slate-50/60 dark:bg-white/[0.02]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${theme.colors.primary}1A` }}
                >
                  <Activity
                    className="h-4 w-4"
                    style={{ color: theme.colors.primary }}
                    aria-hidden="true"
                  />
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
                aria-label="Close participation tracker"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable board body with extra bottom padding so content clears the bottom pull-tab */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-14">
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

        {/* Pull-tab bookmark ribbon tucked 6px behind the board/header edge so idle float & hover never create a gap */}
        <button
          ref={ribbonButtonRef}
          type="button"
          id="ite-participation-drawer-tab"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-controls={BOARD_ID}
          aria-label={ribbonAriaLabel}
          className={`group relative z-0 -mt-[6px] mr-1.5 flex min-h-[54px] min-w-[44px] flex-col items-center justify-start pt-[14px] pb-3.5 px-2.5 text-white cursor-pointer pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F1219] ${
            styles.ribbon
          } ${enableRibbonFloat ? styles.ribbonFloat : ""} ${
            !isTabVisible ? styles.ribbonPaused : ""
          }`}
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

          {/* Ribbon icon + state-reflecting chevron */}
          <span className="relative z-10 flex flex-col items-center gap-0.5">
            <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
            <ChevronDown
              className={`h-3 w-3 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
                isOpen ? "rotate-180" : "rotate-0"
              }`}
              aria-hidden="true"
            />
          </span>

        {/* At-risk count badge (gentle one-time fade on first load when > 0; hidden at 0) */}
          {atRiskCount > 0 && (
            <span
              aria-hidden="true"
              className={`absolute -left-1.5 top-[10px] z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-none text-slate-950 ring-2 ring-white dark:ring-[#1A1D27] shadow-xs ${
                shouldFadeBadge ? styles.badgeFadeOnce : ""
              }`}
            >
              {badgeLabel}
            </span>
          )}
        </button>
      </div>
    </div>,
    document.body
  );
}
