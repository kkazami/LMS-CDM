import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, type LucideIcon } from 'lucide-react-native';
import { Text } from '../ui/Text';
import { Button } from './Button';
import { useTheme } from '../../hooks/useTheme';

/** Full-screen, themed replacement for the framework's default crash and missing-page screens. */
export function StatusScreen({ title, message, actionLabel, onAction, icon: Icon = AlertTriangle }: {
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  icon?: LucideIcon;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <View accessibilityRole="alert" style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <View style={[styles.badge, { backgroundColor: `${theme.colors.primary}1F` }]}>
          <Icon size={28} color={theme.colors.primary} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
        <Text style={[styles.message, { color: theme.colors.textSecondary }]}>{message}</Text>
        <Button title={actionLabel} onPress={onAction} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 10, padding: 28, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: 10 },
});
