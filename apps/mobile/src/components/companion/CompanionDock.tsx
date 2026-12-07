import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { EyeOff, MessageCircle, Sparkles } from 'lucide-react-native';
import { PERSONAS, REACTIONS, SLEEP_AFTER_MS, companionInfo, nextReaction, pick, type ReactionId } from '@lms/companions';
import type { CompanionNudge } from '@lms/types';
import { useTheme } from '../../hooks/useTheme';
import { useQuickNotesShortcut } from '../../hooks/useQuickNotesShortcut';
import { useFloatingTabBarHeight } from '../../lib/design-system';
import { tapHaptic } from '../../lib/ics-design';
import { storage } from '../../lib/storage';
import { useAuthStore } from '../../stores/auth-store';
import { selectedCompanion, useCompanionStore, type CompanionSpot } from '../../stores/companion-store';
import { Text } from '../ui/Text';
import { CompanionSprite, type SpriteMode, type SpriteReaction } from './CompanionSprite';
import { actionRoute } from './actions';

const SIZE = 64;
const EDGE = 10;
const spring = { damping: 20, stiffness: 260, reduceMotion: ReduceMotion.System };
/** Nudges shown this app session (each at most once). */
const shownNudges = new Set<string>();

export function CompanionDock() {
  const theme = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { totalClearance } = useFloatingTabBarHeight();
  const notes = useQuickNotesShortcut();
  const user = useAuthStore(s => s.user);
  const teacher = (user?.role ?? '').toUpperCase() !== 'STUDENT';
  const state = useCompanionStore(s => s.state);
  const spot = useCompanionStore(s => s.spot);
  const assistantOpen = useCompanionStore(s => s.assistantOpen);
  const id = selectedCompanion(state);
  const info = companionInfo(id);

  const [mode, setMode] = useState<SpriteMode>('idle');
  const [reaction, setReaction] = useState<SpriteReaction | null>(null);
  const [bubble, setBubble] = useState<{ text: string; nudge?: CompanionNudge } | null>(null);
  const [menu, setMenu] = useState(false);
  const lastReaction = useRef<ReactionId | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTouch = useRef(Date.now());

  const tilt = useSharedValue(0);
  const x = useSharedValue(width - SIZE - EDGE);
  const y = useSharedValue(height * 0.7);
  const start = useSharedValue({ x: 0, y: 0 });
  const didDrag = useSharedValue(false);

  // Vertical room: below the header, above the floating tab bar.
  const minY = insets.top + 60;
  const maxY = Math.max(minY, height - totalClearance - SIZE - 12);
  const geometry = useSharedValue({ width, minY, maxY });
  useEffect(() => { geometry.value = { width, minY, maxY }; }, [geometry, width, minY, maxY]);

  const rest = useCallback((next: CompanionSpot) => {
    let top = Math.max(minY, Math.min(maxY, next.ratio * height - SIZE / 2));
    // Keep clear of the Notes tab on the same edge.
    if (notes.available && notes.hidden === false && notes.position.side === next.side) {
      const notesY = notes.position.ratio * height;
      if (Math.abs(top + SIZE / 2 - notesY) < SIZE / 2 + 70) {
        const above = notesY - 70 - SIZE;
        top = above >= minY ? above : Math.min(maxY, notesY + 70);
      }
    }
    return { x: next.side === 'left' ? Math.max(EDGE, insets.left + 4) : width - SIZE - Math.max(EDGE, insets.right + 4), y: top };
  }, [height, insets.left, insets.right, maxY, minY, notes.available, notes.hidden, notes.position.ratio, notes.position.side, width]);

  useEffect(() => {
    if (!spot) return;
    const target = rest(spot);
    x.value = reduced ? target.x : withSpring(target.x, spring);
    y.value = reduced ? target.y : withSpring(target.y, spring);
  }, [spot, rest, reduced, x, y]);

  const say = useCallback((text: string, nudge?: CompanionNudge, ms = 4500) => {
    setBubble({ text, nudge });
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(null), ms);
  }, []);
  useEffect(() => () => { if (bubbleTimer.current) clearTimeout(bubbleTimer.current); }, []);

  const play = useCallback((rid?: ReactionId) => {
    const next = rid ? REACTIONS[rid] : nextReaction(id, lastReaction.current);
    lastReaction.current = next.id;
    setReaction({ id: next.id, nonce: Date.now() });
    return next;
  }, [id]);

  // Daily hello, then each LMS nudge once per app session.
  useEffect(() => {
    if (!state || state.hidden || assistantOpen || !user) return;
    const timer = setTimeout(async () => {
      const key = `lumina_companion_greeted_${user.id}`;
      const today = new Date().toDateString();
      const greeted = await storage.getItem(key).catch(() => null);
      if (greeted !== today) {
        void storage.setItem(key, today);
        play('wave');
        say(pick(PERSONAS[id].greetings));
        return;
      }
      const nudge = state.nudges.find(n => !shownNudges.has(n.id));
      if (nudge) {
        shownNudges.add(nudge.id);
        play('surprise');
        say(nudge.text, nudge, 9000);
      }
    }, 1800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.nudges, state?.hidden, user?.id]);

  // Doze off after a quiet minute.
  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() - lastTouch.current > SLEEP_AFTER_MS) setMode(m => (m === 'idle' ? 'sleep' : m));
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const wake = useCallback(() => {
    lastTouch.current = Date.now();
    setMode(m => (m === 'sleep' ? 'idle' : m));
  }, []);

  const userId = user?.id;
  const finishDrag = useCallback((side: 'left' | 'right', top: number) => {
    setMode('idle');
    play('drop');
    tapHaptic('light');
    if (userId) useCompanionStore.getState().saveSpot(userId, { side, ratio: (top + SIZE / 2) / Math.max(1, height) });
  }, [height, play, userId]);
  const startDrag = useCallback(() => {
    wake();
    setMode('drag');
    setBubble(null);
    setMenu(false);
    tapHaptic('selection');
  }, [wake]);

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    activeOffsetY: [-6, 6],
    maxPointers: 1,
    cancelsJSResponder: true,
    onBegin() { didDrag.value = false; },
    onActivate() {
      didDrag.value = true;
      start.value = { x: x.value, y: y.value };
      scheduleOnRN(startDrag);
    },
    onUpdate({ translationX, translationY, velocityX }) {
      const g = geometry.value;
      x.value = Math.max(0, Math.min(g.width - SIZE, start.value.x + translationX));
      y.value = Math.max(g.minY - 30, Math.min(g.maxY + 30, start.value.y + translationY));
      // Same math as dragTilt in @lms/companions, inlined: gesture callbacks run on the UI thread and can only call worklets.
      tilt.value = Math.max(-14, Math.min(14, velocityX / 90));
    },
    onDeactivate() {
      const g = geometry.value;
      const side = x.value + SIZE / 2 < g.width / 2 ? 'left' : 'right';
      tilt.value = withTiming(0, { duration: 180 });
      scheduleOnRN(finishDrag, side, Math.max(g.minY, Math.min(g.maxY, y.value)));
    },
  });

  const placed = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const peek = state?.hidden ? (spot?.side === 'left' ? -SIZE * 0.55 : SIZE * 0.55) : 0;
  const bubbleOnLeft = (spot?.side ?? 'right') === 'right';
  const bubbleStyle = useMemo(() => [styles.bubble, bubbleOnLeft ? { right: SIZE + 6 } : { left: SIZE + 6 }, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }], [bubbleOnLeft, theme.colors.border, theme.colors.card]);

  if (!state || assistantOpen || !spot) return null;
  const store = useCompanionStore.getState();

  const onPress = (event: { nativeEvent: object }) => {
    if (Platform.OS === 'web' && 'detail' in event.nativeEvent && didDrag.value) return;
    wake();
    if (state.hidden) { void store.setHidden(false); play('hop'); return; }
    if (bubble) { setBubble(null); store.openAssistant(); return; }
    tapHaptic('light');
    const r = play();
    if (r.say) say(pick(PERSONAS[id].pokes), undefined, 3500);
  };

  const runNudge = (nudge: CompanionNudge) => {
    setBubble(null);
    if (!nudge.action) return;
    const route = actionRoute(nudge.action, teacher);
    if (route) router.push(route as never);
    else store.setPickerOpen(true);
  };

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View pointerEvents="box-none" style={[styles.dock, placed]}>
        {bubble && !state.hidden ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} exiting={reduced ? undefined : FadeOut.duration(140)} style={bubbleStyle} accessibilityLiveRegion="polite">
            <Text style={[styles.bubbleText, { color: theme.colors.text }]}>{bubble.text}</Text>
            <View style={styles.bubbleActions}>
              {bubble.nudge?.action ? (
                <Pressable accessibilityRole="button" onPress={() => runNudge(bubble.nudge!)} style={[styles.pill, { backgroundColor: '#FF7517' }]}>
                  <Text style={[styles.pillText, { color: '#fff' }]}>{bubble.nudge.action.label}</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => { setBubble(null); store.openAssistant(); }} style={[styles.pill, { backgroundColor: theme.colors.cardSecondary }]}>
                <Text style={[styles.pillText, { color: theme.colors.text }]}>Ask {info.name}</Text>
              </Pressable>
            </View>
          </Animated.View>
        ) : null}

        {menu ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(140)} exiting={reduced ? undefined : FadeOut.duration(120)} style={[styles.menu, bubbleOnLeft ? { right: SIZE + 6 } : { left: SIZE + 6 }, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            {[
              { icon: MessageCircle, label: `Chat with ${info.name}`, run: () => store.openAssistant() },
              { icon: Sparkles, label: 'Change companion', run: () => store.setPickerOpen(true) },
              { icon: EyeOff, label: 'Tuck away', run: () => void store.setHidden(true) },
            ].map(item => (
              <Pressable key={item.label} accessibilityRole="menuitem" onPress={() => { setMenu(false); item.run(); }} style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.colors.cardSecondary }]}>
                <item.icon size={17} color={theme.colors.textSecondary} />
                <Text style={[styles.menuText, { color: theme.colors.text }]}>{item.label}</Text>
              </Pressable>
            ))}
          </Animated.View>
        ) : null}

        <GestureDetector gesture={pan}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state.hidden ? `Bring back ${info.name}` : `${info.name}, your companion`}
            accessibilityHint={state.hidden ? undefined : 'Tap to play, tap the bubble to chat, hold for more. Drag to move.'}
            accessibilityActions={[{ name: 'activate' }, { name: 'longpress' }, { name: 'magicTap', label: 'Chat' }]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'longpress') setMenu(true);
              else if (nativeEvent.actionName === 'magicTap') store.openAssistant();
              else onPress({ nativeEvent: {} });
            }}
            onPress={onPress}
            onLongPress={() => { if (!didDrag.value && !state.hidden) { tapHaptic('selection'); setBubble(null); setMenu(m => !m); } }}
            delayLongPress={450}
            style={[styles.hit, { transform: [{ translateX: peek }], opacity: state.hidden ? 0.85 : 1 }]}
          >
            <View pointerEvents="none" style={[styles.shadow, { backgroundColor: theme.isDark ? 'rgba(0,0,0,0.35)' : 'rgba(15,23,42,0.1)' }]} />
            <CompanionSprite id={id} size={SIZE} mode={mode} reaction={reaction} tilt={tilt} accessibilityLabel="" />
          </Pressable>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 11 },
  dock: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE },
  hit: { width: SIZE, height: SIZE },
  shadow: { position: 'absolute', left: SIZE * 0.2, right: SIZE * 0.2, bottom: 1, height: 6, borderRadius: 6 },
  bubble: {
    position: 'absolute', bottom: SIZE * 0.55, width: 220, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 13, paddingVertical: 10,
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 14, elevation: 5,
  },
  bubbleText: { fontSize: 14, lineHeight: 19 },
  bubbleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pill: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, minHeight: 30, justifyContent: 'center' },
  pillText: { fontSize: 12.5, fontWeight: '700' },
  menu: {
    position: 'absolute', bottom: SIZE * 0.4, width: 210, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 4, overflow: 'hidden',
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 18, elevation: 8,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 44 },
  menuText: { fontSize: 15 },
});
