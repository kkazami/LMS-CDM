import React, { memo, useEffect, useState } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  View,
  type AppStateStatus,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Text } from '../ui/Text';
import { iteInk, iteTint } from '../../lib/ite-design';

export type IteOwlMood =
  | 'idle'
  | 'sleep'
  | 'drag'
  | 'thinking'
  | 'happy';

type TransientCue = 'none' | 'blink' | 'yawn';

export interface IteLazyOwlProps {
  size?: number;
  mood?: IteOwlMood;
  /** Incrementing token to trigger a wake/hop reaction without changing mood. */
  wakeNonce?: number;
  /** Velocity-driven lean in degrees during dragging. */
  tilt?: SharedValue<number>;
  /** Render completely static (used in reduced-motion or static badges). */
  still?: boolean;
  isDark?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const SLEEP_Z_OFFSETS = [
  { delay: 0, startX: 0.72, driftX: 0.14, scale: 0.8 },
  { delay: 750, startX: 0.78, driftX: 0.2, scale: 1.0 },
  { delay: 1500, startX: 0.68, driftX: 0.16, scale: 0.68 },
] as const;

function FloatingZ({
  size,
  delay,
  startX,
  driftX,
  scale,
  active,
  color,
}: {
  size: number;
  delay: number;
  startX: number;
  driftX: number;
  scale: number;
  active: boolean;
  color: string;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }
    progress.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, {
          duration: 2400,
          easing: Easing.out(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        false
      )
    );
    return () => cancelAnimation(progress);
  }, [active, delay, progress]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const opacity = p < 0.15 ? p / 0.15 : p > 0.72 ? (1 - p) / 0.28 : 0.9;
    return {
      opacity: active ? opacity : 0,
      transform: [
        { translateX: driftX * size * p },
        { translateY: -size * 0.42 * p },
        { scale: (0.55 + 0.45 * p) * scale },
      ],
    };
  });

  const glyphSize = Math.max(10, Math.round(size * 0.2));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.floatingZ,
        {
          left: startX * size,
          top: size * 0.14,
          width: glyphSize,
          height: glyphSize,
        },
        animStyle,
      ]}
    >
      <Svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16">
        <Path
          d="M3 4 H13 L3 12 H13"
          fill="none"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

function IteLazyOwlImpl({
  size = 64,
  mood = 'idle',
  wakeNonce = 0,
  tilt,
  still = false,
  isDark = false,
  style,
  accessibilityLabel,
}: IteLazyOwlProps) {
  const systemReduced = useReducedMotion();
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === 'active'
  );
  const [cue, setCue] = useState<TransientCue>('none');

  const animate = !still && !systemReduced && appActive;

  // Pause all animations & timers when app is backgrounded or inactive.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, []);

  // Reanimated shared values (all UI thread).
  const breath = useSharedValue(0);
  const bounceY = useSharedValue(0);
  const bodyScaleX = useSharedValue(1);
  const bodyScaleY = useSharedValue(1);
  const headTilt = useSharedValue(0);
  const wingL = useSharedValue(0);
  const wingR = useSharedValue(0);

  // Slow breathing while idle/asleep; cancelled cleanly on background or reduced motion.
  useEffect(() => {
    if (!animate) {
      cancelAnimation(breath);
      breath.value = 0;
      return;
    }
    const halfCycle = mood === 'sleep' ? 2600 : mood === 'thinking' ? 1400 : 1850;
    breath.value = 0;
    breath.value = withRepeat(
      withTiming(1, {
        duration: halfCycle,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true
    );
    return () => cancelAnimation(breath);
  }, [animate, breath, mood]);

  // Mood transitions: drag bounce, thinking tilt, happy wing flap, sleep slump.
  useEffect(() => {
    if (!animate) {
      cancelAnimation(bounceY);
      cancelAnimation(bodyScaleX);
      cancelAnimation(bodyScaleY);
      cancelAnimation(headTilt);
      cancelAnimation(wingL);
      cancelAnimation(wingR);
      bounceY.value = 0;
      bodyScaleX.value = 1;
      bodyScaleY.value = 1;
      headTilt.value = mood === 'sleep' ? -6 : mood === 'thinking' ? 7 : 0;
      wingL.value = 0;
      wingR.value = 0;
      return;
    }

    if (mood === 'drag') {
      // Small upward bounce & wide-eyed perk when picked up.
      bounceY.value = withSequence(
        withSpring(-6, { damping: 12, stiffness: 280 }),
        withSpring(0, { damping: 14, stiffness: 220 })
      );
      bodyScaleX.value = withSequence(
        withTiming(0.94, { duration: 110 }),
        withSpring(1, { damping: 14, stiffness: 240 })
      );
      bodyScaleY.value = withSequence(
        withTiming(1.07, { duration: 110 }),
        withSpring(1, { damping: 14, stiffness: 240 })
      );
      wingL.value = withTiming(-18, { duration: 160 });
      wingR.value = withTiming(18, { duration: 160 });
      headTilt.value = withTiming(0, { duration: 160 });
      return;
    }

    if (mood === 'happy') {
      // Cheerful double wing flap + gentle hop when a reply arrives.
      bounceY.value = withSequence(
        withTiming(-7, { duration: 150, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 11, stiffness: 220 })
      );
      wingL.value = withSequence(
        withTiming(-34, { duration: 130 }),
        withTiming(-4, { duration: 130 }),
        withTiming(-28, { duration: 130 }),
        withTiming(0, { duration: 180 })
      );
      wingR.value = withSequence(
        withTiming(34, { duration: 130 }),
        withTiming(4, { duration: 130 }),
        withTiming(28, { duration: 130 }),
        withTiming(0, { duration: 180 })
      );
      headTilt.value = withSequence(
        withTiming(5, { duration: 160 }),
        withTiming(-4, { duration: 160 }),
        withTiming(0, { duration: 180 })
      );
      return;
    }

    if (mood === 'thinking') {
      headTilt.value = withRepeat(
        withSequence(
          withTiming(8, { duration: 900, easing: Easing.inOut(Easing.quad) }),
          withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        true
      );
      wingL.value = withTiming(-6, { duration: 240 });
      wingR.value = withTiming(6, { duration: 240 });
      bounceY.value = withTiming(0, { duration: 200 });
      return () => cancelAnimation(headTilt);
    }

    if (mood === 'sleep') {
      headTilt.value = withTiming(-7, { duration: 600 });
      wingL.value = withTiming(4, { duration: 400 });
      wingR.value = withTiming(-4, { duration: 400 });
      bounceY.value = withTiming(1.5, { duration: 500 });
      return;
    }

    // Idle settle
    headTilt.value = withTiming(0, { duration: 260 });
    wingL.value = withTiming(0, { duration: 260 });
    wingR.value = withTiming(0, { duration: 260 });
    bounceY.value = withSpring(0, { damping: 16, stiffness: 220 });
  }, [animate, bodyScaleX, bodyScaleY, bounceY, headTilt, mood, wingL, wingR]);

  // Wake-up hop when touched.
  useEffect(() => {
    if (!animate || wakeNonce === 0) return;
    bounceY.value = withSequence(
      withTiming(-5, { duration: 110, easing: Easing.out(Easing.quad) }),
      withSpring(0, { damping: 12, stiffness: 260 })
    );
    wingL.value = withSequence(
      withTiming(-16, { duration: 110 }),
      withTiming(0, { duration: 180 })
    );
    wingR.value = withSequence(
      withTiming(16, { duration: 110 }),
      withTiming(0, { duration: 180 })
    );
  }, [animate, bounceY, wakeNonce, wingL, wingR]);

  // Slow languid blinks & occasional yawn while idle.
  useEffect(() => {
    if (!animate || mood !== 'idle') {
      setCue('none');
      return;
    }

    let alive = true;
    let blinkTimer: ReturnType<typeof setTimeout> | null = null;
    let blinkEndTimer: ReturnType<typeof setTimeout> | null = null;
    let yawnTimer: ReturnType<typeof setTimeout> | null = null;
    let yawnEndTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleBlink = () => {
      const wait = 4200 + Math.floor(Math.random() * 3400);
      blinkTimer = setTimeout(() => {
        if (!alive) return;
        setCue((curr) => (curr === 'none' ? 'blink' : curr));
        blinkEndTimer = setTimeout(() => {
          if (!alive) return;
          setCue((curr) => (curr === 'blink' ? 'none' : curr));
          scheduleBlink();
        }, 250);
      }, wait);
    };

    const scheduleYawn = () => {
      const wait = 20000 + Math.floor(Math.random() * 14000);
      yawnTimer = setTimeout(() => {
        if (!alive) return;
        setCue('yawn');
        bodyScaleY.value = withSequence(
          withTiming(1.06, { duration: 480, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.98, { duration: 360 }),
          withTiming(1, { duration: 260 })
        );
        bodyScaleX.value = withSequence(
          withTiming(0.96, { duration: 480, easing: Easing.inOut(Easing.quad) }),
          withTiming(1.02, { duration: 360 }),
          withTiming(1, { duration: 260 })
        );
        yawnEndTimer = setTimeout(() => {
          if (!alive) return;
          setCue('none');
          scheduleYawn();
        }, 1200);
      }, wait);
    };

    scheduleBlink();
    scheduleYawn();

    return () => {
      alive = false;
      if (blinkTimer) clearTimeout(blinkTimer);
      if (blinkEndTimer) clearTimeout(blinkEndTimer);
      if (yawnTimer) clearTimeout(yawnTimer);
      if (yawnEndTimer) clearTimeout(yawnEndTimer);
    };
  }, [animate, bodyScaleX, bodyScaleY, mood]);

  const lean = useDerivedValue(() =>
    withSpring(tilt ? tilt.value : 0, { damping: 18, stiffness: 250 })
  );

  const bodyAnimStyle = useAnimatedStyle(() => {
    const b = breath.value;
    const breathAmpY = mood === 'sleep' ? 0.045 : 0.03;
    const breathAmpX = mood === 'sleep' ? 0.032 : 0.02;
    return {
      transform: [
        { translateY: bounceY.value },
        { rotate: `${lean.value + headTilt.value}deg` },
        { scaleX: bodyScaleX.value * (1 + breathAmpX * b) },
        { scaleY: bodyScaleY.value * (1 - breathAmpY * b) },
      ],
    };
  });

  const leftWingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${wingL.value}deg` }],
  }));

  const rightWingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${wingR.value}deg` }],
  }));

  // ITE Blue owl palette (WCAG-friendly on both light and dark canvases)
  const plumage = isDark ? '#2563EB' : '#1E40AF';
  const plumageDeep = isDark ? '#1D4ED8' : '#172554';
  const wingFill = isDark ? '#1E3A8A' : '#1E3A8A';
  const faceDisc = isDark ? '#E0EEFF' : '#EFF6FF';
  const belly = isDark ? '#DBEAFE' : '#DBEAFE';
  const featherLine = isDark ? '#93C5FD' : '#93C5FD';
  const beak = '#F59E0B';
  const beakShadow = '#D97706';
  const pupil = '#0F172A';
  const cheek = isDark ? '#93C5FD' : '#BFDBFE';
  const zColor = iteInk(isDark);

  const effectiveEye =
    mood === 'sleep'
      ? 'sleep'
      : mood === 'drag'
        ? 'wide'
        : mood === 'happy'
          ? 'happy'
          : mood === 'thinking'
            ? 'thinking'
            : cue === 'yawn'
              ? 'yawn'
              : cue === 'blink'
                ? 'blink'
                : 'lazy';

  return (
    <View
      style={[styles.root, { width: size, height: size }, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      pointerEvents="none"
    >
      <Animated.View style={[StyleSheet.absoluteFill, bodyAnimStyle]}>
        {/* Left wing */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: `${size * 0.25}px ${size * 0.56}px` },
            leftWingStyle,
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 120 120">
            <Path
              d="M27 56 C12 62 10 83 22 93 C28 96 34 89 34 78 Z"
              fill={wingFill}
              stroke={plumageDeep}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

        {/* Right wing */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: `${size * 0.75}px ${size * 0.56}px` },
            rightWingStyle,
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 120 120">
            <Path
              d="M93 56 C108 62 110 83 98 93 C92 96 86 89 86 78 Z"
              fill={wingFill}
              stroke={plumageDeep}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

        {/* Main owl body, face, eyes, and beak */}
        <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
          {/* Little perched feet */}
          <Path
            d="M44 103 L41 110 M48 104 L48 111 M52 103 L54 109"
            stroke={beakShadow}
            strokeWidth={3.6}
            strokeLinecap="round"
          />
          <Path
            d="M68 103 L66 109 M72 104 L72 111 M76 103 L79 110"
            stroke={beakShadow}
            strokeWidth={3.6}
            strokeLinecap="round"
          />

          {/* Ear tufts */}
          <Path
            d="M31 35 L23 17 L44 26 Z"
            fill={plumage}
            stroke={plumageDeep}
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <Path
            d="M89 35 L97 17 L76 26 Z"
            fill={plumage}
            stroke={plumageDeep}
            strokeWidth={3}
            strokeLinejoin="round"
          />

          {/* Plump round owl body */}
          <Ellipse
            cx={60}
            cy={66}
            rx={37}
            ry={39}
            fill={plumage}
            stroke={plumageDeep}
            strokeWidth={3.2}
          />

          {/* Soft belly patch */}
          <Ellipse cx={60} cy={81} rx={22} ry={20} fill={belly} />
          <Path
            d="M49 78 Q53 82 57 78 M63 78 Q67 82 71 78 M55 86 Q60 90 65 86"
            fill="none"
            stroke={featherLine}
            strokeWidth={2.4}
            strokeLinecap="round"
          />

          {/* Facial disc (twin soft owl eye circles merged) */}
          <Circle cx={45} cy={53} r={16.5} fill={faceDisc} />
          <Circle cx={75} cy={53} r={16.5} fill={faceDisc} />
          <Ellipse cx={60} cy={57} rx={16} ry={12} fill={faceDisc} />

          {/* Rosy-blue cheeks */}
          <Ellipse cx={33} cy={61} rx={4.5} ry={2.6} fill={cheek} opacity={0.85} />
          <Ellipse cx={87} cy={61} rx={4.5} ry={2.6} fill={cheek} opacity={0.85} />

          {/* Eyes */}
          {effectiveEye === 'lazy' && (
            <G>
              <Circle cx={45} cy={54} r={7.2} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2} />
              <Circle cx={75} cy={54} r={7.2} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2} />
              <Circle cx={45.5} cy={55.2} r={3.6} fill={pupil} />
              <Circle cx={75.5} cy={55.2} r={3.6} fill={pupil} />
              <Circle cx={47} cy={53.6} r={1.3} fill="#FFFFFF" />
              <Circle cx={77} cy={53.6} r={1.3} fill="#FFFFFF" />
              {/* Heavy lazy eyelids */}
              <Path d="M37 51.5 Q45 53.5 53 51.5 L53 46 L37 46 Z" fill={faceDisc} />
              <Path d="M67 51.5 Q75 53.5 83 51.5 L83 46 L67 46 Z" fill={faceDisc} />
              <Path d="M37.5 51.5 Q45 53.5 52.5 51.5" fill="none" stroke={plumageDeep} strokeWidth={2.5} strokeLinecap="round" />
              <Path d="M67.5 51.5 Q75 53.5 82.5 51.5" fill="none" stroke={plumageDeep} strokeWidth={2.5} strokeLinecap="round" />
            </G>
          )}

          {effectiveEye === 'blink' && (
            <G>
              <Path d="M38 54 Q45 57.5 52 54" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" />
              <Path d="M68 54 Q75 57.5 82 54" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" />
            </G>
          )}

          {effectiveEye === 'sleep' && (
            <G>
              <Path d="M38 55 Q45 60 52 55" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" />
              <Path d="M68 55 Q75 60 82 55" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" />
            </G>
          )}

          {effectiveEye === 'yawn' && (
            <G>
              <Path d="M38 53 L45 56 L52 53" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
              <Path d="M68 53 L75 56 L82 53" fill="none" stroke={plumageDeep} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          )}

          {effectiveEye === 'wide' && (
            <G>
              <Circle cx={45} cy={53} r={8.5} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2.2} />
              <Circle cx={75} cy={53} r={8.5} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2.2} />
              <Circle cx={45} cy={53} r={4.6} fill={pupil} />
              <Circle cx={75} cy={53} r={4.6} fill={pupil} />
              <Circle cx={47} cy={51} r={1.8} fill="#FFFFFF" />
              <Circle cx={77} cy={51} r={1.8} fill="#FFFFFF" />
            </G>
          )}

          {effectiveEye === 'thinking' && (
            <G>
              <Circle cx={45} cy={53} r={7.5} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2.1} />
              <Circle cx={75} cy={53} r={7.5} fill="#FFFFFF" stroke={plumageDeep} strokeWidth={2.1} />
              <Circle cx={47} cy={50.5} r={3.6} fill={pupil} />
              <Circle cx={77} cy={50.5} r={3.6} fill={pupil} />
              <Circle cx={48.5} cy={49.2} r={1.3} fill="#FFFFFF" />
              <Circle cx={78.5} cy={49.2} r={1.3} fill="#FFFFFF" />
              {/* Subtle thought dots */}
              <Circle cx={96} cy={28} r={2.8} fill={zColor} opacity={0.75} />
              <Circle cx={104} cy={20} r={4} fill={zColor} opacity={0.9} />
            </G>
          )}

          {effectiveEye === 'happy' && (
            <G>
              <Path d="M38 55 Q45 47 52 55" fill="none" stroke={plumageDeep} strokeWidth={3} strokeLinecap="round" />
              <Path d="M68 55 Q75 47 82 55" fill="none" stroke={plumageDeep} strokeWidth={3} strokeLinecap="round" />
            </G>
          )}

          {/* Beak */}
          {effectiveEye === 'yawn' ? (
            <Ellipse
              cx={60}
              cy={65}
              rx={5.5}
              ry={7.2}
              fill="#7C2D12"
              stroke={beak}
              strokeWidth={2.6}
            />
          ) : effectiveEye === 'wide' ? (
            <Circle
              cx={60}
              cy={64}
              r={4.2}
              fill="#7C2D12"
              stroke={beak}
              strokeWidth={2.4}
            />
          ) : (
            <Path
              d="M54 60 L66 60 L60 68 Z"
              fill={beak}
              stroke={beakShadow}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
        </Svg>
      </Animated.View>

      {/* Floating Z's when asleep */}
      {mood === 'sleep' &&
        SLEEP_Z_OFFSETS.map((item, idx) => (
          <FloatingZ
            key={idx}
            size={size}
            delay={item.delay}
            startX={item.startX}
            driftX={item.driftX}
            scale={item.scale}
            active={animate && mood === 'sleep'}
            color={zColor}
          />
        ))}
    </View>
  );
}

export const IteLazyOwl = memo(IteLazyOwlImpl);

/**
 * Temporary dev-only animation state switcher for Commit 1 verification.
 * Removed before Commit 4 per design decision #2.
 */
export function IteLazyOwlDevPreview({ isDark = false }: { isDark?: boolean }) {
  const [mood, setMood] = useState<IteOwlMood>('idle');
  const [wakeNonce, setWakeNonce] = useState(0);

  if (!__DEV__) return null;

  const moods: readonly IteOwlMood[] = ['idle', 'sleep', 'drag', 'thinking', 'happy'];
  const accent = iteInk(isDark);
  const tint = iteTint(isDark);

  return (
    <View style={styles.previewWrap}>
      <IteLazyOwl size={96} mood={mood} wakeNonce={wakeNonce} isDark={isDark} />
      <View style={styles.previewRow}>
        {moods.map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMood(m);
              if (m === 'idle') setWakeNonce((n) => n + 1);
            }}
            style={[
              styles.previewChip,
              {
                backgroundColor: mood === m ? accent : tint,
              },
            ]}
          >
            <Text style={{ color: mood === m ? '#FFFFFF' : accent, fontSize: 12, fontWeight: '600' }}>
              {m}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
  },
  floatingZ: {
    position: 'absolute',
  },
  previewWrap: {
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },
  previewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  previewChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
