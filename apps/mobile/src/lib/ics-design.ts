import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { icsPresentation } from './mobile-presentation';

/**
 * ICS (v2) design language: calm, Apple-like system grouped surfaces with the
 * ICS orange used only as a tint. Only applied when `isIcsV2` is on, so IBE and
 * ITE keep their current look.
 */

/** iOS-like type ramp. Sizes are fixed points; no fractional or scaled sizes. */
export const icsType = {
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '800' as const, letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
} as const;

export const icsSpace = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, gutter: 20, section: 28 } as const;
export const icsRadius = { card: 16, control: 12, small: 8, pill: 999 } as const;

/** Apple "system grouped" surfaces, tuned to keep ICS text contrast accessible. */
export const icsSurfaces = {
  light: {
    background: '#F2F2F7',
    surface: '#FFFFFF',
    surfaceAlt: '#F2F2F7',
    card: '#FFFFFF',
    cardSecondary: '#EEEEF3',
    text: '#1C1C1E',
    textSecondary: '#6C6C70',
    textMuted: '#76767B',
    border: '#E3E3E8',
    borderMuted: '#EFEFF4',
    fill: 'rgba(120,120,128,0.12)',
    separator: 'rgba(60,60,67,0.18)',
  },
  dark: {
    background: '#000000',
    surface: '#1C1C1E',
    surfaceAlt: '#2C2C2E',
    card: '#1C1C1E',
    cardSecondary: '#2C2C2E',
    text: '#F5F5F7',
    textSecondary: '#A1A1A6',
    textMuted: '#8E8E93',
    border: '#38383A',
    borderMuted: '#2C2C2E',
    fill: 'rgba(120,120,128,0.24)',
    separator: 'rgba(84,84,88,0.6)',
  },
} as const;

/** Accessible orange for text and icons (the brand orange is kept for fills). */
export function icsInk(dark: boolean) {
  return icsPresentation.accent[dark ? 'dark' : 'light'];
}

/** Soft orange wash for selected rows, icon tiles and badges. */
export function icsTint(dark: boolean) {
  return icsPresentation.tint[dark ? 'dark' : 'light'];
}

export function icsFill(dark: boolean) {
  return icsSurfaces[dark ? 'dark' : 'light'].fill;
}

export function icsSeparator(dark: boolean) {
  return icsSurfaces[dark ? 'dark' : 'light'].separator;
}

/** Light tap feedback for primary actions. Silent where haptics are unavailable. */
export function tapHaptic(kind: 'light' | 'selection' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  const run = kind === 'selection' ? Haptics.selectionAsync()
    : kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'warning' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}
