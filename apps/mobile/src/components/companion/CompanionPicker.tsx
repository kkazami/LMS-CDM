import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Lock, X } from 'lucide-react-native';
import { COMPANIONS, type CompanionId } from '@lms/companions';
import type { CompanionState } from '@lms/types';
import { useTheme } from '../../hooks/useTheme';
import { tapHaptic } from '../../lib/ics-design';
import { selectedCompanion, useCompanionStore } from '../../stores/companion-store';
import { SheetDragHandle, SheetModal } from '../ui/SheetModal';
import { Text } from '../ui/Text';
import { CompanionSprite, type SpriteReaction } from './CompanionSprite';

/** Level progress toward the next companion. */
export function CompanionProgress({ state }: { state: CompanionState }) {
  const theme = useTheme();
  const width = useSharedValue(0);
  const pct = Math.max(3, Math.min(100, state.progressPercent));
  useEffect(() => { width.value = withTiming(pct, { duration: 600, reduceMotion: ReduceMotion.System }); }, [pct, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  if (state.role === 'INSTRUCTOR') {
    return <Text style={{ color: theme.colors.textSecondary, fontSize: 14 }}>All companions are unlocked for instructors.</Text>;
  }
  const next = state.nextUnlock ? COMPANIONS.find(c => c.id === state.nextUnlock!.id) : null;
  return (
    <View>
      <View style={styles.progressTop}>
        <Text style={[styles.level, { color: theme.colors.text }]}>Level {state.level}</Text>
        <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>{state.unlockedIds.length} of {COMPANIONS.length} unlocked</Text>
      </View>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(state.progressPercent) }} style={[styles.track, { backgroundColor: theme.colors.cardSecondary }]}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
      <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
        {next ? `${state.expToNextLevel} XP to level ${state.level + 1} · ${next.name} unlocks at level ${next.unlockLevel}` : "You've unlocked every companion. Amazing!"}
      </Text>
    </View>
  );
}

/** 3-column grid: unlocked companions can be chosen, locked ones show their level. */
export function CompanionGrid({ state, onSelect }: { state: CompanionState; onSelect: (id: CompanionId) => void }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const selected = selectedCompanion(state);
  const [preview, setPreview] = useState<{ id: string; reaction: SpriteReaction } | null>(null);
  const cell = Math.min(80, Math.floor((Math.min(width, 520) - 32 - 20) / 3) - 24);
  return (
    <View style={styles.grid}>
      {COMPANIONS.map(c => {
        const unlocked = state.unlockedIds.includes(c.id);
        const isSelected = selected === c.id;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled: !unlocked }}
            accessibilityLabel={unlocked ? `${c.name}${isSelected ? ', selected' : ''}. ${c.tagline}` : `${c.name}, unlocks at level ${c.unlockLevel}`}
            disabled={!unlocked}
            onPress={() => { tapHaptic('selection'); onSelect(c.id); setPreview({ id: c.id, reaction: { id: 'hop', nonce: Date.now() } }); }}
            style={({ pressed }) => [
              styles.cell,
              { backgroundColor: unlocked ? theme.colors.card : theme.colors.cardSecondary, borderColor: isSelected ? '#FF7517' : 'transparent', opacity: pressed ? 0.75 : 1 },
            ]}
          >
            {isSelected ? <View style={styles.check}><Check size={11} color="#fff" strokeWidth={3} /></View> : null}
            <CompanionSprite id={c.id} size={cell} silhouette={!unlocked} still={!unlocked} reaction={preview?.id === c.id ? preview.reaction : null} />
            <Text style={[styles.name, { color: unlocked ? theme.colors.text : theme.colors.textSecondary }]}>{unlocked ? c.name : '???'}</Text>
            <View style={styles.lvRow}>
              {!unlocked ? <Lock size={11} color={theme.colors.textSecondary} /> : null}
              <Text style={[styles.lv, { color: theme.colors.textSecondary }]}>Lv {c.unlockLevel}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CompanionPicker() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const open = useCompanionStore(s => s.pickerOpen);
  const state = useCompanionStore(s => s.state);
  const close = () => useCompanionStore.getState().setPickerOpen(false);
  if (!state) return null;
  return (
    <SheetModal visible={open} onClose={close} closeAccessibilityLabel="Close companions">
      <View style={[styles.sheet, { backgroundColor: theme.colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <SheetDragHandle>
          <View style={styles.grabberWrap}><View style={[styles.grabber, { backgroundColor: theme.colors.border }]} /></View>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>Companions</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={[styles.close, { backgroundColor: theme.colors.cardSecondary }]}>
              <X size={18} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        </SheetDragHandle>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.card, { backgroundColor: theme.colors.card }]}><CompanionProgress state={state} /></View>
          <CompanionGrid state={state} onSelect={id => void useCompanionStore.getState().select(id)} />
          <Text style={[styles.footer, { color: theme.colors.textSecondary }]}>
            {state.role === 'STUDENT' ? 'Earn XP from classwork, CodeLab and Ohmward to level up and unlock more.' : 'Pick any companion. Your students unlock them as they level up.'}
          </Text>
        </ScrollView>
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden', maxWidth: 560, width: '100%', alignSelf: 'center' },
  grabberWrap: { alignItems: 'center', paddingTop: 8 },
  grabber: { width: 38, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  title: { fontSize: 20, fontWeight: '700' },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, gap: 14 },
  card: { borderRadius: 18, padding: 14 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  level: { fontSize: 15, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: '#FF7517' },
  hint: { fontSize: 12.5, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '31%', flexGrow: 1, alignItems: 'center', borderRadius: 18, borderWidth: 2, paddingTop: 8, paddingBottom: 10 },
  check: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FF7517', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  name: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  lvRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  lv: { fontSize: 11.5 },
  footer: { fontSize: 12.5, textAlign: 'center', marginBottom: 6 },
});
