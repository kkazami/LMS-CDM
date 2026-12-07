import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowUpRight, EyeOff } from 'lucide-react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useQuickNotesShortcut } from '../../hooks/useQuickNotesShortcut';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { icsPresentation } from '../../lib/mobile-presentation';
import { useFloatingTabBarHeight } from '../../lib/design-system';
import { tapHaptic } from '../../lib/ics-design';
import { Button } from '../common/Button';
import { SurfacePressable } from '../motion/SurfacePressable';
import { Text } from '../ui/Text';
import { TextInput } from '../ui/TextInput';

// Give Android users room to start a pull clear of the system Back gesture.
const bindingTouchWidth = Platform.OS === 'android' ? 76 : 44;
const bindingWidth = 27;
// Touch area of the closed tab: the visible binding plus a small margin.
const closedTouchWidth = bindingWidth + 10;
const releaseDistance = 0.38;
const slide = { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };

type QuickNotesDockProps = {
  /** Bump this number to slide the dock open, e.g. from a "Quick Notes" button. */
  openSignal?: number;
  /** Called after a quick note is saved, so a screen can refresh its list. */
  onSaved?: () => void;
};

export function QuickNotesDock({ openSignal = 0, onSaved }: QuickNotesDockProps = {}) {
  const api = useAuthStore(s => s.api);
  const { hidden, setHidden, notesRoute, position, setPosition } = useQuickNotesShortcut();
  const theme = useTheme();
  const router = useRouter();
  const viewport = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { totalClearance } = useFloatingTabBarHeight();
  const [bounds, setBounds] = useState<{ width: number; height: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const progress = useSharedValue(0);
  const targetOpen = useSharedValue(false);
  const dragStart = useSharedValue(0);
  const didDrag = useSharedValue(false);
  // 0: not decided yet, 1: sliding the notebook open/closed, 2: moving the closed tab (like the web dock).
  const mode = useSharedValue(0);
  const moveStart = useSharedValue(0);
  const offsetX = useSharedValue(0);
  const left = position.side === 'left';
  const leftGap = Math.max(8, insets.left);
  const rightGap = Math.max(8, insets.right);
  const { width, height } = bounds ?? { width: viewport.width - leftGap - rightGap, height: viewport.height };
  const panelWidth = Math.max(1, Math.min(272, width - bindingTouchWidth));
  const topInset = Math.min(insets.top + 8, height / 4);
  // Stay clear of the tab bar (its real height, including large text and the home indicator).
  const bottomInset = height > 450 ? totalClearance + 12 : 8;
  const panelHeight = Math.max(1, Math.min(224, height - topInset - bottomInset));
  const minTop = topInset;
  const maxTop = Math.max(topInset, height - bottomInset - panelHeight);
  const top = Math.max(minTop, Math.min(height * position.ratio - panelHeight / 2, maxTop));
  const topValue = useSharedValue(top);
  const geometry = useSharedValue({ min: minTop, max: maxTop, width, panelWidth, left });
  useEffect(() => {
    geometry.value = { min: minTop, max: maxTop, width, panelWidth, left };
    if (mode.value !== 2) topValue.value = top;
  }, [top, minTop, maxTop, width, panelWidth, left, geometry, mode, topValue]);
  // The side changed: the tab now renders on the new edge, so drop the drag offset.
  useLayoutEffect(() => { offsetX.value = 0; }, [left, offsetX]);

  function savePosition(nextTop: number, side: 'left' | 'right') {
    setPosition({ side, ratio: height > 0 ? (nextTop + panelHeight / 2) / height : position.ratio });
  }

  function updateOpen(value: boolean) {
    setOpen(value);
    if (!value) Keyboard.dismiss();
  }

  function setDockOpen(value: boolean) {
    targetOpen.value = value;
    progress.value = withTiming(value ? 1 : 0, slide);
    updateOpen(value);
  }

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    activeOffsetY: [-8, 8],
    maxPointers: 1,
    cancelsJSResponder: true,
    onBegin() {
      didDrag.value = false;
      mode.value = 0;
    },
    onActivate() {
      didDrag.value = true;
    },
    onUpdate({ translationX, translationY }) {
      const g = geometry.value;
      // Opening direction: toward the middle of the screen.
      const inward = g.left ? 1 : -1;
      if (mode.value === 0) {
        // The first update can arrive before the finger has moved: wait for a direction.
        if (Math.max(Math.abs(translationX), Math.abs(translationY)) < 4) return;
        if (!targetOpen.value && Math.abs(translationY) > Math.abs(translationX)) {
          mode.value = 2;
          moveStart.value = topValue.value;
          scheduleOnRN(tapHaptic, 'selection');
        } else {
          mode.value = 1;
          cancelAnimation(progress);
          dragStart.value = progress.value - inward * translationX / g.panelWidth;
        }
      }
      if (mode.value === 2) {
        // The closed tab follows the finger anywhere; it settles on the nearest edge.
        topValue.value = Math.max(g.min, Math.min(moveStart.value + translationY, g.max));
        offsetX.value = translationX;
        return;
      }
      progress.value = Math.max(0, Math.min(1, dragStart.value + inward * translationX / g.panelWidth));
    },
    onDeactivate({ canceled }) {
      const g = geometry.value;
      if (mode.value === 2) {
        mode.value = 0;
        if (canceled) {
          topValue.value = withTiming(moveStart.value, slide);
          offsetX.value = withTiming(0, slide);
          return;
        }
        const startX = g.left ? bindingWidth / 2 : g.width - bindingWidth / 2;
        const toLeft = startX + offsetX.value < g.width / 2;
        const nextTop = topValue.value;
        if (toLeft === g.left) {
          offsetX.value = withTiming(0, slide);
          scheduleOnRN(savePosition, nextTop, g.left ? 'left' : 'right');
          return;
        }
        const across = g.width - bindingWidth;
        offsetX.value = withTiming(toLeft ? -across : across, slide, finished => {
          if (finished) scheduleOnRN(savePosition, nextTop, toLeft ? 'left' : 'right');
        });
        return;
      }
      mode.value = 0;
      const wasOpen = targetOpen.value;
      const next = canceled ? wasOpen : wasOpen
        ? progress.value > 1 - releaseDistance
        : progress.value >= releaseDistance;
      targetOpen.value = next;
      progress.value = withTiming(next ? 1 : 0, slide);
      if (next !== wasOpen) scheduleOnRN(updateOpen, next);
    },
  });
  const track = useAnimatedStyle(() => ({
    top: topValue.value,
    transform: [{ translateX: (geometry.value.left ? -1 : 1) * (1 - progress.value) * geometry.value.panelWidth + offsetX.value }],
  }));

  useEffect(() => {
    if (hidden !== false || !open || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      targetOpen.value = false;
      progress.value = withTiming(0, slide);
      updateOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [hidden, open, progress, targetOpen]);

  const handledSignal = useRef(openSignal);
  useEffect(() => {
    if (hidden !== false || openSignal === handledSignal.current) return;
    handledSignal.current = openSignal;
    setDockOpen(true);
  }, [hidden, openSignal]);

  useEffect(() => {
    if (hidden !== true) return;
    targetOpen.value = false;
    progress.value = 0;
    setOpen(false);
  }, [hidden, progress, targetOpen]);

  if (hidden !== false) return null;

  async function save() {
    const text = draft.trim();
    if (!text || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFeedback(null);
    const html = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r?\n/g, '<br>');
    try {
      await api.workspace.createNote({ title: '', content: `<p>${html}</p>` });
      setDraft('');
      setFeedback({ text: 'Saved to Notes.', error: false });
      onSaved?.();
    } catch {
      setFeedback({ text: 'Could not save the note. Check your connection and try again.', error: true });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function openBoard() {
    setDockOpen(false);
    router.push(notesRoute as never);
  }

  function hideShortcut() {
    setDockOpen(false);
    setHidden(true);
  }

  const accent = icsPresentation.accent[theme.isDark ? 'dark' : 'light'];
  return (
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
      <View
        pointerEvents="box-none"
        style={[styles.viewport, { marginLeft: leftGap, marginRight: rightGap }]}
        onLayout={({ nativeEvent: { layout } }) => setBounds(current => current?.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height })}
      >
        <Animated.View pointerEvents="box-none" style={[styles.notebook, left ? styles.notebookLeft : styles.notebookRight, track, { height: panelHeight, width: panelWidth + bindingTouchWidth }]}>
          <View pointerEvents="none" style={[styles.paper, left ? styles.paperLeft : styles.paperRight, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]} />
          {/* While closed, only the visible tab takes touches, so controls under the screen edge stay tappable. */}
          <View pointerEvents="box-none" style={styles.binding}>
          <GestureDetector gesture={pan}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? 'Push quick notes closed' : 'Open quick notes'}
              accessibilityHint={open ? 'Swipe toward the screen edge or tap to close' : 'Swipe inward or tap to open. Drag it up, down or across to move it.'}
              accessibilityActions={open ? undefined : [{ name: 'increment', label: 'Move up' }, { name: 'decrement', label: 'Move down' }, { name: 'moveSide', label: left ? 'Move to right edge' : 'Move to left edge' }]}
              onAccessibilityAction={({ nativeEvent }) => nativeEvent.actionName === 'moveSide'
                ? setPosition({ ...position, side: left ? 'right' : 'left' })
                : setPosition({ ...position, ratio: position.ratio + (nativeEvent.actionName === 'increment' ? -0.08 : 0.08) })}
              accessibilityState={{ expanded: open }}
              onPress={({ nativeEvent }) => {
                // The browser may emit a click after a drag ends over the moving tab.
                if (Platform.OS === 'web' && 'detail' in nativeEvent && nativeEvent.detail !== 0 && didDrag.value) return;
                setDockOpen(!open);
              }}
              style={[styles.bindingHit, left ? { left: 0 } : { right: 0 }, { width: open ? bindingTouchWidth : closedTouchWidth }]}
            >
              <View pointerEvents="none" aria-hidden testID="quick-notes-binding" style={[styles.bindingDetails, left ? { left: 0 } : { right: 0 }]}>
                <View style={[styles.rings, left ? styles.ringsLeft : styles.ringsRight]}>
                  {Array.from({ length: Math.max(2, Math.min(10, Math.floor(panelHeight / 22))) }, (_, index) => (
                    <View key={index} style={[styles.ring, { borderColor: theme.colors.textSecondary }]} />
                  ))}
                </View>
                <Text style={[styles.tabLabel, left ? styles.tabLabelLeft : styles.tabLabelRight, { color: accent }]}>Notes</Text>
              </View>
            </Pressable>
          </GestureDetector>
          </View>
          <View
            pointerEvents={open ? 'auto' : 'none'}
            accessibilityElementsHidden={!open}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            aria-hidden={!open}
            style={styles.panel}
          >
            <View style={[styles.header, { borderColor: theme.colors.border }]}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>Quick notes</Text>
              <SurfacePressable accessibilityRole="button" accessibilityLabel="Open Notes board" disabled={!open || saving} onPress={openBoard} style={styles.headerAction}>
                <ArrowUpRight size={18} color={theme.colors.textSecondary} aria-hidden />
              </SurfacePressable>
              <SurfacePressable accessibilityRole="button" accessibilityLabel="Hide quick notes" disabled={!open} onPress={hideShortcut} style={styles.headerAction}>
                <EyeOff size={18} color={theme.colors.textSecondary} aria-hidden />
              </SurfacePressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
              <TextInput
                accessibilityLabel="Note body"
                placeholder="Write a note…"
                placeholderTextColor={theme.colors.textSecondary}
                value={draft}
                onChangeText={value => { setDraft(value); setFeedback(null); }}
                editable={open && !saving}
                multiline
                maxLength={16000}
                style={[styles.input, { color: theme.colors.text, backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}
              />
              <Button
                title="Save note"
                onPress={() => { void save(); }}
                disabled={!open || !draft.trim()}
                loading={saving}
                style={[styles.save, { backgroundColor: theme.colors.text, borderColor: theme.colors.text }]}
                textStyle={[styles.saveLabel, { color: theme.colors.card }]}
              />
              {feedback && <Text accessibilityRole={feedback.error ? 'alert' : undefined} accessibilityLiveRegion="polite"
                style={[styles.feedback, { color: feedback.error ? theme.colors.danger : theme.colors.textSecondary }]}>{feedback.text}</Text>}
            </ScrollView>
          </View>
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
  viewport: { flex: 1, overflow: 'hidden' },
  notebook: { position: 'absolute' },
  // On the right edge the binding sits left of the page; on the left edge, right of it.
  notebookRight: { right: 0, flexDirection: 'row' },
  notebookLeft: { left: 0, flexDirection: 'row-reverse' },
  paper: {
    position: 'absolute', top: 0, bottom: 0, borderWidth: 1, borderRadius: 16,
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 15, elevation: 4,
  },
  paperRight: { left: bindingTouchWidth - bindingWidth + 6, right: 0 },
  paperLeft: { left: 0, right: bindingTouchWidth - bindingWidth + 6 },
  binding: { width: bindingTouchWidth },
  bindingHit: { position: 'absolute', top: 0, bottom: 0 },
  bindingDetails: { position: 'absolute', top: 0, bottom: 0, width: bindingWidth, justifyContent: 'center' },
  rings: { position: 'absolute', top: 14, bottom: 14, justifyContent: 'space-between' },
  ringsRight: { left: 1 },
  ringsLeft: { right: 1, transform: [{ scaleX: -1 }] },
  ring: { width: 11, height: 7, borderWidth: 1, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 2, borderBottomRightRadius: 2, transform: [{ rotate: '-6deg' }] },
  tabLabel: { position: 'absolute', width: 52, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  tabLabelRight: { left: -7, transform: [{ rotate: '-90deg' }] },
  tabLabelLeft: { left: bindingWidth - 52 + 7, transform: [{ rotate: '90deg' }] },
  panel: { flex: 1, minHeight: 0, paddingRight: 1 },
  header: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingLeft: 12, paddingRight: 5, paddingVertical: 6 },
  title: { flex: 1, fontSize: 15, fontWeight: '700' },
  headerAction: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  input: { minHeight: 90, borderRadius: 10, borderWidth: 1, padding: 10, fontSize: 16, textAlignVertical: 'top' },
  save: { alignSelf: 'flex-end', minHeight: 44, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  saveLabel: { fontSize: 14, fontWeight: '700' },
  feedback: { fontSize: 12 },
});
