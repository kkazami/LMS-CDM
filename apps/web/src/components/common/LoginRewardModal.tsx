"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import Link from "next/link";
import { earnedBadgeHref } from "@/lib/gamification/badge-links";
import { X, Flame, Check, ChevronRight } from "lucide-react";
import { useLoginRewardStore } from "@/stores/login-reward-store";
import CountUpNumber from "@/features/interactive-activities/codelab/components/analytics/CountUpNumber";
import BadgeIcon from "@/components/common/BadgeIcon";
import { computeLevelInfo, TIER_CONFIG } from "@/lib/gamification/exp-engine";
import type { UnnotifiedBadge } from "./BadgeToast";

interface LoginRewardModalProps {
  userId?: string;
  streakCurrent?: number;
  expEarned?: number;
  totalExp?: number;
  newBadges?: UnnotifiedBadge[];
  instituteCode?: string;
  /** The institute's accent (the portal renders outside the themed shell). */
  accent?: string;
}

/** Dark ink on light accents (IBE gold), white on the rest. */
function inkOn(hex: string) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (!m) return "#FFFFFF";
  const [r, g, b] = m.slice(1).map(v => parseInt(v, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? "#111827" : "#FFFFFF";
}

function getPHTDateString(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

export default function LoginRewardModal({
  userId = "default",
  streakCurrent = 1,
  expEarned = 10,
  totalExp = 0,
  newBadges = [],
  instituteCode,
  accent = "#F97316",
}: LoginRewardModalProps) {
  const params = useParams();
  const currentInstitute = (instituteCode || (params?.institute as string) || "").toLowerCase();

  const { shown, markShown } = useLoginRewardStore();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Safe streak display (at least Day 1)
  const displayStreak = Math.max(1, streakCurrent);

  useEffect(() => {
    // Suppress modal popup in automated testing environments (e.g. Playwright)
    if (typeof window !== "undefined" && window.navigator.webdriver) {
      return;
    }

    // Check if dismissed in this browser session
    try {
      if (sessionStorage.getItem(`gamification_daily_reward_dismissed_${userId}`)) {
        return;
      }
    } catch {}

    // Check localStorage date in GMT+8 (PST)
    const todayPht = getPHTDateString();
    const storageKey = `gamification_daily_reward_seen_${userId}`;

    try {
      const lastSeen = localStorage.getItem(storageKey);
      if (lastSeen === todayPht) {
        return; // Already seen today in GMT+8
      }
    } catch {
      // localStorage may fail in private mode
    }

    if (!shown) {
      const timer = setTimeout(() => {
        setIsOpen(true);
        markShown();
        try {
          localStorage.setItem(storageKey, todayPht);
        } catch {
          // ignore
        }
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [shown, markShown, userId]);

  // Lock body scroll and handle Escape key while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const levelInfo = computeLevelInfo(totalExp);
  const tierConfig = TIER_CONFIG[levelInfo.tier] || TIER_CONFIG.newcomer;

  function handleClose() {
    setIsOpen(false);
    try {
      const todayPht = getPHTDateString();
      localStorage.setItem(`gamification_daily_reward_seen_${userId}`, todayPht);
      sessionStorage.setItem(`gamification_daily_reward_dismissed_${userId}`, '1');
    } catch {
      // ignore
    }
  }

  if (!isOpen || !mounted) return null;

  const days = ["M", "T", "W", "T", "F", "S", "S"];
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const phtNow = new Date(utc + 8 * 3600000);
  const today = (phtNow.getDay() + 6) % 7; // 0 = Mon, 6 = Sun
  // Only the days actually inside the current streak are marked (this week only).
  const streakStart = today - (displayStreak - 1);
  const message = displayStreak >= 7
    ? "A full week of showing up. Keep it going."
    : displayStreak === 1
      ? "Welcome back. Sign in tomorrow to start a streak."
      : `You've signed in ${displayStreak} days in a row. Come back tomorrow to keep it going.`;
  const badge = newBadges[0];

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-reward-title"
        style={{ "--reward-accent": accent, "--reward-ink": inkOn(accent) } as React.CSSProperties}
        className="relative w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto rounded-3xl border border-theme bg-surface p-6 text-left shadow-xl"
      >
        <button
          type="button"
          onClick={handleClose}
          className="absolute right-3 top-3 grid size-11 cursor-pointer place-items-center rounded-xl text-secondary-theme hover:bg-canvas hover:text-primary-theme"
          aria-label="Close"
        >
          <X aria-hidden="true" className="size-5" />
        </button>

        <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--reward-accent)_14%,transparent)] text-(--reward-accent)">
          <Flame className="size-5.5" />
        </span>
        <h2 id="login-reward-title" className="mt-4 text-xl font-semibold tracking-tight text-primary-theme">
          {displayStreak}-day streak
        </h2>
        <p className="mt-1 text-sm/6 text-secondary-theme">{message}</p>

        <dl className="mt-5 grid grid-cols-2 divide-x divide-(--border-color) rounded-2xl bg-canvas py-3">
          <div className="px-4">
            <dt className="text-xs text-secondary-theme">Earned today</dt>
            <dd className="mt-0.5 text-base font-semibold tabular-nums text-primary-theme">+<CountUpNumber value={expEarned} duration={700} /> EXP</dd>
          </div>
          <div className="px-4">
            <dt className="text-xs text-secondary-theme">Level</dt>
            <dd className="mt-0.5 text-base font-semibold text-primary-theme">{levelInfo.level} <span className="font-normal text-secondary-theme">· {tierConfig.label}</span></dd>
          </div>
        </dl>

        <div className="mt-5">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold text-primary-theme">This week</p>
            <p className="text-xs text-secondary-theme">Resets at midnight PHT</p>
          </div>
          <ol className="mt-3 grid grid-cols-7 gap-1" aria-label="Sign-ins this week">
            {days.map((day, idx) => {
              const done = idx <= today && idx >= streakStart;
              const isToday = idx === today;
              return (
                <li key={idx} className="flex flex-col items-center gap-1.5" aria-label={`${dayNames[idx]}${done ? ", signed in" : ""}${isToday ? ", today" : ""}`}>
                  <span className={`text-[11px] ${isToday ? "font-semibold text-primary-theme" : "text-secondary-theme"}`}>{day}</span>
                  <span
                    aria-hidden="true"
                    className={`grid size-8 place-items-center rounded-full ${
                      done
                        ? "bg-(--reward-accent) text-(--reward-ink)"
                        : isToday
                          ? "border-2 border-(--reward-accent)"
                          : "border border-theme"
                    }`}
                  >
                    {done && <Check className="size-4" strokeWidth={3} />}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {badge && currentInstitute && (
          <Link
            href={earnedBadgeHref(currentInstitute, badge.badgeRuleId)}
            onClick={handleClose}
            className="mt-5 flex items-center gap-3 rounded-2xl border border-theme p-3 hover:bg-canvas"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-canvas">
              <BadgeIcon name={badge.definition?.iconName || "Trophy"} className="size-4.5 text-primary-theme" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-secondary-theme">New badge</span>
              <span className="block truncate text-sm font-semibold text-primary-theme">{badge.definition?.name || "Achievement"}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 text-secondary-theme" />
          </Link>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="mt-6 inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-2xl bg-(--action-bg) px-4 text-sm font-semibold text-(--action-ink) hover:bg-(--action-hover) active:scale-[0.99]"
        >
          Continue
        </button>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
