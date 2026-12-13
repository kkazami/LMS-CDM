import { Text } from './Text';
import React from 'react';
import {
  Modal,
  View,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useResponsive } from '../../hooks/useResponsive';
import { radius, spacing } from '../../lib/theme';
import { HeaderIconButton } from './AppHeader';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useReducedMotion } from '../../lib/design-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TouchableOpacity } from 'react-native';
import { icsInk, icsType } from '../../lib/ics-design';
import { iteInk } from '../../lib/ite-design';
import { SheetModal, SheetDragHandle, ModalBackdropPress } from './SheetModal';

export interface FormModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Sticky action buttons rendered pinned at the bottom of the modal card. */
  actions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  closeAccessibilityLabel?: string;
}

/**
 * Foundation FormModal primitive:
 * - Proper KeyboardAvoidingView (iOS: 'padding', Android: 'height')
 * - ScrollView with keyboardShouldPersistTaps="handled"
 * - Sticky action buttons at the bottom
 * - Accessible 44x44 close button with REQUIRED accessibilityLabel
 * - Dark mode supported via theme tokens
 */
export function FormModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  actions,
  style,
  contentContainerStyle,
  closeAccessibilityLabel = 'Close modal',
}: FormModalProps) {
  const theme = useTheme();
  const { isIcsV2 } = useMobilePresentation();
  const isIte = theme.code === 'ite';
  const useCalm = isIcsV2 || isIte;
  const reduced = useReducedMotion();
  const { s, font, maxFontSizeMultiplier, isLargePhone } = useResponsive();
  const insets = useSafeAreaInsets();

  if (useCalm) {
    // iOS-style sheet: slides up from the bottom, grabber, centered title, "Close" text action.
    return (
      <SheetModal visible={visible} onClose={onClose} closeAccessibilityLabel={closeAccessibilityLabel}>
            <View accessibilityViewIsModal style={[v2.sheet, { backgroundColor: theme.colors.card, paddingBottom: actions ? 0 : Math.max(insets.bottom, 12) }, isLargePhone && v2.sheetWide, style]}>
              <SheetDragHandle>
              <View style={[v2.grabber, { backgroundColor: theme.colors.border }]} />
              <View style={v2.header}>
                <View style={v2.headerSide} />
                <View style={v2.headerCenter}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[icsType.headline, { color: theme.colors.text, textAlign: 'center' }]}>{title}</Text>
                  {Boolean(subtitle) && <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[icsType.caption, { color: theme.colors.textSecondary, textAlign: 'center', fontWeight: '400' }]}>{subtitle}</Text>}
                </View>
                <View style={[v2.headerSide, { alignItems: 'flex-end' }]}>
                  <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={closeAccessibilityLabel} hitSlop={10} style={v2.close}>
                    <Text style={[icsType.headline, { color: isIte ? iteInk(theme.isDark) : icsInk(theme.isDark), fontWeight: '500' }]}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
              </SheetDragHandle>
              <ScrollView style={styles.body} contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }, contentContainerStyle]}
                keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {children}
              </ScrollView>
              {Boolean(actions) && (
                <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) }}>{actions}</View>
              )}
            </View>
      </SheetModal>
    );
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType={isIcsV2 && reduced ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <ModalBackdropPress onPress={onClose} accessibilityLabel={closeAccessibilityLabel} />
        <KeyboardAvoidingView
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardAvoider}
        >
          <View
            accessibilityViewIsModal={isIcsV2 || undefined}
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.card,
                borderColor: theme.colors.border,
                borderRadius: isIcsV2 ? 24 : radius.xl,
              },
              isLargePhone && styles.cardTablet,
              style,
            ]}
          >
            {/* Header */}
            <View
              style={[
                styles.header,
                {
                  borderBottomColor: theme.colors.border,
                  paddingHorizontal: s(spacing.lg),
                  paddingVertical: s(spacing.md),
                },
              ]}
            >
              <View style={styles.headerText}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: theme.colors.text,
                      fontSize: font(18),
                      lineHeight: font(24),
                    },
                  ]}
                  numberOfLines={1}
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

              <HeaderIconButton
                onPress={onClose}
                accessibilityLabel={closeAccessibilityLabel}
              >
                <X size={s(20)} color={theme.colors.textSecondary} />
              </HeaderIconButton>
            </View>

            {/* Scrollable Form Body */}
            <ScrollView
              style={styles.body}
              contentContainerStyle={[
                styles.bodyContent,
                { padding: s(spacing.lg) },
                contentContainerStyle,
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>

            {/* Sticky Actions Bar */}
            {Boolean(actions) && (
              <View
                style={[
                  styles.actionsBar,
                  {
                    borderTopColor: theme.colors.border,
                    backgroundColor: theme.colors.surfaceAlt,
                    paddingHorizontal: s(spacing.lg),
                    paddingVertical: s(spacing.md),
                  },
                ]}
              >
                {actions}
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const v2 = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  avoider: { width: '100%', justifyContent: 'flex-end' },
  sheet: { width: '100%', flexShrink: 1, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', alignSelf: 'center' },
  sheetWide: { maxWidth: 620, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, marginBottom: 24 },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 6 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 12 },
  headerSide: { flex: 1, flexBasis: 0 },
  headerCenter: { flexShrink: 1, maxWidth: '60%', alignItems: 'center' },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 8 },
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  keyboardAvoider: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxHeight: '90%',
    flexShrink: 1,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardTablet: {
    maxWidth: 540,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    minHeight: 52,
  },
  headerText: {
    flex: 1,
    minHeight: 24,
    justifyContent: 'center',
    paddingRight: 8,
  },
  title: {
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    flexGrow: 1,
  },
  actionsBar: {
    borderTopWidth: 1,
    minHeight: 56,
    justifyContent: 'center',
  },
});
