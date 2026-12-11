import { TextInput } from '../ui/TextInput';
import { Text } from '../ui/Text';
import React, { useState } from 'react';
import { View, StyleSheet, TextInputProps } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useMobilePresentation } from '../presentation/MobilePresentation';

import type { InstituteTheme } from '../../lib/theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  ringColor?: string;
  theme?: InstituteTheme;
}

export function Input({ label, error, ringColor, theme: propTheme, ...props }: InputProps) {
  const hookTheme = useTheme();
  const { isIcsV2, fontsReady } = useMobilePresentation();
  const theme = propTheme || hookTheme;
  const useCalm = isIcsV2 || theme.code === 'ite';
  const [isFocused, setIsFocused] = useState(false);

  const activeBorder = ringColor || theme.colors.ring;

  return (
    <View style={styles.container}>
      {label && <Text style={[styles.label, { color: theme.colors.text }, useCalm && { color: theme.colors.textSecondary, fontSize: 13, fontWeight: '600', marginLeft: 4 }]}>{label}</Text>}
      <TextInput
        accessibilityLabel={props.accessibilityLabel ?? label}
        accessibilityHint={error ?? props.accessibilityHint}
        style={[
          styles.input,
          {
            borderColor: error ? '#EF4444' : isFocused ? activeBorder : theme.colors.border,
            color: theme.colors.text,
            backgroundColor: theme.isDark ? theme.colors.surfaceAlt : theme.colors.surface,
            ...(useCalm ? {
              borderRadius: 12, minHeight: 50, paddingHorizontal: 14,
              backgroundColor: theme.colors.cardSecondary,
              borderWidth: error || isFocused ? 1.5 : 0,
              ...(fontsReady ? { fontFamily: 'Manrope-Regular' } : {}),
            } : {}),
          },
        ]}
        placeholderTextColor={theme.colors.textSecondary}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        {...props}
      />
      {!!error && <Text accessibilityRole="alert" style={[styles.error, { color: theme.isDark ? '#FCA5A5' : '#B42318' }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  error: {
    color: '#EF4444',
    fontSize: 12,
    marginTop: 4,
  },
});
