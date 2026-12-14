import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { View } from 'react-native';
import * as Font from 'expo-font';
import { useAuthStore } from '../../stores/auth-store';
import { studentScope } from '../../lib/student-scope';
import { selectMobilePresentation } from '../../lib/mobile-presentation';

const Context = createContext({ isIcsV2: false, fontsReady: false, toolsReturnFocus: { current: null as React.ComponentRef<typeof View> | null } });
let fontLoad: Promise<void> | undefined;
let iteGreetingFontLoad: Promise<void> | undefined;

export function MobilePresentationProvider({ children, subtree }: { children: React.ReactNode; subtree: 'student' | 'teacher' }) {
  const auth = useAuthStore();
  const eligible = selectMobilePresentation(auth, subtree, process.env.EXPO_PUBLIC_ICS_UI_V2 === 'true') === 'ics';
  const isIteFonts = !auth.isLoading && auth.isAuthenticated && Boolean(auth.token) && auth.user?.institute?.code?.trim().toLowerCase() === 'ite';
  const loadFonts = eligible || isIteFonts;
  const isIcsV2 = eligible;
  const [fontsReady, setFontsReady] = useState(false);
  const toolsReturnFocus = useRef<React.ComponentRef<typeof View> | null>(null);
  useEffect(() => {
    if (!loadFonts) return;
    let current = true;
    fontLoad ??= Font.loadAsync({
      'Manrope-Regular': require('../../../assets/fonts/Manrope-Regular.ttf'),
      'Manrope-Medium': require('../../../assets/fonts/Manrope-Medium.ttf'),
      'Manrope-SemiBold': require('../../../assets/fonts/Manrope-SemiBold.ttf'),
      'Manrope-Bold': require('../../../assets/fonts/Manrope-Bold.ttf'),
      'Manrope-ExtraBold': require('../../../assets/fonts/Manrope-ExtraBold.ttf'),
      'DMSerifDisplay-Regular': require('../../../assets/fonts/DMSerifDisplay-Regular.ttf'),
    }).catch(error => { fontLoad = undefined; throw error; });
    if (isIteFonts) {
      iteGreetingFontLoad ??= Font.loadAsync({
        'Lora-SemiBold': require('../../../assets/fonts/Lora-SemiBold.ttf'),
      }).catch(error => { iteGreetingFontLoad = undefined; throw error; });
    }
    const pending = isIteFonts
      ? Promise.all([fontLoad, iteGreetingFontLoad])
      : fontLoad;
    void pending.then(() => { if (current) setFontsReady(true); }).catch(() => {
      // Keep coursework usable with system fonts if local font loading fails.
    });
    return () => { current = false; };
  }, [isIteFonts, loadFonts]);
  const identity = `${auth.user?.id}:${auth.user?.institute.code}:${auth.user?.role}:${studentScope().epoch}`;
  const value = useMemo(() => ({ isIcsV2, fontsReady: loadFonts && fontsReady, toolsReturnFocus }), [isIcsV2, loadFonts, fontsReady]);
  return <Context.Provider value={value}>
    <React.Fragment key={identity}>{children}</React.Fragment>
  </Context.Provider>;
}

export function useMobilePresentation() { return useContext(Context); }
