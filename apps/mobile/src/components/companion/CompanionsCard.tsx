import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useCompanionStore } from '../../stores/companion-store';
import { IcsSectionTitle } from '../institute/IcsCoursePieces';
import { CompanionGrid, CompanionProgress } from './CompanionPicker';

/** Companion collection on the ICS achievements screen. Renders nothing until companion state loads. */
export function CompanionsCard() {
  const theme = useTheme();
  const state = useCompanionStore(s => s.state);
  if (!state) return null;
  return (
    <View style={styles.wrap}>
      <IcsSectionTitle title="Companions" />
      <View style={[styles.card, { backgroundColor: theme.colors.card }]}><CompanionProgress state={state} /></View>
      <CompanionGrid state={state} onSelect={id => void useCompanionStore.getState().select(id)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, marginBottom: 20 },
  card: { borderRadius: 16, padding: 14 },
});
