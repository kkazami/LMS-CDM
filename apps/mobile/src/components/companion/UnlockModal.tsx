import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { companionInfo, isCompanionId, type CompanionId } from '@lms/companions';
import { useTheme } from '../../hooks/useTheme';
import { tapHaptic } from '../../lib/ics-design';
import { useCompanionStore } from '../../stores/companion-store';
import { SheetModal } from '../ui/SheetModal';
import { Text } from '../ui/Text';
import { CompanionSprite } from './CompanionSprite';

/** Celebrates companions unlocked since the student last looked, one at a time. */
export function UnlockModal() {
  const theme = useTheme();
  const newly = useCompanionStore(s => s.state?.newlyUnlocked);
  const assistantOpen = useCompanionStore(s => s.assistantOpen);
  const [queue, setQueue] = useState<CompanionId[]>([]);

  useEffect(() => {
    const ids = (newly ?? []).filter(isCompanionId);
    if (ids.length) { setQueue(ids); tapHaptic('success'); }
  }, [newly]);

  const current = queue[0];
  const advance = (choose: boolean) => {
    const store = useCompanionStore.getState();
    if (choose && current) void store.select(current);
    const rest = queue.slice(1);
    setQueue(rest);
    if (!rest.length) void store.markSeen();
  };

  if (!current) return null;
  const info = companionInfo(current);
  return (
    <SheetModal visible={!!current && !assistantOpen} onClose={() => advance(false)} placement="center" closeAccessibilityLabel="Maybe later">
      <View accessibilityViewIsModal style={[styles.card, { backgroundColor: theme.colors.card }]}>
        <View style={[styles.hero, { backgroundColor: `${info.accent}66` }]}>
          <Text style={[styles.kicker, { color: info.ink }]}>NEW COMPANION</Text>
          <CompanionSprite key={current} id={current} size={128} reaction={{ id: 'celebrate', nonce: queue.length }} />
        </View>
        <View style={styles.body}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{info.name} joined you!</Text>
          <Text style={[styles.desc, { color: theme.colors.textSecondary }]}>{info.tagline} Unlocked at level {info.unlockLevel}.</Text>
          <Pressable accessibilityRole="button" onPress={() => advance(true)} style={({ pressed }) => [styles.primary, { opacity: pressed ? 0.85 : 1 }]}>
            <Text style={styles.primaryText}>Switch to {info.name}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => advance(false)} style={styles.secondary}>
            <Text style={[styles.secondaryText, { color: theme.colors.textSecondary }]}>{queue.length > 1 ? 'Next' : 'Maybe later'}</Text>
          </Pressable>
        </View>
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, overflow: 'hidden' },
  hero: { alignItems: 'center', paddingTop: 22, paddingBottom: 6 },
  kicker: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1.4, marginBottom: 4 },
  body: { paddingHorizontal: 22, paddingBottom: 20, alignItems: 'stretch' },
  title: { fontSize: 21, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  desc: { fontSize: 14, lineHeight: 19, textAlign: 'center', marginTop: 4 },
  primary: { backgroundColor: '#FF7517', borderRadius: 999, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  secondaryText: { fontSize: 15, fontWeight: '600' },
});
