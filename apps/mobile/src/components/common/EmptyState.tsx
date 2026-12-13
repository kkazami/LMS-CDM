import { Text } from '../ui/Text';
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { LucideIcon } from 'lucide-react-native';
import { Button } from './Button';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { icsInk, icsTint } from '../../lib/ics-design';
import { iteInk, iteTint } from '../../lib/ite-design';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon: Icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const isIte = theme.code === 'ite';
  const useCalm = isIcsV2 || isIte;

  if (useCalm) {
    return (
      <View style={[styles.container, { paddingVertical: 40 }]}>
        {Icon && (
          <View style={[styles.iconContainer, { width: 64, height: 64, borderRadius: 32, marginBottom: 16, backgroundColor: isIte ? iteTint(theme.isDark) : icsTint(theme.isDark) }]}>
            <Icon size={28} color={isIte ? iteInk(theme.isDark) : icsInk(theme.isDark)} strokeWidth={2} />
          </View>
        )}
        <Text style={[styles.title, { color: theme.colors.text, fontSize: 20, fontWeight: '700', marginBottom: 6, letterSpacing: -0.3 }]}>{title}</Text>
        <Text style={[styles.message, { color: theme.colors.textSecondary, fontSize: 15, lineHeight: 21, marginBottom: 16, maxWidth: 320 }]}>{message}</Text>
        {actionLabel && onAction && <Button title={actionLabel} onPress={onAction} variant="ghost" />}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {Icon && (
        <View style={[styles.iconContainer, { backgroundColor: theme.colors.background }]}>
          <Icon size={48} color={theme.colors.primary} />
        </View>
      )}
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: theme.colors.sidebarMuted }]}>{message}</Text>
      {actionLabel && onAction && (
        <View style={styles.actionContainer}>
          <Button title={actionLabel} onPress={onAction} variant="outline" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  actionContainer: {
    width: '100%',
    maxWidth: 200,
  },
});
