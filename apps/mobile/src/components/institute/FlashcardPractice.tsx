import { Text } from '../ui/Text';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { tapHaptic } from '../../lib/ics-design';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, ChevronLeft, ChevronRight, Frown, HelpCircle, Layers, Meh, Pencil, RotateCw, Smile, X, XCircle } from 'lucide-react-native';
import type { FlashcardCard, FlashcardRating, TypedAnswerVerdict } from '@lms/types';
import { useTheme } from '../../hooks/useTheme';
import { useReducedMotion } from '../../lib/design-system';

interface Props {
  card: FlashcardCard;
  title: string;
  index: number;
  count: number;
  flipped: boolean;
  saving: boolean;
  showHint: boolean;
  onHint: () => void;
  onFlip: () => void;
  onClose: () => void;
  /** Classic mode offers Again (bad) and Got It (good); review mode adds OK. */
  onRate: (rating: FlashcardRating) => void;
  notice?: React.ReactNode;
  /** Opens the deck's card editor. */
  onEdit?: () => void;
  /** ICS review mode: Bad / OK / Good, previous/next, swap and typing. */
  review?: {
    swap: boolean;
    subtitle?: string;
    canPrev: boolean;
    onPrev: () => void;
    onNext: () => void;
    nextLabel: string;
    typing?: { value: string; onChange: (text: string) => void; checked: boolean; verdict: TypedAnswerVerdict | null; suggested: FlashcardRating | null };
  };
}

export function FlashcardPractice({ card, title, index, count, flipped, saving, showHint, onHint, onFlip, onClose, onRate, notice, onEdit, review }: Props) {
  const theme = useTheme(), insets = useSafeAreaInsets(), reduced = useReducedMotion();
  const rotation = useRef(new Animated.Value(0)).current;
  const entry = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    rotation.stopAnimation();
    if (reduced) { rotation.setValue(flipped ? 1 : 0); return; }
    Animated.timing(rotation, { toValue: flipped ? 1 : 0, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, [flipped, reduced, rotation]);
  useEffect(() => {
    rotation.setValue(flipped ? 1 : 0);
    entry.setValue(reduced ? 1 : 0);
    if (!reduced) Animated.timing(entry, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => { entry.stopAnimation(); rotation.stopAnimation(); };
    // Runs per card (and per revisit), not per flip.
  }, [card.id, index, reduced, entry, rotation]);
  // Swipe to rate once the answer shows: right = Good / Got It, left = Bad / Again.
  const { width } = useWindowDimensions();
  const swipeX = useSharedValue(0);
  const swipeY = useSharedValue(0);
  const armed = useSharedValue(0); // -1 left, 0 none, 1 right (past the threshold)
  const threshold = Math.min(130, width * 0.28);
  const rateRef = useRef(onRate);
  rateRef.current = onRate;
  const commit = (rating: FlashcardRating) => rateRef.current(rating);
  const armHaptic = () => tapHaptic('selection');
  const fling = (rating: FlashcardRating) => {
    if (!flipped || saving) return;
    tapHaptic(rating === 'good' ? 'success' : rating === 'ok' ? 'selection' : 'light');
    if (reduced) { commit(rating); return; }
    const dir = rating === 'bad' ? -1 : 1;
    armed.value = rating === 'ok' ? 0 : dir;
    if (rating === 'ok') {
      swipeY.value = withTiming(-width * 1.6, { duration: 260 }, finished => { if (finished) scheduleOnRN(commit, rating); });
      return;
    }
    swipeX.value = withTiming(dir * width * 1.3, { duration: 240 }, finished => { if (finished) scheduleOnRN(commit, rating); });
  };
  // A new card starts centred; a failed save springs the card back.
  useEffect(() => { swipeX.value = 0; swipeY.value = 0; armed.value = 0; }, [card.id, index, swipeX, swipeY, armed]);
  useEffect(() => {
    if (!saving && (Math.abs(swipeX.value) > 1 || Math.abs(swipeY.value) > 1)) { swipeX.value = withSpring(0); swipeY.value = withSpring(0); armed.value = 0; }
  }, [saving, swipeX, swipeY, armed]);
  const pan = usePanGesture({
    enabled: flipped && !saving,
    activeOffsetX: [-12, 12],
    failOffsetY: [-18, 18],
    maxPointers: 1,
    cancelsJSResponder: true,
    onUpdate({ translationX, translationY }) {
      swipeX.value = translationX;
      swipeY.value = translationY * 0.25;
      const next = translationX > threshold ? 1 : translationX < -threshold ? -1 : 0;
      if (next !== armed.value) {
        armed.value = next;
        if (next !== 0) scheduleOnRN(armHaptic);
      }
    },
    onDeactivate({ translationX, velocityX, canceled }) {
      const dir = canceled ? 0 : translationX > threshold || velocityX > 900 ? 1 : translationX < -threshold || velocityX < -900 ? -1 : 0;
      if (dir === 0) {
        armed.value = 0;
        swipeX.value = withSpring(0, { damping: 18, stiffness: 220 });
        swipeY.value = withSpring(0, { damping: 18, stiffness: 220 });
        return;
      }
      armed.value = dir;
      swipeX.value = withTiming(dir * width * 1.3, { duration: 220 }, finished => {
        if (finished) scheduleOnRN(commit, dir === 1 ? 'good' : 'bad');
      });
    },
  });
  const cardMotion = useAnimatedStyle(() => ({
    transform: [
      { translateX: swipeX.value },
      { translateY: swipeY.value },
      { rotate: `${interpolate(swipeX.value, [-width, 0, width], [-14, 0, 14], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const rightStamp = useAnimatedStyle(() => {
    const k = interpolate(swipeX.value, [20, threshold], [0, 1], Extrapolation.CLAMP);
    return { opacity: k, transform: [{ rotate: '-12deg' }, { scale: armed.value === 1 ? 1.08 : 0.85 + k * 0.15 }] };
  });
  const leftStamp = useAnimatedStyle(() => {
    const k = interpolate(swipeX.value, [-threshold, -20], [1, 0], Extrapolation.CLAMP);
    return { opacity: k, transform: [{ rotate: '12deg' }, { scale: armed.value === -1 ? 1.08 : 0.85 + k * 0.15 }] };
  });
  const rightTint = useAnimatedStyle(() => ({ opacity: interpolate(swipeX.value, [0, threshold], [0, 0.16], Extrapolation.CLAMP) }));
  const leftTint = useAnimatedStyle(() => ({ opacity: interpolate(swipeX.value, [-threshold, 0], [0.16, 0], Extrapolation.CLAMP) }));
  const rightButton = useAnimatedStyle(() => ({ transform: [{ scale: 1 + interpolate(swipeX.value, [0, threshold], [0, 0.06], Extrapolation.CLAMP) }] }));
  const leftButton = useAnimatedStyle(() => ({ transform: [{ scale: 1 + interpolate(swipeX.value, [-threshold, 0], [0.06, 0], Extrapolation.CLAMP) }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ scale: 1 }] }));
  const dark = theme.isDark;
  const colors = { ink: dark ? '#F1F5F9' : '#152033', secondary: dark ? '#ACB5C5' : '#52627A', face: dark ? '#171C27' : '#FFFFFF', edge: dark ? '#343B49' : '#D5DBE4' };
  const tone = {
    bad: { ink: dark ? '#FDA4AF' : '#B42318', bg: dark ? '#421D25' : '#FFF1F2', edge: dark ? '#7F3545' : '#F0A5AC' },
    ok: { ink: dark ? '#FCD34D' : '#92400E', bg: dark ? '#3D2E0C' : '#FFFBEB', edge: dark ? '#7C5A12' : '#F3C969' },
    good: { ink: dark ? '#6EE7B7' : '#047857', bg: dark ? '#0C352A' : '#ECFDF5', edge: dark ? '#17674D' : '#83CFB3' },
  };
  const segments = Math.min(count, 20);
  const progress = count > 0 ? index / count : 0;
  const front = review?.swap ? card.back : card.front;
  const back = review?.swap ? card.front : card.back;
  const typing = review?.typing;
  const hintAllowed = !!card.hint && !review?.swap;
  const buttons = review
    ? ([
      { rating: 'bad', label: 'Bad', detail: "Didn't know", icon: Frown, a11y: 'Rate Bad: did not know it', motion: leftButton },
      { rating: 'ok', label: 'OK', detail: 'Struggled', icon: Meh, a11y: 'Rate OK: partly remembered', motion: still },
      { rating: 'good', label: 'Good', detail: 'Remembered', icon: Smile, a11y: 'Rate Good: remembered it', motion: rightButton },
    ] as const)
    : ([
      { rating: 'bad', label: 'Again', detail: 'Review needed', icon: XCircle, a11y: 'Mark incorrect or review needed', motion: leftButton },
      { rating: 'good', label: 'Got It', detail: 'Remembered', icon: CheckCircle2, a11y: 'Mark correct and confident', motion: rightButton },
    ] as const);
  const rightWord = review ? 'GOOD' : 'GOT IT', leftWord = review ? 'BAD' : 'AGAIN';
  const instruction = saving ? 'Saving your review…'
    : flipped ? review ? 'Swipe right for Good, left for Bad, or tap a rating.' : 'Swipe right if you got it, left to review it again.'
    : typing ? 'Type what you remember, then check.' : 'Think of your answer, then tap the card to reveal.';
  const verdictTone = typing?.verdict === 'match' ? tone.good : typing?.verdict === 'close' ? tone.ok : tone.bad;
  return <LinearGradient colors={dark ? ['#4A290F', '#151B28', '#0D131F'] : ['#F5E7D5', '#F1F3F7', '#EDF0F5']} style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }]}>
    <KeyboardAvoidingView style={styles.frame} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close flashcard session" onPress={onClose} style={styles.icon}><X size={27} color={colors.ink} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.ink }]}>{title}</Text>
          <Text style={[styles.small, { color: colors.secondary }]}>Card {index + 1} of {count}{review?.subtitle ? ` · ${review.subtitle}` : ''}</Text>
        </View>
        {hintAllowed && !flipped && <Pressable accessibilityRole="button" accessibilityLabel={showHint ? 'Hide hint' : 'Show hint'} accessibilityState={{ expanded: showHint }} style={styles.icon} onPress={onHint}><HelpCircle size={23} color={colors.secondary} /></Pressable>}
        {onEdit
          ? <Pressable accessibilityRole="button" accessibilityLabel="Edit cards in this deck" style={styles.icon} onPress={onEdit}><Pencil size={22} color={colors.secondary} /></Pressable>
          : <Layers size={23} color={colors.secondary} />}
      </View>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: count, now: index }} style={styles.progress}>
        {Array.from({ length: segments }, (_, segment) => <View key={segment} style={[styles.segment, { backgroundColor: segment / segments < progress ? dark ? '#F2B574' : '#A9470A' : dark ? '#414956' : '#D3D9E2', borderColor: Math.floor(progress * segments) === segment ? colors.ink : 'transparent', borderWidth: 2 }]} />)}
      </View>
      {notice}
      <Animated.View style={[styles.stack, { opacity: entry, transform: [{ translateX: entry.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>
        {[2, 1].map(depth => <View key={depth} pointerEvents="none" style={[styles.stackedCard, { backgroundColor: colors.face, borderColor: colors.edge, transform: [{ translateY: depth * 7 }, { scale: 1 - depth * 0.035 }] }]} />)}
        <GestureDetector gesture={pan}>
        <Reanimated.View style={[styles.flipTarget, cardMotion]}>
        <Pressable accessibilityRole="button" accessibilityLabel={flipped ? 'Show question' : typing ? 'Check answer' : 'Show answer'}
          accessibilityHint={flipped ? review ? 'Swipe right for Good, left for Bad' : 'Swipe right if you got it, left to review it again' : undefined}
          accessibilityActions={flipped ? buttons.map(b => ({ name: b.rating, label: b.label })) : undefined}
          onAccessibilityAction={({ nativeEvent }) => fling(nativeEvent.actionName as FlashcardRating)}
          disabled={saving} onPress={onFlip} style={styles.flipTarget}>
          {([false, true] as const).map(isBack => <Animated.View key={String(isBack)} pointerEvents={isBack === flipped ? 'auto' : 'none'} accessibilityElementsHidden={isBack !== flipped} importantForAccessibility={isBack === flipped ? 'auto' : 'no-hide-descendants'} style={[styles.face, { backgroundColor: colors.face, borderColor: colors.edge, opacity: rotation.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: isBack ? [0, 0, 1, 1] : [1, 1, 0, 0] }), transform: [{ perspective: 1200 }, { rotateY: rotation.interpolate({ inputRange: [0, 1], outputRange: isBack ? ['180deg', '360deg'] : ['0deg', '180deg'] }) }] }]}>
            <View style={styles.faceHeader}><Text style={[styles.label, { color: colors.secondary }]}>{isBack ? 'ANSWER' : 'QUESTION'}</Text><RotateCw size={17} color={colors.secondary} /></View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.copy} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
              {isBack && <Text style={[styles.prompt, { color: colors.secondary, borderColor: colors.edge }]}>{front}</Text>}
              <Text selectable style={[styles.content, { color: colors.ink }]}>{isBack ? back : front}</Text>
              {!isBack && showHint && hintAllowed && <Text style={[styles.hint, { color: colors.secondary }]}>Hint · {card.hint}</Text>}
              {isBack && typing?.checked && <View style={[styles.verdict, { backgroundColor: verdictTone.bg, borderColor: verdictTone.edge }]}>
                <Text style={{ color: verdictTone.ink, fontWeight: '700', fontSize: 14 }}>{typing.verdict === 'match' ? 'Matches the answer' : typing.verdict === 'close' ? 'Close — compare the details' : typing.value.trim() ? 'Not quite' : 'No answer typed'}</Text>
                {!!typing.value.trim() && <Text style={{ color: verdictTone.ink, fontSize: 14, lineHeight: 21, marginTop: 4 }}>You wrote: {typing.value}</Text>}
              </View>}
            </ScrollView>
            <View style={[styles.flipLabel, { borderColor: colors.edge }]}><Text style={{ color: colors.ink, fontSize: 14, fontWeight: '600' }}>{isBack ? 'Show question' : typing ? 'Check answer' : 'Show answer'}</Text></View>
          </Animated.View>)}
        </Pressable>
        {/* Live preview while dragging: tint and stamp for the side the card is heading to. */}
        <Reanimated.View pointerEvents="none" style={[styles.tint, { backgroundColor: '#10B981' }, rightTint]} />
        <Reanimated.View pointerEvents="none" style={[styles.tint, { backgroundColor: '#F43F5E' }, leftTint]} />
        <Reanimated.View pointerEvents="none" style={[styles.stamp, styles.stampLeft, { borderColor: tone.good.ink, backgroundColor: dark ? '#0C352AEE' : '#FFFFFFEE' }, rightStamp]}>
          <CheckCircle2 size={22} color={tone.good.ink} /><Text style={[styles.stampText, { color: tone.good.ink }]}>{rightWord}</Text>
        </Reanimated.View>
        <Reanimated.View pointerEvents="none" style={[styles.stamp, styles.stampRight, { borderColor: tone.bad.ink, backgroundColor: dark ? '#421D25EE' : '#FFFFFFEE' }, leftStamp]}>
          <XCircle size={22} color={tone.bad.ink} /><Text style={[styles.stampText, { color: tone.bad.ink }]}>{leftWord}</Text>
        </Reanimated.View>
        </Reanimated.View>
        </GestureDetector>
      </Animated.View>
      {typing && !flipped
        ? <View style={styles.typeRow}>
          <TextInput value={typing.value} onChangeText={typing.onChange} placeholder="Type your answer…" placeholderTextColor={colors.secondary}
            accessibilityLabel="Your answer" returnKeyType="done" onSubmitEditing={onFlip} autoCorrect={false}
            style={[styles.typeInput, { color: colors.ink, backgroundColor: colors.face, borderColor: colors.edge }]} />
          <Pressable accessibilityRole="button" onPress={onFlip} style={[styles.typeButton, { backgroundColor: dark ? '#F2B574' : '#A9470A' }]}>
            <Text style={{ color: dark ? '#1A1206' : '#FFFFFF', fontWeight: '700', fontSize: 15 }}>Check</Text>
          </Pressable>
        </View>
        : <Text accessibilityLiveRegion="polite" style={[styles.instruction, { color: colors.secondary }]}>{instruction}</Text>}
      <View style={styles.ratings}>
        {buttons.map(item => {
          const t = tone[item.rating];
          const suggested = typing?.checked && typing.suggested === item.rating;
          return <Reanimated.View key={item.rating} style={[styles.ratingWrap, item.motion]}><Pressable accessibilityRole="button" accessibilityLabel={item.a11y + (suggested ? ', suggested' : '')} accessibilityState={{ disabled: !flipped || saving, busy: saving }} disabled={!flipped || saving} onPress={() => fling(item.rating)} style={({ pressed }) => [styles.rating, review && styles.ratingCompact, { backgroundColor: t.bg, borderColor: suggested ? t.ink : t.edge, borderWidth: suggested ? 2.5 : 1, opacity: saving || !flipped ? 0.45 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
            <item.icon size={review ? 24 : 28} color={t.ink} /><Text style={{ color: t.ink, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{item.label}</Text><Text style={{ color: t.ink, fontSize: 12 }}>{suggested ? 'Suggested' : item.detail}</Text>
          </Pressable></Reanimated.View>;
        })}
      </View>
      {review && <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous card" disabled={!review.canPrev || saving} onPress={review.onPrev} style={[styles.navButton, { borderColor: colors.edge, opacity: review.canPrev && !saving ? 1 : 0.4 }]}>
          <ChevronLeft size={18} color={colors.ink} /><Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14 }}>Previous</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={flipped ? 'Rate this card to continue' : review.nextLabel} accessibilityState={{ disabled: flipped || saving }} disabled={flipped || saving} onPress={review.onNext} style={[styles.navButton, { borderColor: colors.edge, opacity: flipped || saving ? 0.4 : 1 }]}>
          <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14 }}>{flipped ? 'Rate to continue' : review.nextLabel}</Text><ChevronRight size={18} color={colors.ink} />
        </Pressable>
      </View>}
    </KeyboardAvoidingView>
  </LinearGradient>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, frame: { flex: 1, width: '100%', maxWidth: 800, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, lineHeight: 25, fontWeight: '700' }, small: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  progress: { flexDirection: 'row', gap: 5, paddingHorizontal: 22, paddingBottom: 12 }, segment: { flex: 1, height: 8, borderRadius: 5 },
  stack: { flex: 1, minHeight: 220, marginHorizontal: 16, marginTop: 12, marginBottom: 20 },
  stackedCard: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 18, borderWidth: 1 }, flipTarget: { flex: 1 },
  face: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderWidth: 1, borderRadius: 18, padding: 20, backfaceVisibility: 'hidden' },
  faceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12 },
  label: { fontSize: 12, lineHeight: 18, fontWeight: '600', letterSpacing: 1 },
  copy: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  content: { fontSize: 25, lineHeight: 37, fontWeight: '500' },
  prompt: { fontSize: 16, lineHeight: 25, paddingBottom: 20, marginBottom: 20, borderBottomWidth: 1 },
  hint: { fontSize: 14, lineHeight: 23, marginTop: 20 },
  verdict: { marginTop: 20, borderWidth: 1, borderRadius: 12, padding: 12 },
  flipLabel: { alignSelf: 'center', borderWidth: 1, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 10, marginTop: 14 },
  instruction: { textAlign: 'center', fontSize: 12, lineHeight: 18, paddingHorizontal: 16, marginBottom: 10 },
  typeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  typeInput: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
  typeButton: { minHeight: 48, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  ratings: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  ratingWrap: { flex: 1 },
  tint: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 18 },
  stamp: { position: 'absolute', top: 56, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  stampLeft: { left: 20 },
  stampRight: { right: 20 },
  stampText: { fontSize: 18, fontWeight: '800', letterSpacing: 1.5 },
  rating: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 100, borderWidth: 1, borderRadius: 14, paddingVertical: 10 },
  ratingCompact: { minHeight: 84, gap: 3 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, marginTop: 10 },
  navButton: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14 },
});
