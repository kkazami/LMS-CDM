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
  /** Increment on hover, pointerdown, or focus to wake the whale and reset the 45s sleep timer. */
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

  // Wake up on interaction (hover, pointerdown, focus) with a gentle hop & water spout.
  useEffect(() => {
    if (still || wakeNonce === 0) return;
    setIsSleeping(false);
    setCue("none");
    if (!animate) return;

    setIsWaking(true);
    const timer = window.setTimeout(() => setIsWaking(false), 600);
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
  const showSpout = !still && (isWaking || mood === "thinking");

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
          {/* Water spout on wake and thinking */}
          {showSpout && (
            <g className={animate ? styles.spout : undefined}>
              <path
                d="M46 34 C44 22 36 18 30 22"
                fill="none"
                stroke="var(--whale-spout)"
                strokeWidth={3.2}
                strokeLinecap="round"
              />
              <path
                d="M48 34 C50 20 58 16 65 20"
                fill="none"
                stroke="var(--whale-spout)"
                strokeWidth={3.2}
                strokeLinecap="round"
              />
              <circle cx={47} cy={17} r={3} fill="var(--whale-spout)" />
            </g>
          )}

          {/* Sweeping tail fluke (right side) */}
          <g className={styles.tail}>
            <path
              d="M84 68 C94 67 101 58 103 48 C110 52 114 60 108 69 C114 75 112 84 103 87 C99 79 93 75 84 76 Z"
              fill="var(--whale-body)"
              stroke="var(--whale-deep)"
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </g>

          {/* Plump horizontal whale body */}
          <path
            d="M14 66 C14 43 32 34 55 34 C76 34 90 48 90 68 C90 86 76 96 52 96 C26 96 14 86 14 66 Z"
            fill="var(--whale-body)"
            stroke="var(--whale-deep)"
            strokeWidth={3.2}
            strokeLinejoin="round"
          />

          {/* Soft ice-blue belly with subtle horizontal whale grooves */}
          <path
            d="M17 74 C24 91 46 95 66 93 C74 91 81 86 84 79 C66 84 36 83 17 74 Z"
            fill="var(--whale-belly)"
            stroke="var(--whale-deep)"
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          <path
            d="M27 84 Q48 89 68 86 M34 90 Q51 93 64 91"
            fill="none"
            stroke="var(--whale-belly-line)"
            strokeWidth={2}
            strokeLinecap="round"
          />

          {/* Side flipper */}
          <g className={styles.flipper}>
            <path
              d="M52 78 C43 84 44 96 56 94 C64 92 67 84 62 78 Z"
              fill="var(--whale-fin)"
              stroke="var(--whale-deep)"
              strokeWidth={2.8}
              strokeLinejoin="round"
            />
          </g>

          {/* Rosy-blue cheek */}
          <ellipse cx={27} cy={69} rx={4.5} ry={2.4} fill="var(--whale-cheek)" opacity={0.85} />
          <ellipse cx={64} cy={69} rx={4.5} ry={2.4} fill="var(--whale-cheek)" opacity={0.85} />

          {/* Eyes */}
          {effectiveEye === "lazy" && (
            <g>
              <circle cx={35} cy={60} r={6.2} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2} />
              <circle cx={56} cy={60} r={6.2} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2} />
              <circle cx={35.5} cy={61} r={3.1} fill="var(--whale-pupil)" />
              <circle cx={56.5} cy={61} r={3.1} fill="var(--whale-pupil)" />
              <circle cx={36.8} cy={59.6} r={1.1} fill="#FFFFFF" />
              <circle cx={57.8} cy={59.6} r={1.1} fill="#FFFFFF" />
              {/* Heavy sleepy eyelids */}
              <path d="M28 58 Q35 60 42 58 L42 53 L28 53 Z" fill="var(--whale-body)" />
              <path d="M49 58 Q56 60 63 58 L63 53 L49 53 Z" fill="var(--whale-body)" />
              <path d="M28.5 58 Q35 60 41.5 58" fill="none" stroke="var(--whale-deep)" strokeWidth={2.2} strokeLinecap="round" />
              <path d="M49.5 58 Q56 60 62.5 58" fill="none" stroke="var(--whale-deep)" strokeWidth={2.2} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "blink" && (
            <g>
              <path d="M29 60 Q35 63.5 41 60" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" />
              <path d="M50 60 Q56 63.5 62 60" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "sleep" && (
            <g>
              <path d="M29 61 Q35 65.5 41 61" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" />
              <path d="M50 61 Q56 65.5 62 61" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "yawn" && (
            <g>
              <path d="M29 59 L35 62 L41 59" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              <path d="M50 59 L56 62 L62 59" fill="none" stroke="var(--whale-deep)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}

          {effectiveEye === "wide" && (
            <g>
              <circle cx={35} cy={59.5} r={7.2} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2.1} />
              <circle cx={56} cy={59.5} r={7.2} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2.1} />
              <circle cx={35} cy={59.5} r={3.9} fill="var(--whale-pupil)" />
              <circle cx={56} cy={59.5} r={3.9} fill="var(--whale-pupil)" />
              <circle cx={36.6} cy={58} r={1.4} fill="#FFFFFF" />
              <circle cx={57.6} cy={58} r={1.4} fill="#FFFFFF" />
            </g>
          )}

          {effectiveEye === "thinking" && (
            <g>
              <circle cx={35} cy={59.5} r={6.4} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2} />
              <circle cx={56} cy={59.5} r={6.4} fill="#FFFFFF" stroke="var(--whale-deep)" strokeWidth={2} />
              <circle cx={36.8} cy={57.5} r={3.1} fill="var(--whale-pupil)" />
              <circle cx={57.8} cy={57.5} r={3.1} fill="var(--whale-pupil)" />
              <circle cx={38} cy={56.3} r={1.1} fill="#FFFFFF" />
              <circle cx={59} cy={56.3} r={1.1} fill="#FFFFFF" />
            </g>
          )}

          {/* Small round faculty reading glasses */}
          <g>
            <circle cx={35} cy={60} r={8.6} fill="none" stroke="var(--whale-glasses)" strokeWidth={2.4} />
            <circle cx={56} cy={60} r={8.6} fill="none" stroke="var(--whale-glasses)" strokeWidth={2.4} />
            <path d="M43.6 60 H47.4" stroke="var(--whale-glasses)" strokeWidth={2.4} strokeLinecap="round" />
            <path d="M64.6 59 L74 56" stroke="var(--whale-glasses)" strokeWidth={2.2} strokeLinecap="round" />
          </g>

          {/* Gentle whale smile / yawn / surprised mouth */}
          {effectiveEye === "yawn" ? (
            <ellipse
              cx={45.5}
              cy={74}
              rx={7}
              ry={6.2}
              fill="#1E293B"
              stroke="var(--whale-deep)"
              strokeWidth={2.2}
            />
          ) : effectiveEye === "wide" ? (
            <circle
              cx={45.5}
              cy={74}
              r={3.8}
              fill="#1E293B"
              stroke="var(--whale-deep)"
              strokeWidth={2}
            />
          ) : (
            <path
              d="M37 73 Q45.5 78 54 73"
              fill="none"
              stroke="var(--whale-deep)"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          )}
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
