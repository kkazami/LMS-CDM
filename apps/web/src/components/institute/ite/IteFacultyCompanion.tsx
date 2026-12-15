"use client";

import { memo, useEffect, useState } from "react";
import {
  getNextBlinkDelayMs,
  getNextYawnDelayMs,
  OWL_BLINK_DURATION_MS,
  OWL_SLEEP_IDLE_MS,
  OWL_YAWN_DURATION_MS,
  resolveOwlEyeState,
  resolveOwlMood,
  type IteOwlTransientCue,
} from "@/lib/ite-chatbot-drag";
import styles from "./IteFacultyCompanion.module.css";

export interface IteFacultyCompanionProps {
  isDragging?: boolean;
  isThinking?: boolean;
  /** Render completely static with zero timers or looping animations (used for small reply avatars). */
  still?: boolean;
  /** Increment on hover, pointerdown, or focus to wake the capybara and reset the 45s sleep timer. */
  wakeNonce?: number;
}

function IteFacultyCompanionImpl({
  isDragging = false,
  isThinking = false,
  still = false,
  wakeNonce = 0,
}: IteFacultyCompanionProps) {
  const [isSleeping, setIsSleeping] = useState(false);
  const [cue, setCue] = useState<IteOwlTransientCue>("none");
  const [isWaking, setIsWaking] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Pause timers & animations when the browser tab is hidden; respect prefers-reduced-motion.
  useEffect(() => {
    if (still) return;

    setIsTabVisible(document.visibilityState === "visible");
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", onVisibility);

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mq.addEventListener?.("change", onMotionChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener?.("change", onMotionChange);
    };
  }, [still]);

  const animate = !still && isTabVisible && !prefersReducedMotion;

  // Wake up on interaction (hover, pointerdown, focus) with a small head lift.
  useEffect(() => {
    if (still || wakeNonce === 0) return;
    setIsSleeping(false);
    setCue("none");
    if (!animate) return;

    setIsWaking(true);
    const timer = window.setTimeout(() => setIsWaking(false), 360);
    return () => window.clearTimeout(timer);
  }, [still, wakeNonce, animate]);

  // Drift off to sleep after 45s of inactivity when idle and tab is visible.
  useEffect(() => {
    if (still) return;
    if (isDragging || isThinking) {
      setIsSleeping(false);
      return;
    }
    if (!animate || isSleeping) return;

    const sleepTimer = window.setTimeout(() => {
      setIsSleeping(true);
    }, OWL_SLEEP_IDLE_MS);

    return () => window.clearTimeout(sleepTimer);
  }, [still, animate, isDragging, isThinking, isSleeping, wakeNonce]);

  const mood = resolveOwlMood({
    isDragging,
    isThinking,
    isSleeping,
  });

  // Slow blink (4-8s) and occasional yawn (22-35s) while idle.
  useEffect(() => {
    if (!animate || mood !== "idle") {
      setCue("none");
      return;
    }

    let alive = true;
    let blinkTimer: number | null = null;
    let blinkEndTimer: number | null = null;
    let yawnTimer: number | null = null;
    let yawnEndTimer: number | null = null;

    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        if (!alive) return;
        setCue((curr) => (curr === "none" ? "blink" : curr));
        blinkEndTimer = window.setTimeout(() => {
          if (!alive) return;
          setCue((curr) => (curr === "blink" ? "none" : curr));
          scheduleBlink();
        }, OWL_BLINK_DURATION_MS);
      }, getNextBlinkDelayMs());
    };

    const scheduleYawn = () => {
      yawnTimer = window.setTimeout(() => {
        if (!alive) return;
        setCue("yawn");
        yawnEndTimer = window.setTimeout(() => {
          if (!alive) return;
          setCue((curr) => (curr === "yawn" ? "none" : curr));
          scheduleYawn();
        }, OWL_YAWN_DURATION_MS);
      }, getNextYawnDelayMs());
    };

    scheduleBlink();
    scheduleYawn();

    return () => {
      alive = false;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (blinkEndTimer !== null) window.clearTimeout(blinkEndTimer);
      if (yawnTimer !== null) window.clearTimeout(yawnTimer);
      if (yawnEndTimer !== null) window.clearTimeout(yawnEndTimer);
    };
  }, [animate, mood]);

  const effectiveEye = resolveOwlEyeState(mood, cue);
  const showThinkingGlint = !still && mood === "thinking";

  const bodyStateClass = still
    ? ""
    : isWaking
      ? styles.waking
      : mood === "drag"
        ? styles.drag
        : mood === "thinking"
          ? styles.thinking
          : mood === "sleep"
            ? styles.sleep
            : cue === "yawn"
              ? styles.yawn
              : styles.idle;

  return (
    <span
      className={`${styles.root} ${still || !isTabVisible ? styles.paused : ""}`}
      aria-hidden="true"
    >
      {!still && <span className={styles.groundShadow} />}

      <span className={`${styles.body} ${bodyStateClass}`}>
        <svg
          className={styles.svg}
          viewBox="0 0 120 120"
          focusable="false"
          aria-hidden="true"
        >
          {/* Short, chunky barrel-shaped capybara neck & shoulders */}
          <path
            d="M42 66 C34 78 32 95 40 103 C50 109 86 109 98 100 C108 91 108 66 98 52 C92 43 84 40 76 41 Z"
            fill="var(--capy-fur)"
            stroke="var(--capy-outline)"
            strokeWidth={3.1}
            strokeLinejoin="round"
          />

          {/* Darker reddish-brown fur along the back of the neck/shoulders */}
          <path
            d="M84 45 C96 52 103 68 101 88 C99 95 95 99 88 102 C92 89 91 67 80 51 Z"
            fill="var(--capy-fur-dark)"
            opacity={0.78}
          />

          {/* Lighter belly / chest patch */}
          <path
            d="M43 76 C39 87 40 99 48 103 C56 106 69 106 75 102 C71 91 66 81 55 75 Z"
            fill="var(--capy-belly)"
          />

          {/* Small ITE blue scarf around the chunky neck */}
          <g>
            <path
              d="M39 71 Q64 81 94 69 C95 75 93 79 88 81 Q64 90 39 80 C37 77 37 74 39 71 Z"
              fill="var(--capy-scarf)"
              stroke="var(--capy-scarf-deep)"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            <path
              d="M52 80 L64 81 L63 97 Q57 99 51 96 Z"
              fill="var(--capy-scarf-accent)"
              stroke="var(--capy-scarf-deep)"
              strokeWidth={2.1}
              strokeLinejoin="round"
            />
            <path
              d="M53.5 89 L62 89.5"
              stroke="var(--capy-lens)"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>

          {/* Three-quarter blocky capybara head (lowers on sleep, lifts chin on thinking) */}
          <g className={styles.headGroup}>
            {/* Far small rounded ear tucked low behind the back crown */}
            <ellipse
              cx={70}
              cy={26}
              rx={4.6}
              ry={3.8}
              fill="var(--capy-fur-ear)"
              stroke="var(--capy-outline)"
              strokeWidth={2.4}
            />

            {/* Long, flat-topped, blocky head sloping into a broad blunt rectangular snout */}
            <path
              d="M84 34 C79 25 65 24 50 26 C37 28 24 33 17 38 C13 41 12 48 13 56 C14 63 19 67 28 67 L47 68 C58 70 72 71 82 65 C90 59 90 44 84 34 Z"
              fill="var(--capy-fur)"
              stroke="var(--capy-outline)"
              strokeWidth={3.1}
              strokeLinejoin="round"
            />

            {/* Darker fur shading along the back of the head and top bridge of the blunt snout */}
            <path
              d="M82 35 C77 27 65 26 51 28 C38 29 26 34 19 39 C26 37 38 35 51 35 C65 35 74 41 79 54 C84 50 86 41 82 35 Z"
              fill="var(--capy-fur-dark)"
              opacity={0.55}
            />

            {/* Lighter muzzle & lower cheek patch */}
            <path
              d="M15 50 C16 60 20 65 29 65 L45 65 C48 61 48 53 42 50 C34 47 22 47 15 50 Z"
              fill="var(--capy-muzzle)"
              opacity={0.85}
            />

            {/* Near very small rounded ear set low and toward the back of the head */}
            <g className={styles.earRear}>
              <ellipse
                cx={84}
                cy={38}
                rx={5.6}
                ry={4.8}
                fill="var(--capy-fur-ear)"
                stroke="var(--capy-outline)"
                strokeWidth={2.6}
              />
              <path
                d="M82 37.5 Q84.5 39 86.5 37.5"
                fill="none"
                stroke="var(--capy-outline)"
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            </g>

            {/* Large dark blunt nose at the front end of the snout with visible nostrils */}
            <path
              d="M13 42 C13 38 17 37 22 38 C26 39 27 44 26 49 C24 52 18 53 14 50 C12.5 48 12.5 45 13 42 Z"
              fill="var(--capy-nose)"
            />
            <ellipse cx={16.5} cy={45.2} rx={1.6} ry={2.1} fill="var(--capy-nostril)" />
            <ellipse cx={22.2} cy={46.2} rx={1.7} ry={2.2} fill="var(--capy-nostril)" />
            <path
              d="M15.5 40.5 Q19.5 39.8 23.5 41"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={1.3}
              strokeLinecap="round"
            />

            {/* Small whisker dots on the lighter muzzle */}
            <circle cx={29} cy={54} r={1.15} fill="var(--capy-whisker)" />
            <circle cx={34} cy={56} r={1.15} fill="var(--capy-whisker)" />
            <circle cx={30.5} cy={58.5} r={1.15} fill="var(--capy-whisker)" />
            <circle cx={36.5} cy={59.5} r={1.05} fill="var(--capy-whisker)" />

            {/* Mouth: yawn opens the blunt snout with two front teeth, drag = surprised, default = short capybara mouth */}
            {effectiveEye === "yawn" ? (
              <g>
                <path
                  d="M16 56 C17 70 29 75 40 69 C43 66 43 60 39 56 Z"
                  fill="#3A1D17"
                  stroke="var(--capy-outline)"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                />
                {/* Two front capybara teeth */}
                <rect x={20.5} y={56.2} width={3.6} height={4.6} rx={1} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.1} />
                <rect x={24.6} y={56.4} width={3.6} height={4.6} rx={1} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.1} />
                <ellipse cx={29} cy={67.8} rx={5.5} ry={2.2} fill="#D97777" />
              </g>
            ) : effectiveEye === "wide" ? (
              <g>
                <path d="M18 52 V56" stroke="var(--capy-outline)" strokeWidth={2} strokeLinecap="round" />
                <ellipse
                  cx={21.5}
                  cy={59.5}
                  rx={3.4}
                  ry={3}
                  fill="#3A1D17"
                  stroke="var(--capy-outline)"
                  strokeWidth={1.9}
                />
              </g>
            ) : (
              <g>
                <path d="M18 51.5 V56.5" stroke="var(--capy-outline)" strokeWidth={2.1} strokeLinecap="round" />
                <path
                  d="M16 57.5 Q22 60 31 58.5"
                  fill="none"
                  stroke="var(--capy-outline)"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Small, high-set eyes (3/4 view: far eye at x=41, near eye at x=60) */}
            {effectiveEye === "lazy" && (
              <g>
                <circle cx={41} cy={39.5} r={4.2} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.6} />
                <circle cx={60} cy={40} r={4.6} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.7} />
                <circle cx={40.6} cy={40.2} r={2.3} fill="var(--capy-pupil)" />
                <circle cx={59.6} cy={40.7} r={2.5} fill="var(--capy-pupil)" />
                <circle cx={41.6} cy={39.2} r={0.85} fill="#FFFFFF" />
                <circle cx={60.8} cy={39.6} r={0.95} fill="#FFFFFF" />
                {/* Heavy lazy upper eyelids */}
                <path d="M36 38.6 Q41 39.8 46 38.6 L46 34.5 L36 34.5 Z" fill="var(--capy-fur)" />
                <path d="M54.5 39 Q60 40.4 65.5 39 L65.5 34.8 L54.5 34.8 Z" fill="var(--capy-fur)" />
                <path d="M36.3 38.6 Q41 39.8 45.7 38.6" fill="none" stroke="var(--capy-outline)" strokeWidth={2.1} strokeLinecap="round" />
                <path d="M54.8 39 Q60 40.4 65.2 39" fill="none" stroke="var(--capy-outline)" strokeWidth={2.2} strokeLinecap="round" />
              </g>
            )}

            {effectiveEye === "blink" && (
              <g>
                <path d="M36.8 40 Q41 42.4 45.2 40" fill="none" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" />
                <path d="M55.2 40.5 Q60 43 64.8 40.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.4} strokeLinecap="round" />
              </g>
            )}

            {effectiveEye === "sleep" && (
              <g>
                <path d="M36.5 40.8 Q41 43.8 45.5 40.8" fill="none" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" />
                <path d="M55 41.2 Q60 44.4 65 41.2" fill="none" stroke="var(--capy-outline)" strokeWidth={2.4} strokeLinecap="round" />
              </g>
            )}

            {effectiveEye === "yawn" && (
              <g>
                <path d="M37 39.2 L41 41.5 L45 39.2" fill="none" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
                <path d="M55.5 39.6 L60 42 L64.5 39.6" fill="none" stroke="var(--capy-outline)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}

            {effectiveEye === "wide" && (
              <g>
                <circle cx={41} cy={39.5} r={5} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.7} />
                <circle cx={60} cy={40} r={5.4} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.8} />
                <circle cx={40.6} cy={39.5} r={2.8} fill="var(--capy-pupil)" />
                <circle cx={59.6} cy={40} r={3} fill="var(--capy-pupil)" />
                <circle cx={41.7} cy={38.3} r={1.05} fill="#FFFFFF" />
                <circle cx={60.8} cy={38.8} r={1.15} fill="#FFFFFF" />
              </g>
            )}

            {effectiveEye === "thinking" && (
              <g>
                <circle cx={41} cy={39.2} r={4.3} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.6} />
                <circle cx={60} cy={39.6} r={4.7} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.7} />
                <circle cx={41.6} cy={37.9} r={2.3} fill="var(--capy-pupil)" />
                <circle cx={60.8} cy={38.2} r={2.5} fill="var(--capy-pupil)" />
                <circle cx={42.4} cy={37} r={0.85} fill="#FFFFFF" />
                <circle cx={61.7} cy={37.2} r={0.95} fill="#FFFFFF" />
              </g>
            )}

            {/* Round reading glasses with ITE blue frames: proportional, thin bridge, readable at 56px */}
            <g>
              <circle cx={41} cy={39.5} r={6.8} fill="var(--capy-lens)" stroke="var(--capy-glasses)" strokeWidth={2.6} />
              <circle cx={60} cy={40} r={7.6} fill="var(--capy-lens)" stroke="var(--capy-glasses)" strokeWidth={2.6} />
              <path d="M47.8 39.6 Q50.2 38.4 52.4 39.8" fill="none" stroke="var(--capy-glasses)" strokeWidth={2.1} strokeLinecap="round" />
              <path d="M67.6 40 L81.5 38.2" stroke="var(--capy-glasses)" strokeWidth={2.2} strokeLinecap="round" />
              {/* Subtle glint on the glasses while thinking */}
              {showThinkingGlint && (
                <g className={animate ? styles.glassesGlint : undefined}>
                  <path d="M37 36 L43 42" stroke="#FFFFFF" strokeWidth={1.9} strokeLinecap="round" />
                  <path d="M56 36 L63 43" stroke="#FFFFFF" strokeWidth={1.9} strokeLinecap="round" />
                </g>
              )}
            </g>
          </g>
        </svg>
      </span>

      {/* Floating Z glyphs when asleep */}
      {mood === "sleep" && animate && (
        <span className={styles.zLayer}>
          {[styles.z1, styles.z2, styles.z3].map((zClass, idx) => (
            <svg
              key={idx}
              className={`${styles.floatingZ} ${zClass}`}
              viewBox="0 0 16 16"
              focusable="false"
              aria-hidden="true"
            >
              <path
                d="M3 4 H13 L3 12 H13"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ))}
        </span>
      )}
    </span>
  );
}

export const IteFacultyCompanion = memo(IteFacultyCompanionImpl);
export default IteFacultyCompanion;
