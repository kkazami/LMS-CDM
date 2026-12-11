import { useMemo } from 'react';
import { useAuthStore } from '../stores/auth-store';
import { useThemeStore } from '../stores/theme-store';
import { getInstituteTheme, type InstituteTheme } from '../lib/theme';
import { useMobilePresentation } from '../components/presentation/MobilePresentation';
import { icsSurfaces } from '../lib/ics-design';
import { iteSemantics } from '../lib/ite-design';

export function useTheme(): InstituteTheme {
  const user = useAuthStore((state) => state.user);
  const isDark = useThemeStore((state) => state.isDark);
  const { isIcsV2 } = useMobilePresentation();

  return useMemo(() => {
    const base = getInstituteTheme(user?.institute?.code || 'ics', isDark);
    if (base.code === 'ite') {
      const { fill: _fill, separator: _separator, ...surfaces } = icsSurfaces[isDark ? 'dark' : 'light'];
      return { ...base, colors: { ...base.colors, ...surfaces, ...iteSemantics[isDark ? 'dark' : 'light'] } };
    }
    if (!isIcsV2 || base.code !== 'ics') return base;
    // ICS v2: Apple-like grouped surfaces; brand and semantic colors are unchanged.
    const { fill: _fill, separator: _separator, ...surfaces } = icsSurfaces[isDark ? 'dark' : 'light'];
    return { ...base, colors: { ...base.colors, ...surfaces } };
  }, [user?.institute?.code, isDark, isIcsV2]);
}
