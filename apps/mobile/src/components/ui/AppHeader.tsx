import { Text } from './Text';
import React from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronLeft } from 'lucide-react-native';
import { icsInk, icsType, tapHaptic } from '../../lib/ics-design';
import { iteInk } from '../../lib/ite-design';
import { useTheme } from '../../hooks/useTheme';
import { useResponsive } from '../../hooks/useResponsive';
import { TOUCH_TARGET } from '../../lib/typography';
import { useMobilePresentation } from '../presentation/MobilePresentation';

export interface HeaderIconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

/**
 * Accessible Icon Button for header actions:
 * - Guarantees minimum 44x44 touch target
 * - Includes 10px hitSlop on all sides
 * - Requires explicit accessibilityLabel
 */
export function HeaderIconButton({
  onPress,
  accessibilityLabel,
  children,
  style,
  disabled = false,
}: HeaderIconButtonProps) {
  const { isIcsV2 } = useMobilePresentation();
  const theme = useTheme();
  const useCalm = isIcsV2 || theme.code === 'ite';
  return (
    <TouchableOpacity
      onPress={useCalm ? () => { tapHaptic('selection'); onPress(); } : onPress}
      disabled={disabled}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      activeOpacity={0.7}
      style={[styles.iconButton, useCalm && { minWidth: 44, minHeight: 44, borderRadius: 22 }, style]}
    >
      {children}
    </TouchableOpacity>
  );
}

export interface AppHeaderProps {
  title: string;
  titleNumberOfLines?: number;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  backgroundColor?: string;
  backAccessibilityLabel?: string;
}

/**
 * Foundation AppHeader primitive:
 * - Uses status-bar aware top padding via useResponsive
 * - Guaranteed 44x44 icon buttons with required accessibilityLabel
 * - Supports theme tokens, dark mode, and dynamic font scaling with minHeight
 */
export function AppHeader({
  title,
  titleNumberOfLines = 1,
  subtitle,
  showBack = false,
  onBack,
  rightAction,
  style,
  backgroundColor,
  backAccessibilityLabel = 'Go back',
}: AppHeaderProps) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const isIte = theme.code === 'ite';
  const useCalm = isIcsV2 || isIte;
  const router = useRouter();
  const { s, font, headerPaddingTop, maxFontSizeMultiplier } = useResponsive();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  if (useCalm) {
    const ink = isIte ? iteInk(theme.isDark) : icsInk(theme.isDark);
    const bg = backgroundColor || theme.colors.background;
    // Detail screens: compact bar with a centered title, like an iOS navigation bar.
    if (showBack) {
      return (
        <View style={[{ backgroundColor: bg, paddingTop: headerPaddingTop }, style]}>
          <View style={v2.bar}>
            <View style={v2.side}>
              <TouchableOpacity
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel={backAccessibilityLabel}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.6}
                style={v2.back}
              >
                <ChevronLeft size={28} color={ink} strokeWidth={2.2} />
              </TouchableOpacity>
            </View>
            <View style={v2.center}>
              <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.3}
                style={[icsType.headline, { color: theme.colors.text, textAlign: 'center' }]}>
                {title}
              </Text>
              {Boolean(subtitle) && (
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3}
                  style={[icsType.caption, { color: theme.colors.textSecondary, textAlign: 'center', fontWeight: '400' }]}>
                  {subtitle}
                </Text>
              )}
            </View>
            <View style={[v2.side, v2.right]}>{rightAction}</View>
          </View>
        </View>
      );
    }
    // Top-level screens: iOS large title.
    return (
      <View style={[{ backgroundColor: bg, paddingTop: headerPaddingTop }, style]}>
        {rightAction ? <View style={[v2.bar, { justifyContent: 'flex-end' }]}>{rightAction}</View> : <View style={{ height: 8 }} />}
        <View style={v2.large}>
          <Text accessibilityRole="header" numberOfLines={titleNumberOfLines > 1 ? titleNumberOfLines : 2} maxFontSizeMultiplier={1.25}
            style={[icsType.largeTitle, { color: theme.colors.text }]}>
            {title}
          </Text>
          {Boolean(subtitle) && (
            <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[icsType.callout, { color: theme.colors.textSecondary, marginTop: 2 }]}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: backgroundColor || (isIcsV2 ? theme.colors.background : theme.colors.card),
          paddingTop: headerPaddingTop,
          borderBottomColor: theme.colors.border,
        },
        isIcsV2 && { borderBottomWidth: 0 },
        style,
      ]}
    >
      <View style={[styles.content, { paddingHorizontal: s(16), paddingBottom: s(12) }]}>
        {showBack && (
          <HeaderIconButton
            onPress={handleBack}
            accessibilityLabel={backAccessibilityLabel}
            style={{ marginRight: s(8) }}
          >
            <ArrowLeft size={s(20)} color={theme.colors.text} />
          </HeaderIconButton>
        )}

        <View style={[styles.textContainer, { marginRight: rightAction ? s(8) : s(12) }]}>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontSize: font(20),
                lineHeight: font(26),
              },
            ]}
            accessibilityRole="header"
            numberOfLines={isIcsV2 ? undefined : titleNumberOfLines}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
          >
            {title}
          </Text>
          {Boolean(subtitle) && (
            <Text
              style={[
                styles.subtitle,
                {
                  color: theme.colors.textSecondary,
                  fontSize: font(12.5),
                  lineHeight: font(17),
                },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
            >
              {subtitle}
            </Text>
          )}
        </View>

        {rightAction && (
          <View style={[styles.rightContainer, { marginLeft: s(8) }]}>
            {rightAction}
          </View>
        )}
      </View>
    </View>
  );
}

const v2 = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 8 },
  side: { flex: 1, flexBasis: 0, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end', gap: 2 },
  center: { flexShrink: 1, maxWidth: '64%', alignItems: 'center' },
  back: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 2 },
  large: { paddingHorizontal: 20, paddingBottom: 12 },
});

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  iconButton: {
    minWidth: TOUCH_TARGET ?? 44,
    minHeight: TOUCH_TARGET ?? 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 38,
  },
  title: {
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
