import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CloudOff } from 'lucide-react-native';
import { Text } from './Text';
import { useTheme } from '../../hooks/useTheme';

/** Shown when a screen is displaying data saved on this device instead of fresh data. */
export function SavedDataHint({ visible, label = 'data', onRetry }: { visible: boolean; label?: string; onRetry?: () => void }) {
  const theme = useTheme();
  if (!visible) return null;
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`Showing saved ${label}. Pull down or tap retry to refresh when you are online.`}
      style={[styles.row, { backgroundColor: theme.colors.cardSecondary, borderColor: theme.colors.border }]}
    >
      <CloudOff size={16} color={theme.colors.textSecondary} />
      <Text style={[styles.text, { color: theme.colors.textSecondary }]}>
        Showing saved {label}. Reconnect to see the latest.
      </Text>
      {onRetry && (
        <Text accessibilityRole="button" onPress={onRetry} style={[styles.retry, { color: theme.colors.primary }]}>Retry</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 6 },
  text: { flex: 1, fontSize: 12, fontWeight: '500' },
  retry: { fontSize: 13, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 8 },
});
