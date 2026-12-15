"use client";

import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import {
  BOARD_CLOSE_DURATION_MS,
  BOARD_MAX_HEIGHT_CAP_PX,
  BOARD_OPEN_DURATION_MS,
  computeAssemblyTranslateY,
  computeBoardMaxHeightPx,
  computeHangingBoardHorizontalLayout,
  computeRibbonTopOffset,
  DEFAULT_BOARD_HEIGHT_FALLBACK_PX,
  DEFAULT_HEADER_HEIGHT_DESKTOP_PX,
  getNextBoardPhase,
  isBoardHiddenFromAssistiveTech,
  type BoardSlidePhase,
  type HangingBoardHorizontalLayout,
} from "@/lib/ite-participation-drawer";
import styles from "./IteParticipationDrawer.module.css";

export interface IteHangingBoardProps {
  boardId: string;
  ribbonId: string;
  title: string;
  subtitle?: string | null;
  icon: ReactNode;
  openLabel: string;
  closeLabel: string;
  badgeCount?: number;
  badgeReady?: boolean;
  theme: InstituteTheme;
  /** Slot index from the right edge (0 = rightmost, 1 = to its left, etc.) */
  slotIndex?: number;
  boardWidthCapPx?: number;
  maxHeightCapPx?: number;
  maxHeightVhRatio?: number;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** Suppresses returning focus to this ribbon when another hanging board took focus. */
  suppressFocusReturn?: boolean;
  /** Re-measure board height when this value changes (e.g. async content load). */
  contentKey?: string | number;
  /** Attribute marker used to recognize clicks inside any hanging board assembly. */
  children: ReactNode;
}

export default function IteHangingBoard({
  boardId,
  ribbonId,
  title,
  subtitle,
  icon,
  openLabel,
  closeLabel,
  badgeCount = 0,
  badgeReady = true,
  theme,
  slotIndex = 0,
  boardWidthCapPx = 400,
  maxHeightCapPx = BOARD_MAX_HEIGHT_CAP_PX,
  maxHeightVhRatio = 0.7,
  isOpen,
  onToggle,
  onClose,
  suppressFocusReturn = false,
  contentKey,
  children,
}: IteHangingBoardProps) {
  const titleId = `${boardId}-title`;

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<BoardSlidePhase>("closed");
  const [hasMeasuredBoard, setHasMeasuredBoard] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT_DESKTOP_PX - 1);
  const [boardMaxHeight, setBoardMaxHeight] = useState(Math.min(500, maxHeightCapPx));
  const [boardHeight, setBoardHeight] = useState(DEFAULT_BOARD_HEIGHT_FALLBACK_PX);
  const [horizLayout, setHorizLayout] = useState<HangingBoardHorizontalLayout>(() =>
    computeHangingBoardHorizontalLayout(slotIndex, 1280, boardWidthCapPx)
  );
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
    if (!mounted) return;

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
  }, [mounted]);

  // Measure the sticky Topbar header height + viewport width/height and re-measure on resize or sidebar toggle
  useEffect(() => {
    if (!mounted) return;

    const headerEl =
      document.querySelector<HTMLElement>(".lms-shell header") ??
      document.querySelector<HTMLElement>("header");
    const workspaceShellEl = document.querySelector<HTMLElement>(".dashboard-workspace-shell");

    const syncGeometry = () => {
      const measuredBottom = headerEl ? headerEl.getBoundingClientRect().bottom : null;
      const top = computeRibbonTopOffset(measuredBottom, window.innerWidth);
      setHeaderHeight(top);
      setBoardMaxHeight(
        computeBoardMaxHeightPx(top, window.innerHeight, window.innerWidth < 1024, {
          maxHeightCapPx,
          vhRatio: maxHeightVhRatio,
        })
      );
      setHorizLayout(
        computeHangingBoardHorizontalLayout(slotIndex, window.innerWidth, boardWidthCapPx)
      );
    };

    syncGeometry();
    window.addEventListener("resize", syncGeometry);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncGeometry);
      if (headerEl) observer.observe(headerEl);
      if (workspaceShellEl) observer.observe(workspaceShellEl);
    }

    return () => {
      window.removeEventListener("resize", syncGeometry);
      observer?.disconnect();
    };
  }, [mounted, slotIndex, boardWidthCapPx, maxHeightCapPx, maxHeightVhRatio]);

  // Measure the board container height with ResizeObserver so closed translateY hides it exactly
  useEffect(() => {
    if (!mounted) return;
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
  }, [mounted, contentKey, horizLayout.boardWidthPx, boardMaxHeight]);

  // Sync phase whenever controlled isOpen prop changes
  useEffect(() => {
    setPhase((curr) => {
      if (isOpen) {
        if (curr === "open" || curr === "opening") return curr;
        return getNextBoardPhase(true, prefersReducedMotion);
      }
      if (curr === "closed" || curr === "closing") return curr;
      return getNextBoardPhase(false, prefersReducedMotion);
    });
  }, [isOpen, prefersReducedMotion]);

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

  // Gentle one-time fade on the badge when count > 0 on initial load
  useEffect(() => {
    if (!mounted || !badgeReady || prefersReducedMotion || !isTabVisible) return;
    if (badgeCount > 0 && !hasFadedBadgeRef.current) {
      hasFadedBadgeRef.current = true;
      setShouldFadeBadge(true);
      const timer = window.setTimeout(() => setShouldFadeBadge(false), 950);
      return () => window.clearTimeout(timer);
    }
  }, [mounted, badgeReady, badgeCount, prefersReducedMotion, isTabVisible]);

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

  // Close on clicks outside any hanging board assembly (so clicking a sibling ribbon switches cleanly)
  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (assemblyRef.current?.contains(target)) return;
      if (target.closest("[data-ite-hanging-ribbon]")) return;
      onClose();
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, onClose]);

  // Focus trap + Escape key handling while open
  useDialogA11y(isOpen, onClose, boardRef, { autoFocus: true });

  // Return focus to this ribbon when closed directly (not when switching to another board)
  useEffect(() => {
    if (wasOpenRef.current && !isOpen && !suppressFocusReturn) {
      requestAnimationFrame(() => ribbonButtonRef.current?.focus());
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, suppressFocusReturn]);

  if (!mounted) {
    return null;
  }

  const badgeLabel = badgeCount > 9 ? "9+" : String(badgeCount);
  const ribbonAriaLabel = isOpen ? closeLabel : openLabel;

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
    /* Clip wrapper starts flush at header bottom (z-45 < Topbar z-50 & Chatbot z-60/70).
       Active/open board rises to z-46 (still < Topbar z-50) so it sits cleanly above the closed sibling ribbon. */
    <div
      style={{
        top: `${headerHeight}px`,
        right: `calc(${Math.max(0, horizLayout.boardRightPx - 6)}px + env(safe-area-inset-right, 0px))`,
      }}
      className={`fixed bottom-0 overflow-hidden px-1.5 pb-6 pointer-events-none ${
        isOpen || phase === "closing" ? "z-[46]" : "z-[45]"
      }`}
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
            id={boardId}
            ref={boardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-hidden={hiddenFromAT}
            inert={hiddenFromAT || undefined}
            tabIndex={-1}
            style={{
              width: `${horizLayout.boardWidthPx}px`,
              maxHeight: `${boardMaxHeight}px`,
            }}
            className={`relative flex flex-col overflow-hidden rounded-t-none rounded-b-2xl border-x border-b border-t-0 border-slate-200/80 dark:border-[rgba(255,255,255,0.07)] bg-white dark:bg-[#1A1D27] shadow-[0_14px_28px_-6px_rgba(15,23,42,0.14),0_6px_12px_-4px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_32px_-6px_rgba(2,6,23,0.58),0_8px_14px_-4px_rgba(2,6,23,0.4)] ${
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
                  style={{ backgroundColor: `${theme.colors.primary}1A`, color: theme.colors.primary }}
                >
                  {icon}
                </div>
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                  >
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable board body with bottom padding so last row clears the bottom pull-tab */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-14">
              {children}
            </div>
          </div>
        </div>

        {/* Pull-tab bookmark ribbon tucked 6px behind board/header edge so idle float & hover never create a gap */}
        <button
          ref={ribbonButtonRef}
          type="button"
          id={ribbonId}
          data-ite-hanging-ribbon={boardId}
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-controls={boardId}
          aria-label={ribbonAriaLabel}
          style={
            horizLayout.ribbonMarginRightPx > 0
              ? { marginRight: `${horizLayout.ribbonMarginRightPx}px` }
              : undefined
          }
          className={`group relative z-0 -mt-[6px] flex min-h-[54px] min-w-[44px] flex-col items-center justify-start pt-[14px] pb-3.5 px-2.5 text-white cursor-pointer pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F1219] ${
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
            {icon}
            <ChevronDown
              className={`h-3 w-3 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
                isOpen ? "rotate-180" : "rotate-0"
              }`}
              aria-hidden="true"
            />
          </span>

          {/* Optional count badge (gentle one-time fade on first load when > 0; hidden at 0) */}
          {badgeCount > 0 && (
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
