import React, { useEffect, useRef, useState } from 'react';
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
import { Button } from '../common/Button';
import { SurfacePressable } from '../motion/SurfacePressable';
import { Text } from '../ui/Text';
import { TextInput } from '../ui/TextInput';

// Give Android users room to start a pull clear of the system Back gesture.
const bindingTouchWidth = Platform.OS === 'android' ? 76 : 44;
const bindingWidth = 27;
const releaseDistance = 0.38;
const slide = { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };

export function QuickNotesDock() {
  const api = useAuthStore(s => s.api);
  const { hidden, setHidden } = useQuickNotesShortcut();
  const theme = useTheme();
  const router = useRouter();
  const viewport = useWindowDimensions();
  const insets = useSafeAreaInsets();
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
  const rightGap = Math.max(8, insets.right);
  const { width, height } = bounds ?? { width: viewport.width - rightGap, height: viewport.height };
  const panelWidth = Math.max(1, Math.min(272, width - bindingTouchWidth));
  const topInset = Math.min(insets.top + 8, height / 4);
  const bottomInset = height > 450 ? insets.bottom + 72 : 8;
  const panelHeight = Math.max(1, Math.min(224, height - topInset - bottomInset));
  const top = Math.max(topInset, Math.min(height * 0.47 - panelHeight / 2, height - bottomInset - panelHeight));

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
    failOffsetY: [-14, 14],
    maxPointers: 1,
    cancelsJSResponder: true,
    onBegin() {
      didDrag.value = false;
    },
    onActivate() {
      didDrag.value = true;
      cancelAnimation(progress);
      dragStart.value = progress.value;
    },
    onUpdate({ translationX }) {
      progress.value = Math.max(0, Math.min(1, dragStart.value - translationX / panelWidth));
    },
    onDeactivate({ canceled }) {
      const wasOpen = targetOpen.value;
      const next = canceled ? wasOpen : wasOpen
        ? progress.value > 1 - releaseDistance
        : progress.value >= releaseDistance;
      targetOpen.value = next;
      progress.value = withTiming(next ? 1 : 0, slide);
      if (next !== wasOpen) scheduleOnRN(updateOpen, next);
    },
  });
  const track = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * panelWidth }] }));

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
    } catch {
      setFeedback({ text: 'Could not save the note. Check your connection and try again.', error: true });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function openBoard() {
    setDockOpen(false);
    router.push({ pathname: '/student/feature', params: { feature: 'notes' } });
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
        style={[styles.viewport, { marginRight: rightGap }]}
        onLayout={({ nativeEvent: { layout } }) => setBounds(current => current?.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height })}
      >
        <Animated.View pointerEvents="box-none" style={[styles.notebook, track, { top, height: panelHeight, width: panelWidth + bindingTouchWidth }]}>
          <View pointerEvents="none" style={[styles.paper, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]} />
          <GestureDetector gesture={pan}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? 'Push quick notes closed' : 'Open quick notes'}
              accessibilityHint={open ? 'Swipe toward the screen edge or tap to close' : 'Swipe inward or tap to open'}
              accessibilityState={{ expanded: open }}
              onPress={({ nativeEvent }) => {
                // The browser may emit a click after a drag ends over the moving tab.
                if (Platform.OS === 'web' && 'detail' in nativeEvent && nativeEvent.detail !== 0 && didDrag.value) return;
                setDockOpen(!open);
              }}
              style={styles.binding}
            >
              <View pointerEvents="none" aria-hidden testID="quick-notes-binding" style={styles.bindingDetails}>
                <View style={styles.rings}>
                  {Array.from({ length: Math.max(2, Math.min(10, Math.floor(panelHeight / 22))) }, (_, index) => (
                    <View key={index} style={[styles.ring, { borderColor: theme.colors.textSecondary }]} />
                  ))}
                </View>
                <Text style={[styles.tabLabel, { color: accent }]}>Notes</Text>
              </View>
            </Pressable>
          </GestureDetector>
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
  notebook: { position: 'absolute', right: 0, flexDirection: 'row' },
  paper: {
    ...StyleSheet.absoluteFill, left: bindingTouchWidth - bindingWidth + 6, borderWidth: 1, borderRadius: 16,
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 15, elevation: 4,
  },
  binding: { width: bindingTouchWidth },
  bindingDetails: { position: 'absolute', right: 0, top: 0, bottom: 0, width: bindingWidth, justifyContent: 'center' },
  rings: { position: 'absolute', top: 14, bottom: 14, left: 1, justifyContent: 'space-between' },
  ring: { width: 11, height: 7, borderWidth: 1, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 2, borderBottomRightRadius: 2, transform: [{ rotate: '-6deg' }] },
  tabLabel: { position: 'absolute', left: -7, width: 52, textAlign: 'center', fontSize: 11, fontWeight: '700', transform: [{ rotate: '-90deg' }] },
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
