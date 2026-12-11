import { Text } from '../ui/Text';
import React from 'react';
import { type GestureResponderEvent, TouchableOpacity, StyleSheet, ActivityIndicator, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { LucideIcon } from 'lucide-react-native';
import { getOnPrimaryColor } from '../../lib/design-system';
import { SurfacePressable } from '../motion/SurfacePressable';
import { icsFill, icsInk, icsRadius, tapHaptic } from '../../lib/ics-design';
import { iteInk } from '../../lib/ite-design';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

interface ButtonProps {
  title: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  textColor?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading = false,
  disabled = false,
  style,
  textStyle,
  textColor: explicitTextColor,
}: ButtonProps) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const isIte = theme.code === 'ite';
  const useCalm = isIcsV2 || isIte;

  const getContainerStyle = (): ViewStyle => {
    if (useCalm) {
      // Apple-style: filled primary, gray-filled secondary/outline, plain ghost. No outlines.
      switch (variant) {
        case 'primary': return { backgroundColor: theme.colors.primary, borderWidth: 0 };
        case 'danger': return { backgroundColor: theme.colors.danger, borderWidth: 0 };
        case 'secondary':
        case 'outline': return { backgroundColor: icsFill(theme.isDark), borderWidth: 0 };
        case 'ghost': return { backgroundColor: 'transparent', borderWidth: 0 };
      }
    }
    switch (variant) {
      case 'primary':
        return { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary, borderWidth: 1 };
      case 'secondary':
        return { backgroundColor: theme.colors.sidebarMuted, borderColor: theme.colors.sidebarMuted, borderWidth: 1 };
      case 'outline':
        return { backgroundColor: 'transparent', borderColor: theme.colors.border, borderWidth: 1 };
      case 'danger':
        return { backgroundColor: '#EF4444', borderColor: '#EF4444', borderWidth: 1 };
      case 'ghost':
        return { backgroundColor: 'transparent', borderColor: 'transparent', borderWidth: 0 };
    }
  };

  const getTextColor = (): string => {
    if (disabled) return '#9CA3AF';
    if (explicitTextColor) return explicitTextColor;
    if (useCalm) {
      if (variant === 'primary') return getOnPrimaryColor(theme.colors.primary);
      if (variant === 'danger') return theme.isDark ? '#1C1C1E' : '#FFFFFF';
      if (variant === 'secondary') return theme.colors.text;
      return isIte ? iteInk(theme.isDark) : icsInk(theme.isDark);
    }
    switch (variant) {
      case 'primary':
        return getOnPrimaryColor(theme.colors.primary);
      case 'secondary':
      case 'danger':
        return '#FFFFFF';
      case 'outline':
      case 'ghost':
        return theme.colors.text;
    }
  };

  const containerStyle = [
    styles.container,
    getContainerStyle(),
    useCalm && { borderRadius: icsRadius.control + 2, paddingHorizontal: 18, minHeight: 50 },
    useCalm && variant === 'ghost' && { minHeight: 44, paddingHorizontal: 12 },
    disabled && styles.disabledContainer,
    style,
  ];

  const textColor = getTextColor();

  if (useCalm) {
    return (
      <SurfacePressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: disabled || loading, busy: loading }}
        style={({ pressed }) => [containerStyle, pressed && variant === 'ghost' && { opacity: 0.55 }]}
        onPress={event => { if (variant === 'primary' || variant === 'danger') tapHaptic(); onPress(event); }}
        disabled={disabled || loading}
      >
        {loading ? <ActivityIndicator color={textColor} style={styles.icon} /> : Icon && <Icon color={textColor} size={19} strokeWidth={2.1} style={styles.icon} />}
        <Text style={[styles.text, { color: textColor, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 }, textStyle]}>{title}</Text>
      </SurfacePressable>
    );
  }

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={containerStyle}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
    >
        <>
          {loading ? <ActivityIndicator color={textColor} style={styles.icon} /> : Icon && <Icon color={textColor} size={20} style={styles.icon} />}
          <Text style={[styles.text, { color: textColor }, textStyle]}>{title}</Text>
        </>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    minHeight: 48,
  },
  disabledContainer: {
    opacity: 0.5,
  },
  icon: {
    marginRight: 8,
  },
  text: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
