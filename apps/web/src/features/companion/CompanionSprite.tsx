"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import {
  ART, BLINK, FX_LIFETIME, IDLE, INK, REACTIONS, SLEEPING, TALK_INTERVAL_MS,
  blinkDelay, faceAt, faceShapes, fxParticles, fxShapes,
  type CompanionId, type EyeState, type FxBurst, type FxGlyph, type MouthState, type ReactionId, type Shape,
} from "@lms/companions";

export type SpriteMode = "idle" | "sleep" | "thinking" | "talking" | "drag";

export interface SpriteReaction {
  id: ReactionId;
  /** Change to replay the same reaction. */
  nonce: number;
}

interface Props {
  id: CompanionId;
  size?: number;
  mode?: SpriteMode;
  reaction?: SpriteReaction | null;
  /** Lean while dragging, in degrees. */
  tilt?: number;
  /** Grey silhouette for locked companions. */
  silhouette?: boolean;
  /** Freeze all motion (picker thumbnails, print). */
  still?: boolean;
  onReactionEnd?: () => void;
  className?: string;
  title?: string;
}

const SILHOUETTE = "#D5D9E2";
/** framer-motion measures SVG origins against each group's own box: squash from the feet. */
const ORIGIN = { originX: 0.5, originY: 1 } as const;
const ARM_L = { originX: 0.8, originY: 0.15 } as const;
const ARM_R = { originX: 0.2, originY: 0.15 } as const;

function ShapePath({ shape, clipId, silhouette }: { shape: Shape; clipId?: string; silhouette?: boolean }) {
  const fill = silhouette && shape.fill !== "none" ? SILHOUETTE : shape.fill;
  const stroke = shape.stroke === null ? "none" : silhouette ? "#BCC2CF" : shape.stroke ?? INK;
  return (
    <path
      d={shape.d}
      fill={fill}
      stroke={stroke}
      strokeWidth={shape.strokeWidth ?? 3.2}
      strokeLinejoin="round"
      strokeLinecap="round"
      opacity={shape.opacity}
      clipPath={shape.clip && clipId ? `url(#${clipId})` : undefined}
    />
  );
}

interface Particle { key: number; glyph: FxGlyph; dx: number; dy: number; delay: number; rotate: number; scale: number }

function CompanionSpriteImpl({ id, size = 96, mode = "idle", reaction, tilt = 0, silhouette, still, onReactionEnd, className, title }: Props) {
  const art = ART[id];
  const clipId = `cmp-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const reduced = useReducedMotion() || Boolean(still);
  const body = useAnimationControls();
  const armL = useAnimationControls();
  const armR = useAnimationControls();
  const [blink, setBlink] = useState(false);
  const [cue, setCue] = useState<{ eyes?: EyeState; mouth?: MouthState }>({});
  const [talkOpen, setTalkOpen] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const particleKey = useRef(0);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  };

  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; }, []);

  const emit = (burst: FxBurst) => {
    const seed = (particleKey.current % 7) + 1;
    const next = fxParticles(burst, seed).map((p) => ({ ...p, glyph: burst.glyph, key: ++particleKey.current }));
    setParticles((prev) => [...prev.slice(-12), ...next]);
    const maxDelay = Math.max(...next.map((p) => p.delay));
    later(() => setParticles((prev) => prev.filter((p) => !next.some((n) => n.key === p.key))), FX_LIFETIME + maxDelay + 50);
  };

  // Blinking: random gaps, occasional double blink. Paused while asleep.
  useEffect(() => {
    if (silhouette || still || mode === "sleep") return;
    let alive = true;
    let handle = 0;
    const schedule = () => {
      handle = window.setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        window.setTimeout(() => {
          if (!alive) return;
          setBlink(false);
          if (Math.random() < BLINK.doubleChance) {
            window.setTimeout(() => { if (alive) { setBlink(true); window.setTimeout(() => alive && setBlink(false), BLINK.closed); } }, 160);
          }
          schedule();
        }, BLINK.closed);
      }, blinkDelay());
    };
    schedule();
    return () => { alive = false; clearTimeout(handle); };
  }, [mode, silhouette, still]);

  // Talking: flap the mouth while the assistant streams.
  useEffect(() => {
    if (mode !== "talking" || silhouette) { setTalkOpen(false); return; }
    const t = window.setInterval(() => setTalkOpen((v) => !v), TALK_INTERVAL_MS);
    return () => clearInterval(t);
  }, [mode, silhouette]);

  // Ambient effects for sleep and thinking.
  useEffect(() => {
    if (silhouette || still) return;
    if (mode === "sleep") {
      emit({ glyph: "z", count: 3, pattern: "drift" });
      const t = window.setInterval(() => emit({ glyph: "z", count: 3, pattern: "drift" }), 2600);
      return () => clearInterval(t);
    }
    if (mode === "thinking") {
      emit({ glyph: "question", count: 1, pattern: "float" });
      const t = window.setInterval(() => emit({ glyph: "sparkle", count: 1, pattern: "float" }), 1400);
      return () => clearInterval(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, silhouette, still]);

  // Reactions.
  useEffect(() => {
    if (!reaction || silhouette) return;
    const spec = REACTIONS[reaction.id];
    const seconds = spec.duration / 1000;
    for (const c of spec.face) later(() => setCue(faceAt(spec, c.at)), c.at * spec.duration);
    later(() => setCue({}), spec.duration);
    for (const burst of spec.fx ?? []) later(() => emit(burst), (burst.at ?? 0) * spec.duration);
    if (reduced) {
      later(() => onReactionEnd?.(), spec.duration);
      return;
    }
    const tr = spec.track;
    const transition = { duration: seconds, times: [...tr.t], ease: "easeInOut" as const };
    const zero = tr.t.map(() => 0), one = tr.t.map(() => 1);
    void body.start({
      y: [...(tr.y ?? zero)], x: [...(tr.x ?? zero)], rotate: [...(tr.rotate ?? zero)],
      scaleX: [...(tr.scaleX ?? one)], scaleY: [...(tr.scaleY ?? one)], transition,
    }).then(() => onReactionEnd?.());
    if (tr.armL) void armL.start({ rotate: [...tr.armL], transition });
    if (tr.armR) void armR.start({ rotate: [...tr.armR], transition });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reaction?.nonce]);

  const eyes: EyeState = useMemo(() => {
    if (silhouette) return "open";
    if (cue.eyes) return cue.eyes;
    if (mode === "sleep") return "sleepy";
    if (mode === "drag") return "worried";
    if (blink) return "closed";
    return "open";
  }, [blink, cue.eyes, mode, silhouette]);

  const mouth: MouthState | undefined = cue.mouth
    ?? (mode === "talking" ? (talkOpen ? "open" : "smile") : mode === "sleep" ? "flat" : mode === "drag" ? "o" : undefined);

  const face = useMemo(() => (silhouette ? [] : faceShapes(art.face, eyes, mouth)), [art.face, eyes, mouth, silhouette]);
  const breathing = !reduced && !silhouette;
  const loop = mode === "sleep" ? SLEEPING : IDLE;
  const [fx, fy] = art.fxOrigin;

  return (
    <svg
      viewBox="-8 -10 144 144"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ overflow: "visible", display: "block" }}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <clipPath id={clipId}><path d={art.base} /></clipPath>
      </defs>
      <motion.g style={ORIGIN} animate={{ rotate: reduced ? 0 : tilt }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
        <motion.g
          style={ORIGIN}
          animate={breathing ? { scaleY: [...loop.scaleY], scaleX: [...loop.scaleX] } : { scaleY: 1, scaleX: 1 }}
          transition={breathing ? { duration: loop.duration / 1000, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
        >
          <motion.g style={ORIGIN} animate={body}>
            {art.back.map((s, i) => <ShapePath key={`b${i}`} shape={s} silhouette={silhouette} />)}
            {art.armL ? (
              <motion.g animate={armL} style={ARM_L}>
                {art.armL.shapes.map((s, i) => <ShapePath key={i} shape={s} silhouette={silhouette} />)}
              </motion.g>
            ) : null}
            {art.armR ? (
              <motion.g animate={armR} style={ARM_R}>
                {art.armR.shapes.map((s, i) => <ShapePath key={i} shape={s} silhouette={silhouette} />)}
              </motion.g>
            ) : null}
            {art.feet.map((s, i) => <ShapePath key={`f${i}`} shape={s} silhouette={silhouette} />)}
            {art.body.map((s, i) => <ShapePath key={`y${i}`} shape={s} clipId={clipId} silhouette={silhouette} />)}
            {(art.mid ?? []).map((s, i) => <ShapePath key={`m${i}`} shape={s} silhouette={silhouette} />)}
            {face.map((s, i) => <ShapePath key={`c${i}`} shape={s} />)}
            {art.front.map((s, i) => <ShapePath key={`n${i}`} shape={s} silhouette={silhouette} />)}
            {(art.overlay ?? []).map((s, i) => <ShapePath key={`o${i}`} shape={s} silhouette={silhouette} />)}
          </motion.g>
        </motion.g>
      </motion.g>
      {particles.map((p) => (
        <motion.g
          key={p.key}
          initial={{ x: fx, y: fy, opacity: 0, scale: 0.4, rotate: 0 }}
          animate={reduced
            ? { opacity: [0, 1, 0], x: fx + p.dx * 0.4, y: fy + p.dy * 0.4 }
            : { x: [fx, fx + p.dx], y: [fy, fy + p.dy], opacity: [0, 1, 1, 0], scale: [0.4, p.scale, p.scale, p.scale * 0.8], rotate: [0, p.rotate] }}
          transition={{ duration: FX_LIFETIME / 1000, delay: p.delay / 1000, ease: "easeOut" }}
        >
          {fxShapes(p.glyph).map((s, i) => <ShapePath key={i} shape={s} />)}
        </motion.g>
      ))}
    </svg>
  );
}

export const CompanionSprite = memo(CompanionSpriteImpl);
export default CompanionSprite;
