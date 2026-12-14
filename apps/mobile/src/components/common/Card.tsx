import { Text } from '../ui/Text';
import React from 'react';
import { View, StyleSheet, TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useMobilePresentation } from '../presentation/MobilePresentation';

interface CardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  themedBorder?: boolean;
}

export function Card({ title, subtitle, children, onPress, style, themedBorder = false }: CardProps) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const useCalm = isIcsV2 || theme.code === 'ite';
  // Children live in the inner content view, so layout rules in `style` must reach it too.
  const { alignItems, justifyContent, gap } = StyleSheet.flatten(style) ?? {};

  const CardContent = (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.card, borderColor: themedBorder ? theme.colors.primary : theme.colors.border },
        useCalm && { borderRadius: 16, borderWidth: 0, shadowOpacity: 0, elevation: 0 },
        style,
      ]}
    >
      {(title || subtitle) && (
        <View style={[styles.header, useCalm && { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 0 }]}>
          {title && <Text style={[styles.title, { color: theme.colors.text }, useCalm && { fontSize: 17, lineHeight: 22, letterSpacing: -0.2 }]}>{title}</Text>}
          {subtitle && <Text style={[styles.subtitle, { color: useCalm ? theme.colors.textSecondary : theme.colors.sidebarMuted }]}>{subtitle}</Text>}
        </View>
      )}
      <View style={[styles.content, useCalm && { padding: 16, paddingTop: title || subtitle ? 4 : 16 }, { alignItems, justifyContent, gap }]}>{children}</View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={onPress}>
        {CardContent}
      </TouchableOpacity>
    );
  }

  return CardContent;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 16,
  },
  header: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  content: {
    padding: 16,
  },
});
