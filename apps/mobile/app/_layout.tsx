import * as Sentry from '@sentry/react-native';
import { navigationMonitoring } from '../src/lib/sentry';
import React, { useEffect, useRef, useState } from 'react';
import { Slot, useNavigationContainerRef, usePathname, useGlobalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, LogBox, View, AppState, Appearance, type LayoutRectangle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../src/lib/query-client';
import { useThemeStore } from '../src/stores/theme-store';
import { useAuthStore } from '../src/stores/auth-store';
import { ThemeReveal } from '../src/components/motion/ThemeReveal';
import { OfflineNotice } from '../src/components/common/OfflineNotice';
import { AppDialogHost } from '../src/components/ui/AppDialog';
import { StatusScreen } from '../src/components/common/StatusScreen';
import { syncCardQueue } from '../src/lib/flashcard-queue';
import { studentReturnRoute } from '../src/lib/student-navigation';
import { setCachedData } from '../src/lib/offline-storage';
import { useAlertsStore } from '../src/stores/alerts-store';
import { observeUsefulContent } from '../src/lib/performance';
import { registerForPushNotificationsAsync } from '../src/lib/notifications';

// Prevent splash from auto-hiding until we explicitly dismiss it
SplashScreen.preventAutoHideAsync().catch(() => {});

// Suppress known Expo Router 55 / React Native 0.83 warnings
LogBox.ignoreLogs([
  "Can't perform a React state update on a component that hasn't mounted yet",
  /useLinking/,
]);

/** Replaces expo-router's default crash screen for every route. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <SafeAreaProvider>
      <StatusScreen title="Something went wrong" message="This screen could not load. Your saved work is safe. Try again." actionLabel="Try again" onAction={() => { void retry(); }} />
    </SafeAreaProvider>
  );
}

function RootLayout() {
  const contentRef = useRef<React.ComponentRef<typeof View>>(null);
  const [contentLayout, setContentLayout] = useState<LayoutRectangle | null>(null);
  useEffect(() => observeUsefulContent((screen, value) => Sentry.setMeasurement(`mobile.${screen}.useful_content`, value, 'millisecond')), []);
  const pathname = usePathname(), params = useGlobalSearchParams();
  const userId = useAuthStore(s => s.user?.id);
  const returnRoute = studentReturnRoute(pathname, params);
  useEffect(() => { if (userId && returnRoute) void setCachedData('return_intent', returnRoute); }, [userId, returnRoute]);
  const navigationRef = useNavigationContainerRef();
  useEffect(() => { if (navigationRef) navigationMonitoring.registerNavigationContainer(navigationRef); }, [navigationRef]);
  const isDark = useThemeStore((s) => s.isDark);
  const initializeTheme = useThemeStore((s) => s.initializeTheme);
  const initializeAuth = useAuthStore((s) => s.initialize);
  const verified = useAuthStore(s => s.isSessionVerified);
  useEffect(() => { if (verified) void syncCardQueue().catch(() => {}); }, [verified]);
  // After a verified sign-in, register this device for remote push (opt-in via EXPO_PUBLIC_REMOTE_PUSH_ENABLED).
  // registerForPushNotificationsAsync POSTs the token to /api/notifications/push-token.
  const pushRegisteredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!verified || !userId || process.env.EXPO_PUBLIC_REMOTE_PUSH_ENABLED !== 'true') return;
    if (pushRegisteredFor.current === userId) return;
    pushRegisteredFor.current = userId;
    void registerForPushNotificationsAsync(useAuthStore.getState().api).catch(() => { pushRegisteredFor.current = null; });
  }, [verified, userId]);

  useEffect(() => {
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'active') void useAuthStore.getState().validateSession().then(() => {
        const auth = useAuthStore.getState();
        if (auth.isSessionVerified) void useAlertsStore.getState().fetchUnreadCount(auth.api);
      });
    });
    const appearance = Appearance.addChangeListener(({ colorScheme }) => {
      if (useThemeStore.getState().themePreference === 'system') {
        useThemeStore.setState({ isDark: colorScheme === 'dark' });
      }
    });
    return () => { lifecycle.remove(); appearance.remove(); };
  }, []);

  useEffect(() => {
    async function bootstrap() {
      try {
        await Promise.all([
          initializeTheme(),
          initializeAuth(),
        ]);
      } catch (err) {
        console.error('ROOT_BOOTSTRAP_ERROR', err);
      } finally {
        await SplashScreen.hideAsync().catch(() => {});
      }
    }
    bootstrap();
  }, [initializeTheme, initializeAuth]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <View
            ref={contentRef}
            collapsable={false}
            onLayout={({ nativeEvent }) => setContentLayout(nativeEvent.layout)}
            style={[
              styles.container,
              { backgroundColor: isDark ? '#0F1117' : '#FAF8F1' },
            ]}
          >
            <OfflineNotice />
            <Slot />
          </View>
          <ThemeReveal route={pathname} contentRef={contentRef} contentLayout={contentLayout} />
          <AppDialogHost />
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
});

export default Sentry.wrap(RootLayout);
