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
          {/* Small round capybara ears (right ear twitches occasionally while idle) */}
          <g className={styles.earLeft}>
            <ellipse
              cx={28}
              cy={34}
              rx={10.5}
              ry={9.5}
              fill="var(--capy-fur-shade)"
              stroke="var(--capy-outline)"
              strokeWidth={3}
            />
            <ellipse cx={29} cy={35} rx={5.2} ry={4.6} fill="var(--capy-ear-inner)" />
          </g>
          <g className={styles.earRight}>
            <ellipse
              cx={92}
              cy={34}
              rx={10.5}
              ry={9.5}
              fill="var(--capy-fur-shade)"
              stroke="var(--capy-outline)"
              strokeWidth={3}
            />
            <ellipse cx={91} cy={35} rx={5.2} ry={4.6} fill="var(--capy-ear-inner)" />
          </g>

          {/* Chunky, wide, front-facing capybara bust */}
          <path
            d="M20 84 C16 62 20 35 38 26 C49 21 71 21 82 26 C100 35 104 62 100 84 C97 98 83 106 60 106 C37 106 23 98 20 84 Z"
            fill="var(--capy-fur)"
            stroke="var(--capy-outline)"
            strokeWidth={3.2}
            strokeLinejoin="round"
          />

          {/* Lighter belly patch */}
          <path
            d="M36 91 C39 102 48 105 60 105 C72 105 81 102 84 91 C75 86 45 86 36 91 Z"
            fill="var(--capy-belly)"
          />

          {/* Small ITE blue scarf */}
          <g>
            <path
              d="M25 83 Q60 95 95 83 C96 89 92 93 88 94 Q60 103 32 94 C28 93 24 89 25 83 Z"
              fill="var(--capy-scarf)"
              stroke="var(--capy-scarf-deep)"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <path
              d="M68 91 L82 90 L85 106 Q77 109 70 105 Z"
              fill="var(--capy-scarf-accent)"
              stroke="var(--capy-scarf-deep)"
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            <path
              d="M71 98 L83 97.5"
              stroke="var(--capy-lens)"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>

          {/* Lighter rounded muzzle */}
          <ellipse
            cx={60}
            cy={67}
            rx={22.5}
            ry={14.5}
            fill="var(--capy-muzzle)"
          />

          {/* Warm cheeks */}
          <ellipse cx={30} cy={62} rx={5.2} ry={2.8} fill="var(--capy-cheek)" opacity={0.55} />
          <ellipse cx={90} cy={62} rx={5.2} ry={2.8} fill="var(--capy-cheek)" opacity={0.55} />

          {/* Eyes (wide-set capybara eyes) */}
          {effectiveEye === "lazy" && (
            <g>
              <circle cx={42} cy={48} r={5.4} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.9} />
              <circle cx={78} cy={48} r={5.4} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.9} />
              <circle cx={42.4} cy={48.8} r={3} fill="var(--capy-pupil)" />
              <circle cx={78.4} cy={48.8} r={3} fill="var(--capy-pupil)" />
              <circle cx={43.6} cy={47.5} r={1} fill="#FFFFFF" />
              <circle cx={79.6} cy={47.5} r={1} fill="#FFFFFF" />
              {/* Calm, slightly smug half-lidded eyelids */}
              <path d="M35.5 46.8 Q42 48.2 48.5 46.8 L48.5 41.5 L35.5 41.5 Z" fill="var(--capy-fur)" />
              <path d="M71.5 46.8 Q78 48.2 84.5 46.8 L84.5 41.5 L71.5 41.5 Z" fill="var(--capy-fur)" />
              <path d="M36 46.8 Q42 48.2 48 46.8" fill="none" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" />
              <path d="M72 46.8 Q78 48.2 84 46.8" fill="none" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "blink" && (
            <g>
              <path d="M36.5 48.5 Q42 51.5 47.5 48.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" />
              <path d="M72.5 48.5 Q78 51.5 83.5 48.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "sleep" && (
            <g>
              <path d="M36 49.5 Q42 53.5 48 49.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" />
              <path d="M72 49.5 Q78 53.5 84 49.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "yawn" && (
            <g>
              <path d="M36.5 47.5 L42 50.5 L47.5 47.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              <path d="M72.5 47.5 L78 50.5 L83.5 47.5" fill="none" stroke="var(--capy-outline)" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}

          {effectiveEye === "wide" && (
            <g>
              <circle cx={42} cy={47.5} r={6.6} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={2} />
              <circle cx={78} cy={47.5} r={6.6} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={2} />
              <circle cx={42} cy={47.5} r={3.6} fill="var(--capy-pupil)" />
              <circle cx={78} cy={47.5} r={3.6} fill="var(--capy-pupil)" />
              <circle cx={43.4} cy={46} r={1.3} fill="#FFFFFF" />
              <circle cx={79.4} cy={46} r={1.3} fill="#FFFFFF" />
            </g>
          )}

          {effectiveEye === "thinking" && (
            <g>
              <circle cx={42} cy={47.5} r={5.6} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.9} />
              <circle cx={78} cy={47.5} r={5.6} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.9} />
              <circle cx={43.6} cy={45.8} r={2.9} fill="var(--capy-pupil)" />
              <circle cx={79.6} cy={45.8} r={2.9} fill="var(--capy-pupil)" />
              <circle cx={44.7} cy={44.6} r={1} fill="#FFFFFF" />
              <circle cx={80.7} cy={44.6} r={1} fill="#FFFFFF" />
            </g>
          )}

          {/* Round reading glasses with ITE blue frames (bold stroke so they stay clear at 56px) */}
          <g>
            <circle cx={42} cy={48} r={10.5} fill="var(--capy-lens)" stroke="var(--capy-glasses)" strokeWidth={3.2} />
            <circle cx={78} cy={48} r={10.5} fill="var(--capy-lens)" stroke="var(--capy-glasses)" strokeWidth={3.2} />
            <path d="M52.5 48 Q60 45.5 67.5 48" fill="none" stroke="var(--capy-glasses)" strokeWidth={3.2} strokeLinecap="round" />
            <path d="M31.5 47 L22 45" stroke="var(--capy-glasses)" strokeWidth={2.6} strokeLinecap="round" />
            <path d="M88.5 47 L98 45" stroke="var(--capy-glasses)" strokeWidth={2.6} strokeLinecap="round" />
            {/* Small glint across the lenses while thinking */}
            {showThinkingGlint && (
              <g className={animate ? styles.glassesGlint : undefined}>
                <path d="M36 43 L44 51" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" />
                <path d="M72 43 L80 51" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" />
              </g>
            )}
          </g>

          {/* Big blunt rounded capybara nose */}
          <rect
            x={50}
            y={56}
            width={20}
            height={11.5}
            rx={5.6}
            fill="var(--capy-nose)"
          />
          <circle cx={55.5} cy={62} r={1.6} fill="var(--capy-nose-nostril)" />
          <circle cx={64.5} cy={62} r={1.6} fill="var(--capy-nose-nostril)" />
          <path
            d="M54.5 58.6 Q60 57.6 65.5 58.6"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.4}
            strokeLinecap="round"
          />

          {/* Mouth: yawn with two front teeth, surprised drag mouth, or calm capybara smile */}
          {effectiveEye === "yawn" ? (
            <g>
              <ellipse
                cx={60}
                cy={76.5}
                rx={9}
                ry={7}
                fill="#3B1E18"
                stroke="var(--capy-outline)"
                strokeWidth={2.2}
              />
              {/* Two front capybara teeth */}
              <rect x={55.6} y={69.8} width={4} height={4.8} rx={1.2} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.1} />
              <rect x={60.4} y={69.8} width={4} height={4.8} rx={1.2} fill="#FFFFFF" stroke="var(--capy-outline)" strokeWidth={1.1} />
              <ellipse cx={60} cy={80.5} rx={4.5} ry={2} fill="#D97777" />
            </g>
          ) : effectiveEye === "wide" ? (
            <g>
              <path d="M60 67.5 V71.5" stroke="var(--capy-outline)" strokeWidth={2.2} strokeLinecap="round" />
              <circle
                cx={60}
                cy={75.5}
                r={3.5}
                fill="#3B1E18"
                stroke="var(--capy-outline)"
                strokeWidth={2}
              />
            </g>
          ) : (
            <g>
              <path d="M60 67.5 V73" stroke="var(--capy-outline)" strokeWidth={2.3} strokeLinecap="round" />
              <path
                d="M52 73.5 Q60 77.5 68 73.5"
                fill="none"
                stroke="var(--capy-outline)"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
            </g>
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
