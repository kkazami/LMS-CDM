export const ITE_GREETING_FONT_FAMILY = 'Lora-SemiBold';

export interface IteGreetingFontStyle {
  fontFamily: typeof ITE_GREETING_FONT_FAMILY;
  fontWeight: '600';
}

export interface IteGreetingMetrics {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  maxFontSizeMultiplier: number;
}

/**
 * Returns the ITE-only serif greeting font style strictly when the active
 * institute is `ite` and bundled fonts have finished loading.
 * ICS keeps DM Serif Display; IBE and other institutes remain unchanged.
 */
export function getIteGreetingFontStyle(
  instituteCode: string | null | undefined,
  fontsReady: boolean
): IteGreetingFontStyle | null {
  if (!fontsReady) return null;
  if ((instituteCode ?? '').trim().toLowerCase() !== 'ite') return null;
  return {
    fontFamily: ITE_GREETING_FONT_FAMILY,
    fontWeight: '600',
  };
}

/**
 * Responsive typography metrics for the ITE dashboard greeting so long names
 * and large accessibility font scales wrap cleanly without clipping or overflow.
 */
export function computeIteGreetingMetrics(screenWidth: number): IteGreetingMetrics {
  const fontSize = screenWidth < 360 ? 26 : 30;
  return {
    fontSize,
    lineHeight: Math.round(fontSize * 1.28),
    letterSpacing: -0.35,
    maxFontSizeMultiplier: 1.5,
  };
}
