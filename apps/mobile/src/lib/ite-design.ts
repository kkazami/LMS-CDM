import {
  icsType,
  icsSpace,
  icsRadius,
  icsSurfaces,
  icsFill,
  icsSeparator,
  tapHaptic,
} from './ics-design';
import type { InstituteTheme } from './theme';

/**
 * ITE visual tokens aligned with the ICS v2 calm Apple-grouped design language.
 * Neutral grouped surfaces, typography, spacing, and radii come directly from
 * `ics-design.ts`; ITE keeps its institute blue strictly as an accessible tint
 * and accent ink (WCAG AA >= 4.5:1 on both light and dark grouped surfaces).
 */
export const iteAccent = {
  light: '#1D4ED8',
  dark: '#60A5FA',
} as const;

export const iteTintColors = {
  light: '#EFF6FF',
  dark: '#172554',
} as const;

export const iteSemantics = {
  light: {
    success: '#047857',
    warning: '#92400E',
    danger: '#B42318',
    info: '#1D4ED8',
  },
  dark: {
    success: '#6EE7B7',
    warning: '#FCD34D',
    danger: '#FCA5A5',
    info: '#93C5FD',
  },
} as const;

/** Accessible ITE blue for foreground text and icons. */
export function iteInk(dark: boolean): string {
  return iteAccent[dark ? 'dark' : 'light'];
}

/** Soft ITE blue wash for icon tiles, pills, and subtle highlights. */
export function iteTint(dark: boolean): string {
  return iteTintColors[dark ? 'dark' : 'light'];
}

export function isIteTheme(theme: InstituteTheme): boolean {
  return theme.code === 'ite';
}

export {
  icsType as iteType,
  icsSpace as iteSpace,
  icsRadius as iteRadius,
  icsSurfaces as iteSurfaces,
  icsFill as iteFill,
  icsSeparator as iteSeparator,
  tapHaptic,
};
