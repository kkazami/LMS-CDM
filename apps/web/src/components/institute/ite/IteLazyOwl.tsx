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
import {
  OwlAuraLayer,
  OwlBackLayer,
  OwlClothesLayer,
  OwlHatLayer,
  OwlHeldItemLayer,
} from "@/components/institute/ite/IteOwlCosmetics";
import type { OwlHatId, OwlOutfitId } from "@/lib/ite-owl-wardrobe";
import styles from "./IteLazyOwl.module.css";

export interface IteLazyOwlProps {
  isDragging?: boolean;
  isThinking?: boolean;
  isHappy?: boolean;
  /** Render completely static with zero timers or looping animations (used for small reply avatars). */
  still?: boolean;
  /** Under 40px: drop aura, particles, and held items to stay crisp and readable. */
  compact?: boolean;
  /** Small reply avatars show hat only (no outfit/particles/held items). */
  hatOnly?: boolean;
  hatId?: OwlHatId;
  outfitId?: OwlOutfitId;
  /** Increment on hover, pointerdown, or focus to wake the owl and reset the 45s sleep timer. */
  wakeNonce?: number;
}

function IteLazyOwlImpl({
  isDragging = false,
  isThinking = false,
  isHappy = false,
  still = false,
  compact = false,
  hatOnly = false,
  hatId = "none",
  outfitId = "none",
  wakeNonce = 0,
}: IteLazyOwlProps) {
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

  // Wake up on interaction (hover, pointerdown, focus) and trigger a brief wake hop.
  useEffect(() => {
    if (still || wakeNonce === 0) return;
    setIsSleeping(false);
    setCue("none");
    if (!animate) return;

    setIsWaking(true);
    const timer = window.setTimeout(() => setIsWaking(false), 320);
    return () => window.clearTimeout(timer);
  }, [still, wakeNonce, animate]);

  // Drift off to sleep after 45s of inactivity when idle and tab is visible.
  useEffect(() => {
    if (still) return;
    if (isDragging || isThinking || isHappy) {
      setIsSleeping(false);
      return;
    }
    if (!animate || isSleeping) return;

    const sleepTimer = window.setTimeout(() => {
      setIsSleeping(true);
    }, OWL_SLEEP_IDLE_MS);

    return () => window.clearTimeout(sleepTimer);
  }, [still, animate, isDragging, isThinking, isHappy, isSleeping, wakeNonce]);

  const mood = resolveOwlMood({
    isDragging,
    isThinking,
    isHappy,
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

  const bodyStateClass = still
    ? ""
    : isWaking
      ? styles.waking
      : mood === "drag"
        ? styles.drag
        : mood === "happy"
          ? styles.happy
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
          {/* Layer 1: Aura & cosmic particles (behind everything; dropped under 40px or hatOnly) */}
          {!hatOnly && (
            <OwlAuraLayer
              outfitId={outfitId}
              compact={compact}
              still={!animate}
            />
          )}

          {/* Layer 2: Back cape or energy wings (behind owl body) */}
          {!hatOnly && <OwlBackLayer outfitId={outfitId} still={!animate} />}

          {/* Left wing */}
          <g className={styles.wingLeft}>
            <path
              d="M27 56 C12 62 10 83 22 93 C28 96 34 89 34 78 Z"
              fill="var(--owl-wing)"
              stroke="var(--owl-plumage-deep)"
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </g>

          {/* Right wing */}
          <g className={styles.wingRight}>
            <path
              d="M93 56 C108 62 110 83 98 93 C92 96 86 89 86 78 Z"
              fill="var(--owl-wing)"
              stroke="var(--owl-plumage-deep)"
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </g>

          {/* Little perched feet */}
          <path
            d="M44 103 L41 110 M48 104 L48 111 M52 103 L54 109"
            stroke="var(--owl-beak-shadow)"
            strokeWidth={3.6}
            strokeLinecap="round"
          />
          <path
            d="M68 103 L66 109 M72 104 L72 111 M76 103 L79 110"
            stroke="var(--owl-beak-shadow)"
            strokeWidth={3.6}
            strokeLinecap="round"
          />

          {/* Ear tufts */}
          <path
            d="M31 35 L23 17 L44 26 Z"
            fill="var(--owl-plumage)"
            stroke="var(--owl-plumage-deep)"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <path
            d="M89 35 L97 17 L76 26 Z"
            fill="var(--owl-plumage)"
            stroke="var(--owl-plumage-deep)"
            strokeWidth={3}
            strokeLinejoin="round"
          />

          {/* Plump round owl body */}
          <ellipse
            cx={60}
            cy={66}
            rx={37}
            ry={39}
            fill="var(--owl-plumage)"
            stroke="var(--owl-plumage-deep)"
            strokeWidth={3.2}
          />

          {/* Soft belly patch */}
          <ellipse cx={60} cy={81} rx={22} ry={20} fill="var(--owl-belly)" />
          <path
            d="M49 78 Q53 82 57 78 M63 78 Q67 82 71 78 M55 86 Q60 90 65 86"
            fill="none"
            stroke="var(--owl-feather-line)"
            strokeWidth={2.4}
            strokeLinecap="round"
          />

          {/* Facial disc (twin soft owl eye circles merged) */}
          <circle cx={45} cy={53} r={16.5} fill="var(--owl-face-disc)" />
          <circle cx={75} cy={53} r={16.5} fill="var(--owl-face-disc)" />
          <ellipse cx={60} cy={57} rx={16} ry={12} fill="var(--owl-face-disc)" />

          {/* Rosy-blue cheeks */}
          <ellipse cx={33} cy={61} rx={4.5} ry={2.6} fill="var(--owl-cheek)" opacity={0.85} />
          <ellipse cx={87} cy={61} rx={4.5} ry={2.6} fill="var(--owl-cheek)" opacity={0.85} />

          {/* Layer 4: Outfit clothes (below eyes/beak, over torso) */}
          {!hatOnly && (
            <OwlClothesLayer
              outfitId={outfitId}
              compact={compact}
              still={!animate}
            />
          )}

          {/* Layer 5: Eyes */}
          {effectiveEye === "lazy" && (
            <g>
              <circle cx={45} cy={54} r={7.2} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2} />
              <circle cx={75} cy={54} r={7.2} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2} />
              <circle cx={45.5} cy={55.2} r={3.6} fill="var(--owl-pupil)" />
              <circle cx={75.5} cy={55.2} r={3.6} fill="var(--owl-pupil)" />
              <circle cx={47} cy={53.6} r={1.3} fill="#FFFFFF" />
              <circle cx={77} cy={53.6} r={1.3} fill="#FFFFFF" />
              {/* Heavy lazy eyelids */}
              <path d="M37 51.5 Q45 53.5 53 51.5 L53 46 L37 46 Z" fill="var(--owl-face-disc)" />
              <path d="M67 51.5 Q75 53.5 83 51.5 L83 46 L67 46 Z" fill="var(--owl-face-disc)" />
              <path d="M37.5 51.5 Q45 53.5 52.5 51.5" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.5} strokeLinecap="round" />
              <path d="M67.5 51.5 Q75 53.5 82.5 51.5" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.5} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "blink" && (
            <g>
              <path d="M38 54 Q45 57.5 52 54" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" />
              <path d="M68 54 Q75 57.5 82 54" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "sleep" && (
            <g>
              <path d="M38 55 Q45 60 52 55" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" />
              <path d="M68 55 Q75 60 82 55" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" />
            </g>
          )}

          {effectiveEye === "yawn" && (
            <g>
              <path d="M38 53 L45 56 L52 53" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
              <path d="M68 53 L75 56 L82 53" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}

          {effectiveEye === "wide" && (
            <g>
              <circle cx={45} cy={53} r={8.5} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2.2} />
              <circle cx={75} cy={53} r={8.5} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2.2} />
              <circle cx={45} cy={53} r={4.6} fill="var(--owl-pupil)" />
              <circle cx={75} cy={53} r={4.6} fill="var(--owl-pupil)" />
              <circle cx={47} cy={51} r={1.8} fill="#FFFFFF" />
              <circle cx={77} cy={51} r={1.8} fill="#FFFFFF" />
            </g>
          )}

          {effectiveEye === "thinking" && (
            <g>
              <circle cx={45} cy={53} r={7.5} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2.1} />
              <circle cx={75} cy={53} r={7.5} fill="#FFFFFF" stroke="var(--owl-plumage-deep)" strokeWidth={2.1} />
              <circle cx={47} cy={50.5} r={3.6} fill="var(--owl-pupil)" />
              <circle cx={77} cy={50.5} r={3.6} fill="var(--owl-pupil)" />
              <circle cx={48.5} cy={49.2} r={1.3} fill="#FFFFFF" />
              <circle cx={78.5} cy={49.2} r={1.3} fill="#FFFFFF" />
              <circle cx={96} cy={28} r={2.8} fill="var(--owl-z)" opacity={0.75} />
              <circle cx={104} cy={20} r={4} fill="var(--owl-z)" opacity={0.9} />
            </g>
          )}

          {effectiveEye === "happy" && (
            <g>
              <path d="M38 55 Q45 47 52 55" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={3} strokeLinecap="round" />
              <path d="M68 55 Q75 47 82 55" fill="none" stroke="var(--owl-plumage-deep)" strokeWidth={3} strokeLinecap="round" />
            </g>
          )}

          {/* Beak */}
          {effectiveEye === "yawn" ? (
            <ellipse
              cx={60}
              cy={65}
              rx={5.5}
              ry={7.2}
              fill="#7C2D12"
              stroke="var(--owl-beak)"
              strokeWidth={2.6}
            />
          ) : effectiveEye === "wide" ? (
            <circle
              cx={60}
              cy={64}
              r={4.2}
              fill="#7C2D12"
              stroke="var(--owl-beak)"
              strokeWidth={2.4}
            />
          ) : (
            <path
              d="M54 60 L66 60 L60 68 Z"
              fill="var(--owl-beak)"
              stroke="var(--owl-beak-shadow)"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}

          {/* Layer 6: Hat (sits above head, clear of eyes & beak) */}
          <OwlHatLayer hatId={hatId} />

          {/* Layer 7: Held item (front-most; dropped under 40px or hatOnly) */}
          {!hatOnly && (
            <OwlHeldItemLayer
              outfitId={outfitId}
              compact={compact}
              still={!animate}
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

export const IteLazyOwl = memo(IteLazyOwlImpl);
export default IteLazyOwl;
