import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { resolveIteToolExitAction } from '../lib/ite-tool-back';

export interface UseIteToolBackNavigationOptions {
  /**
   * True whenever back should stay inside the tool (in a sub-view, an open modal/sheet,
   * or when a confirmation dialog is required before leaving).
   */
  hasInToolStep: boolean;
  /**
   * Performs one in-tool back step (e.g., close modal, return from quiz to explore,
   * return from sub-view to hub, or prompt to discard unsaved edits).
   */
  onStepBack: () => void;
  /**
   * Optional hook invoked right before exiting the tool (e.g., flush autosave).
   */
  onBeforeExit?: () => void;
}

/**
 * Shared one-step-back controller for native ITE Program Tool screens:
 * - Header back button -> calls `handleBack`
 * - Android hardware / 3-button back -> intercepted via `useFocusEffect` + `BackHandler`
 * - Swipe-back gesture -> intercepted via navigation `beforeRemove` (and iOS gesture lock while in sub-view)
 * - Exiting at the hub -> `router.back()` when history exists, or fallback to `/student/(tabs)/dashboard`.
 */
export function useIteToolBackNavigation({
  hasInToolStep,
  onStepBack,
  onBeforeExit,
}: UseIteToolBackNavigationOptions) {
  const router = useRouter();
  const navigation = useNavigation();

  const allowExitRef = useRef(false);
  const hasInToolStepRef = useRef(hasInToolStep);
  const onStepBackRef = useRef(onStepBack);
  const onBeforeExitRef = useRef(onBeforeExit);

  hasInToolStepRef.current = hasInToolStep;
  onStepBackRef.current = onStepBack;
  onBeforeExitRef.current = onBeforeExit;

  const exitTool = useCallback(() => {
    onBeforeExitRef.current?.();
    allowExitRef.current = true;
    const action = resolveIteToolExitAction(router.canGoBack());
    if (action.type === 'router-back') {
      router.back();
    } else {
      router.replace(action.route as never);
    }
  }, [router]);

  const handleBack = useCallback(() => {
    if (hasInToolStepRef.current) {
      onStepBackRef.current();
      return;
    }
    exitTool();
  }, [exitTool]);

  const allowImmediateRedirect = useCallback(() => {
    allowExitRef.current = true;
  }, []);

  // On iOS native-stack, disable swipe-back while inside an in-tool sub-view so
  // the interactive swipe cannot skip straight past sub-views to the previous route.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    navigation.setOptions({ gestureEnabled: !hasInToolStep });
  }, [navigation, hasInToolStep]);

  // Intercept Android hardware / 3-button back and Android edge swipe-back while focused.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (hasInToolStepRef.current) {
          onStepBackRef.current();
          return true;
        }
        exitTool();
        return true;
      });
      return () => sub.remove();
    }, [exitTool])
  );

  // Intercept navigation removal (swipe-back gesture or programmatic pop) when in a sub-view.
  useEffect(() => {
    const navWithBeforeRemove = navigation as unknown as {
      addListener: (
        event: 'beforeRemove',
        callback: (e: { preventDefault: () => void }) => void
      ) => () => void;
    };
    const unsubscribe = navWithBeforeRemove.addListener('beforeRemove', (e) => {
      if (allowExitRef.current) return;
      if (hasInToolStepRef.current) {
        e.preventDefault();
        onStepBackRef.current();
        return;
      }
      onBeforeExitRef.current?.();
    });
    return unsubscribe;
  }, [navigation]);

  return {
    handleBack,
    exitTool,
    allowImmediateRedirect,
  };
}
