/**
 * Platform-neutral animation specs. Web plays them with framer-motion
 * keyframes; mobile turns them into Reanimated withSequence timings.
 * Each track is sampled at `t` (0–1 fractions of `duration`).
 */
import type { CompanionId } from "./catalog";
import type { EyeState, FxGlyph, MouthState } from "./art";

export interface Track {
  t: readonly number[];
  y?: readonly number[];
  x?: readonly number[];
  rotate?: readonly number[];
  scaleX?: readonly number[];
  scaleY?: readonly number[];
  armL?: readonly number[];
  armR?: readonly number[];
}

export interface FaceCue {
  /** 0–1 fraction of the reaction. */
  at: number;
  eyes?: EyeState;
  mouth?: MouthState;
}

export interface FxBurst {
  glyph: FxGlyph;
  count: number;
  /** 0–1 fraction when the burst starts. */
  at?: number;
  /** Spread pattern. */
  pattern?: "float" | "burst" | "drift";
}

export interface Reaction {
  id: ReactionId;
  duration: number;
  track: Track;
  face: readonly FaceCue[];
  fx?: readonly FxBurst[];
  /** Short line style hint for the speech bubble. */
  say?: boolean;
}

export type ReactionId =
  | "hop" | "spin" | "giggle" | "love" | "surprise" | "wave"
  | "snack" | "nap" | "twinkle" | "bloom" | "shiver" | "waddle"
  | "celebrate" | "drop";

const eased = (t: number[]) => t;

export const REACTIONS: Record<ReactionId, Reaction> = {
  hop: {
    id: "hop", duration: 760,
    track: { t: eased([0, 0.16, 0.46, 0.7, 0.86, 1]), y: [0, 3, -26, 0, -5, 0], scaleX: [1, 1.14, 0.9, 1.16, 0.98, 1], scaleY: [1, 0.84, 1.12, 0.82, 1.04, 1] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "sparkle", count: 2, at: 0.4, pattern: "burst" }], say: true,
  },
  spin: {
    id: "spin", duration: 900,
    track: { t: [0, 0.15, 0.35, 0.55, 0.75, 1], scaleX: [1, 0.06, -1.04, -1.04, 0.06, 1], scaleY: [1, 1.04, 1.06, 1.06, 1.04, 1], y: [0, -8, -14, -14, -8, 0] },
    face: [{ at: 0, eyes: "squint", mouth: "open" }, { at: 0.96, eyes: "open" }],
    fx: [{ glyph: "sparkle", count: 3, at: 0.75, pattern: "burst" }], say: true,
  },
  giggle: {
    id: "giggle", duration: 820,
    track: { t: [0, 0.14, 0.3, 0.46, 0.62, 0.8, 1], rotate: [0, -9, 9, -7, 6, -3, 0], scaleY: [1, 0.95, 1, 0.95, 1, 0.97, 1] },
    face: [{ at: 0, eyes: "squint", mouth: "open" }, { at: 0.94, eyes: "open" }],
    fx: [{ glyph: "note", count: 2, at: 0.1, pattern: "float" }], say: true,
  },
  love: {
    id: "love", duration: 1150,
    track: { t: [0, 0.2, 0.4, 0.6, 0.8, 1], scaleX: [1, 1.1, 0.98, 1.08, 0.99, 1], scaleY: [1, 1.1, 0.98, 1.08, 0.99, 1], y: [0, -3, 0, -2, 0, 0] },
    face: [{ at: 0, eyes: "happy", mouth: "cat" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "heart", count: 3, at: 0.05, pattern: "float" }], say: true,
  },
  surprise: {
    id: "surprise", duration: 900,
    track: { t: [0, 0.12, 0.4, 0.7, 1], y: [0, 2, -12, 0, 0], scaleY: [1, 0.86, 1.16, 0.96, 1], scaleX: [1, 1.1, 0.9, 1.03, 1] },
    face: [{ at: 0, eyes: "surprised", mouth: "o" }, { at: 0.85, eyes: "open" }],
    fx: [{ glyph: "exclaim", count: 1, at: 0.08, pattern: "float" }],
  },
  wave: {
    id: "wave", duration: 1100,
    track: { t: [0, 0.2, 0.4, 0.6, 0.8, 1], armR: [0, -55, -25, -55, -25, 0], rotate: [0, 3, 2, 3, 2, 0] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "sparkle", count: 1, at: 0.2, pattern: "float" }], say: true,
  },
  snack: {
    id: "snack", duration: 1200,
    track: { t: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], scaleY: [1, 0.93, 1, 0.93, 1, 0.95, 1], scaleX: [1, 1.05, 1, 1.05, 1, 1.03, 1] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.15, mouth: "cat" }, { at: 0.3, mouth: "open" }, { at: 0.45, mouth: "cat" }, { at: 0.6, mouth: "open" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "heart", count: 1, at: 0.7, pattern: "float" }], say: true,
  },
  nap: {
    id: "nap", duration: 2400,
    track: { t: [0, 0.2, 0.5, 0.8, 1], scaleY: [1, 0.9, 0.93, 0.9, 1], scaleX: [1, 1.06, 1.04, 1.06, 1], y: [0, 3, 2, 3, 0] },
    face: [{ at: 0, eyes: "sleepy", mouth: "flat" }, { at: 0.92, eyes: "open" }],
    fx: [{ glyph: "z", count: 3, at: 0.1, pattern: "drift" }],
  },
  twinkle: {
    id: "twinkle", duration: 1000,
    track: { t: [0, 0.25, 0.5, 0.75, 1], rotate: [0, -14, 12, -6, 0], scaleX: [1, 1.06, 1.06, 1.02, 1], scaleY: [1, 1.06, 1.06, 1.02, 1] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "star", count: 4, at: 0.15, pattern: "burst" }], say: true,
  },
  bloom: {
    id: "bloom", duration: 950,
    track: { t: [0, 0.2, 0.5, 0.75, 1], scaleY: [1, 0.88, 1.14, 0.96, 1], scaleX: [1, 1.1, 0.92, 1.02, 1], y: [0, 2, -6, 0, 0] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "heart", count: 2, at: 0.45, pattern: "burst" }], say: true,
  },
  shiver: {
    id: "shiver", duration: 900,
    track: { t: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 1], x: [0, -2.5, 2.5, -2.5, 2.5, -2, 2, -1, 0], scaleY: [1, 0.96, 0.96, 0.96, 0.96, 0.97, 0.98, 0.99, 1] },
    face: [{ at: 0, eyes: "squint", mouth: "cat" }, { at: 0.9, eyes: "open" }],
    fx: [{ glyph: "snow", count: 3, at: 0.05, pattern: "drift" }], say: true,
  },
  waddle: {
    id: "waddle", duration: 1100,
    track: { t: [0, 0.2, 0.4, 0.6, 0.8, 1], rotate: [0, -10, 10, -10, 8, 0], y: [0, -3, 0, -3, 0, 0], armL: [0, 20, 0, 20, 0, 0], armR: [0, 0, -20, 0, -20, 0] },
    face: [{ at: 0, eyes: "happy", mouth: "smile" }, { at: 0.95, eyes: "open" }],
    fx: [{ glyph: "heart", count: 1, at: 0.6, pattern: "float" }], say: true,
  },
  celebrate: {
    id: "celebrate", duration: 1500,
    track: { t: [0, 0.1, 0.3, 0.45, 0.6, 0.8, 1], y: [0, 3, -28, 0, -18, 0, 0], scaleY: [1, 0.82, 1.14, 0.84, 1.1, 0.94, 1], scaleX: [1, 1.16, 0.9, 1.16, 0.92, 1.04, 1], rotate: [0, 0, -8, 0, 8, 0, 0], armL: [0, 0, 40, 0, 40, 0, 0], armR: [0, 0, -40, 0, -40, 0, 0] },
    face: [{ at: 0, eyes: "happy", mouth: "open" }, { at: 0.97, eyes: "open" }],
    fx: [{ glyph: "sparkle", count: 5, at: 0.25, pattern: "burst" }, { glyph: "star", count: 3, at: 0.55, pattern: "burst" }],
  },
  drop: {
    id: "drop", duration: 520,
    track: { t: [0, 0.3, 0.6, 1], scaleX: [1.2, 0.92, 1.05, 1], scaleY: [0.8, 1.1, 0.97, 1] },
    face: [{ at: 0, eyes: "squint", mouth: "open" }, { at: 0.8, eyes: "open" }],
  },
};

/** Tap reactions shared by everyone. */
const COMMON: readonly ReactionId[] = ["hop", "spin", "giggle", "love", "surprise", "wave"];

/** Each companion's signature reactions (played more often). */
export const SIGNATURE: Record<CompanionId, readonly ReactionId[]> = {
  pompom: ["snack", "hop"],
  mochino: ["bloom", "love"],
  sproutty: ["bloom", "hop"],
  nyanko: ["nap", "giggle"],
  berrybloom: ["bloom", "love"],
  momo: ["twinkle", "spin"],
  pudgemo: ["waddle", "love"],
  frosti: ["shiver", "twinkle"],
  mochilune: ["nap", "twinkle"],
};

/** Picks a tap reaction, avoiding an immediate repeat. Signatures are 2× as likely. */
export function nextReaction(id: CompanionId, previous?: ReactionId | null, random = Math.random): Reaction {
  const pool = [...COMMON, ...SIGNATURE[id], ...SIGNATURE[id]].filter((r) => r !== previous);
  return REACTIONS[pool[Math.floor(random() * pool.length) % pool.length]];
}

/** Looping idle breathing (ms per cycle). */
export const IDLE = {
  duration: 3200,
  scaleY: [1, 1.035, 1] as const,
  scaleX: [1, 0.985, 1] as const,
  y: [0, -1.2, 0] as const,
  /** Gentle sway used by some companions. */
  sway: [-1.6, 1.6] as const,
};

export const SLEEPING = { duration: 4200, scaleY: [1, 1.05, 1] as const, scaleX: [1, 0.97, 1] as const };

/** Blink timing: random gap, short close, sometimes a double blink. */
export const BLINK = { minGap: 2400, maxGap: 5200, closed: 130, doubleChance: 0.2 };

/** Idle before the companion dozes off. */
export const SLEEP_AFTER_MS = 60_000;

/** Mouth flap rate while the assistant streams. */
export const TALK_INTERVAL_MS = 120;

export function blinkDelay(random = Math.random): number {
  return BLINK.minGap + random() * (BLINK.maxGap - BLINK.minGap);
}

/** Drag tilt from horizontal velocity (px/s) → degrees. */
export function dragTilt(velocityX: number): number {
  return Math.max(-14, Math.min(14, velocityX / 90));
}

/** Face at time `fraction` of a reaction. */
export function faceAt(reaction: Reaction, fraction: number): { eyes?: EyeState; mouth?: MouthState } {
  let eyes: EyeState | undefined;
  let mouth: MouthState | undefined;
  for (const cue of reaction.face) {
    if (cue.at <= fraction) {
      if (cue.eyes) eyes = cue.eyes;
      if (cue.mouth) mouth = cue.mouth;
    }
  }
  return { eyes, mouth };
}

/** Deterministic fx particle paths for a burst (units are canvas units). */
export function fxParticles(burst: FxBurst, seed = 1): Array<{ dx: number; dy: number; delay: number; rotate: number; scale: number }> {
  const out = [];
  for (let i = 0; i < burst.count; i++) {
    const k = burst.count === 1 ? 0.5 : i / (burst.count - 1);
    const wobble = Math.sin((i + 1) * 12.9898 * seed) * 0.5 + 0.5;
    switch (burst.pattern ?? "float") {
      case "burst": {
        const a = -Math.PI * (0.15 + 0.7 * k);
        out.push({ dx: Math.cos(a) * (30 + wobble * 12), dy: Math.sin(a) * (30 + wobble * 12), delay: i * 40, rotate: (wobble - 0.5) * 60, scale: 0.8 + wobble * 0.4 });
        break;
      }
      case "drift":
        out.push({ dx: 10 + i * 9, dy: -24 - i * 12, delay: i * 380, rotate: (wobble - 0.5) * 30, scale: 0.7 + i * 0.15 });
        break;
      default:
        out.push({ dx: (k - 0.5) * 36 + (wobble - 0.5) * 8, dy: -30 - wobble * 14, delay: i * 140, rotate: (wobble - 0.5) * 30, scale: 0.85 + wobble * 0.3 });
    }
  }
  return out;
}

/** How long fx particles live (ms). */
export const FX_LIFETIME = 900;
