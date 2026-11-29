import React from 'react';
import { StyleSheet } from 'react-native';
import { useQuickNotesShortcut } from '../../hooks/useQuickNotesShortcut';
import { Button } from '../common/Button';

export function RestoreQuickNotes() {
  const { hidden, setHidden } = useQuickNotesShortcut();
  if (!hidden) return null;
  return <Button title="Show Quick Notes" variant="outline" onPress={() => setHidden(false)} style={styles.button} />;
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', marginHorizontal: 16, marginVertical: 8 },
});
