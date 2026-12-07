import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, Path } from 'react-native-svg';
import Animated, {
  Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue,
  useDerivedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import {
  ART, BLINK, FX_LIFETIME, IDLE, INK, REACTIONS, SLEEPING, TALK_INTERVAL_MS,
  blinkDelay, faceAt, faceShapes, fxParticles, fxShapes,
  type CompanionId, type EyeState, type FxBurst, type FxGlyph, type MouthState, type ReactionId, type Shape,
} from '@lms/companions';

export type SpriteMode = 'idle' | 'sleep' | 'thinking' | 'talking' | 'drag';
export interface SpriteReaction { id: ReactionId; nonce: number }

interface Props {
  id: CompanionId;
  size?: number;
  mode?: SpriteMode;
  reaction?: SpriteReaction | null;
  /** Lean in degrees (drag). */
  tilt?: SharedValue<number>;
  silhouette?: boolean;
  still?: boolean;
  onReactionEnd?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Canvas is drawn with a margin so effects and hops never clip. */
const VB_X = -8, VB_Y = -10, VB = 144;
const SILHOUETTE = '#D5D9E2';
const EASE = Easing.inOut(Easing.quad);

function ShapePaths({ shapes, clipId, silhouette }: { shapes: Shape[]; clipId?: string; silhouette?: boolean }) {
  return (
    <>
      {shapes.map((shape, i) => (
        <Path
          key={i}
          d={shape.d}
          fill={silhouette && shape.fill !== 'none' ? SILHOUETTE : shape.fill}
          stroke={shape.stroke === null ? 'none' : silhouette ? '#BCC2CF' : shape.stroke ?? INK}
          strokeWidth={shape.strokeWidth ?? 3.2}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={shape.opacity}
          clipPath={shape.clip && clipId ? `url(#${clipId})` : undefined}
        />
      ))}
    </>
  );
}

function Layer({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox={`${VB_X} ${VB_Y} ${VB} ${VB}`} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

/** Animate a value through keyframes. */
function keyframes(values: readonly number[], t: readonly number[], duration: number) {
  const steps = values.slice(1).map((v, i) =>
    withTiming(v, { duration: Math.max(1, (t[i + 1] - t[i]) * duration), easing: EASE, reduceMotion: ReduceMotion.System }));
  return withSequence(withTiming(values[0], { duration: 0 }), ...steps);
}

interface Particle { key: number; glyph: FxGlyph; dx: number; dy: number; delay: number; rotate: number; scale: number }

function FxParticle({ p, size, origin, reduced }: { p: Particle; size: number; origin: readonly [number, number]; reduced: boolean }) {
  const progress = useSharedValue(0);
  const unit = size / VB;
  useEffect(() => {
    progress.value = withDelay(p.delay, withTiming(1, { duration: FX_LIFETIME, easing: Easing.out(Easing.quad) }));
  }, [p.delay, progress]);
  const glyph = 22 * unit;
  const left = (origin[0] - VB_X) * unit - glyph / 2;
  const top = (origin[1] - VB_Y) * unit - glyph / 2;
  const travel = reduced ? 0.4 : 1;
  const style = useAnimatedStyle(() => {
    const k = progress.value;
    const opacity = k === 0 ? 0 : k < 0.2 ? k / 0.2 : k > 0.75 ? (1 - k) / 0.25 : 1;
    return {
      opacity,
      transform: [
        { translateX: p.dx * unit * k * travel },
        { translateY: p.dy * unit * k * travel },
        { rotate: `${p.rotate * k}deg` },
        { scale: reduced ? 1 : 0.4 + (p.scale - 0.4) * Math.min(1, k * 3) },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left, top, width: glyph, height: glyph }, style]}>
      <Svg width={glyph} height={glyph} viewBox="-11 -11 22 22">
        <ShapePaths shapes={fxShapes(p.glyph)} />
      </Svg>
    </Animated.View>
  );
}

function CompanionSpriteImpl({ id, size = 96, mode = 'idle', reaction, tilt, silhouette, still, onReactionEnd, style, accessibilityLabel }: Props) {
  const art = ART[id];
  const clipId = `cmp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const systemReduced = useReducedMotion();
  const reduced = systemReduced || Boolean(still);
  const unit = size / VB;

  const [blink, setBlink] = useState(false);
  const [cue, setCue] = useState<{ eyes?: EyeState; mouth?: MouthState }>({});
  const [talkOpen, setTalkOpen] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const particleKey = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; }, []);

  const breath = useSharedValue(0);
  const y = useSharedValue(0), x = useSharedValue(0), rotate = useSharedValue(0);
  const sx = useSharedValue(1), sy = useSharedValue(1);
  const armL = useSharedValue(0), armR = useSharedValue(0);

  const emit = (burst: FxBurst) => {
    const seed = (particleKey.current % 7) + 1;
    const next = fxParticles(burst, seed).map((p) => ({ ...p, glyph: burst.glyph, key: ++particleKey.current }));
    setParticles((prev) => [...prev.slice(-10), ...next]);
    const maxDelay = Math.max(...next.map((p) => p.delay));
    later(() => setParticles((prev) => prev.filter((q) => !next.some((n) => n.key === q.key))), FX_LIFETIME + maxDelay + 60);
  };

  // Breathing loop.
  useEffect(() => {
    if (reduced || silhouette) { cancelAnimation(breath); breath.value = 0; return; }
    const loop = mode === 'sleep' ? SLEEPING.duration : IDLE.duration;
    breath.value = 0;
    breath.value = withRepeat(withTiming(1, { duration: loop / 2, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(breath);
  }, [breath, mode, reduced, silhouette]);

  // Blinking.
  useEffect(() => {
    if (silhouette || still || mode === 'sleep') return;
    let alive = true;
    let handle: ReturnType<typeof setTimeout>;
    const schedule = () => {
      handle = setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        setTimeout(() => {
          if (!alive) return;
          setBlink(false);
          if (Math.random() < BLINK.doubleChance) {
            setTimeout(() => { if (alive) { setBlink(true); setTimeout(() => alive && setBlink(false), BLINK.closed); } }, 160);
          }
          schedule();
        }, BLINK.closed);
      }, blinkDelay());
    };
    schedule();
    return () => { alive = false; clearTimeout(handle); };
  }, [mode, silhouette, still]);

  // Mouth flap while talking.
  useEffect(() => {
    if (mode !== 'talking' || silhouette) { setTalkOpen(false); return; }
    const t = setInterval(() => setTalkOpen((v) => !v), TALK_INTERVAL_MS);
    return () => clearInterval(t);
  }, [mode, silhouette]);

  // Ambient effects.
  useEffect(() => {
    if (silhouette || still) return;
    if (mode === 'sleep') {
      emit({ glyph: 'z', count: 3, pattern: 'drift' });
      const t = setInterval(() => emit({ glyph: 'z', count: 3, pattern: 'drift' }), 2600);
      return () => clearInterval(t);
    }
    if (mode === 'thinking') {
      emit({ glyph: 'question', count: 1, pattern: 'float' });
      const t = setInterval(() => emit({ glyph: 'sparkle', count: 1, pattern: 'float' }), 1400);
      return () => clearInterval(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, silhouette, still]);

  // Reactions.
  useEffect(() => {
    if (!reaction || silhouette) return;
    const spec = REACTIONS[reaction.id];
    for (const c of spec.face) later(() => setCue(faceAt(spec, c.at)), c.at * spec.duration);
    later(() => { setCue({}); onReactionEnd?.(); }, spec.duration);
    for (const burst of spec.fx ?? []) later(() => emit(burst), (burst.at ?? 0) * spec.duration);
    if (reduced) return;
    const tr = spec.track, d = spec.duration;
    if (tr.y) y.value = keyframes(tr.y, tr.t, d);
    if (tr.x) x.value = keyframes(tr.x, tr.t, d);
    if (tr.rotate) rotate.value = keyframes(tr.rotate, tr.t, d);
    if (tr.scaleX) sx.value = keyframes(tr.scaleX, tr.t, d);
    if (tr.scaleY) sy.value = keyframes(tr.scaleY, tr.t, d);
    if (tr.armL) armL.value = keyframes(tr.armL, tr.t, d);
    if (tr.armR) armR.value = keyframes(tr.armR, tr.t, d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reaction?.nonce]);

  const eyes: EyeState = silhouette ? 'open'
    : cue.eyes ?? (mode === 'sleep' ? 'sleepy' : mode === 'drag' ? 'worried' : blink ? 'closed' : 'open');
  const mouth: MouthState | undefined = cue.mouth
    ?? (mode === 'talking' ? (talkOpen ? 'open' : 'smile') : mode === 'sleep' ? 'flat' : mode === 'drag' ? 'o' : undefined);
  const face = useMemo(() => (silhouette ? [] : faceShapes(art.face, eyes, mouth)), [art.face, eyes, mouth, silhouette]);

  const sleeping = mode === 'sleep';
  const lean = useDerivedValue(() => withSpring(tilt ? tilt.value : 0, { stiffness: 260, damping: 18 }));
  const outerStyle = useAnimatedStyle(() => {
    const k = breath.value;
    const amp = sleeping ? SLEEPING.scaleY[1] - 1 : IDLE.scaleY[1] - 1;
    const ampX = sleeping ? 1 - SLEEPING.scaleX[1] : 1 - IDLE.scaleX[1];
    return {
      transform: [
        { rotate: `${lean.value}deg` },
        { scaleX: 1 - ampX * k },
        { scaleY: 1 + amp * k },
      ],
    };
  });
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value * unit },
      { translateY: y.value * unit },
      { rotate: `${rotate.value}deg` },
      { scaleX: sx.value },
      { scaleY: sy.value },
    ],
  }));
  const armLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armL.value}deg` }] }));
  const armRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armR.value}deg` }] }));

  const pivot = (p: readonly [number, number]) => `${(p[0] - VB_X) * unit}px ${(p[1] - VB_Y) * unit}px`;
  // Feet line in view units, used as the squash origin.
  const ground = `50% ${((118 - VB_Y) / VB) * 100}%`;

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      pointerEvents="none"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ground }, outerStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ground }, bodyStyle]}>
          <Layer size={size}><ShapePaths shapes={art.back} silhouette={silhouette} /></Layer>
          {art.armL ? (
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: pivot(art.armL.pivot) }, armLStyle]}>
              <Layer size={size}><ShapePaths shapes={art.armL.shapes} silhouette={silhouette} /></Layer>
            </Animated.View>
          ) : null}
          {art.armR ? (
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: pivot(art.armR.pivot) }, armRStyle]}>
              <Layer size={size}><ShapePaths shapes={art.armR.shapes} silhouette={silhouette} /></Layer>
            </Animated.View>
          ) : null}
          <Layer size={size}>
            <Defs>
              <ClipPath id={clipId}><Path d={art.base} /></ClipPath>
            </Defs>
            <ShapePaths shapes={art.feet} silhouette={silhouette} />
            <ShapePaths shapes={art.body} clipId={clipId} silhouette={silhouette} />
            <ShapePaths shapes={art.mid ?? []} silhouette={silhouette} />
            <ShapePaths shapes={face} />
            <ShapePaths shapes={art.front} silhouette={silhouette} />
            <ShapePaths shapes={art.overlay ?? []} silhouette={silhouette} />
          </Layer>
        </Animated.View>
      </Animated.View>
      {particles.map((p) => <FxParticle key={p.key} p={p} size={size} origin={art.fxOrigin} reduced={reduced} />)}
    </View>
  );
}

export const CompanionSprite = memo(CompanionSpriteImpl);
export default CompanionSprite;
