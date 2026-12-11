import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type AppStateStatus,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { EyeOff, MessageCircle } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { useIteOwlStore } from '../../stores/ite-owl-store';
import { useMoreMenu } from '../navigation/MoreMenuDrawer';
import { useFloatingTabBarHeight } from '../../lib/design-system';
import { iteInk, tapHaptic } from '../../lib/ite-design';
import {
  ITE_OWL_SIZE,
  ITE_OWL_SLEEP_AFTER_MS,
  computeOwlBounds,
  snapOwlToEdge,
  spotToCoordinates,
  type IteOwlEdge,
} from '../../lib/ite-owl-geometry';
import { ITE_NAV_OWL_GAP } from '../../lib/ite-nav-layout';
import { Text } from '../ui/Text';
import { IteLazyOwl, type IteOwlMood } from './IteLazyOwl';

const SNAP_SPRING = {
  damping: 20,
  stiffness: 260,
  reduceMotion: ReduceMotion.System,
};

export function IteOwlDock() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { totalClearance, fabBottom } = useFloatingTabBarHeight();
  const moreMenu = useMoreMenu();

  const user = useAuthStore((s) => s.user);
  const spot = useIteOwlStore((s) => s.spot);
  const hidden = useIteOwlStore((s) => s.hidden);
  const chatOpen = useIteOwlStore((s) => s.chatOpen);
  const owlStatus = useIteOwlStore((s) => s.status);

  const [dragging, setDragging] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [wakeNonce, setWakeNonce] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === 'active'
  );

  const lastTouchRef = useRef(Date.now());

  // Clamp dynamically above the collapsed 56px circle or the 64px expanded pill.
  // When the pill expands, `bounds.maxY` decreases and the effect below moves a low-sitting owl upward.
  const navClearance = Math.max(totalClearance, fabBottom - ITE_NAV_OWL_GAP);

  const bounds = useMemo(
    () =>
      computeOwlBounds({
        width,
        height,
        insetTop: insets.top,
        insetLeft: insets.left,
        insetRight: insets.right,
        tabBarClearance: navClearance,
        size: ITE_OWL_SIZE,
      }),
    [height, insets.left, insets.right, insets.top, navClearance, width]
  );

  // UI-thread shared values (no React re-renders while dragging).
  const x = useSharedValue(bounds.maxX);
  const y = useSharedValue(bounds.maxY);
  const tilt = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0 });
  const didDrag = useSharedValue(false);
  const boundsSV = useSharedValue(bounds);

  useEffect(() => {
    boundsSV.value = bounds;
  }, [bounds, boundsSV]);

  // Move owl cleanly to its clamped resting spot whenever saved spot or screen bounds change.
  useEffect(() => {
    if (!spot) return;
    const target = spotToCoordinates(spot, bounds);
    if (reduced) {
      x.value = target.x;
      y.value = target.y;
    } else {
      x.value = withSpring(target.x, SNAP_SPRING);
      y.value = withSpring(target.y, SNAP_SPRING);
    }
  }, [bounds, reduced, spot, x, y]);

  // Hide while software keyboard is open.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      setMenuOpen(false);
    });
    const subHide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  // Track foreground/background state so sleep timers pause when backgrounded.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, []);

  // Close popover menu when More sheet or chat opens.
  useEffect(() => {
    if (moreMenu.isOpen || chatOpen || hidden) {
      setMenuOpen(false);
    }
  }, [chatOpen, hidden, moreMenu.isOpen]);

  // Drift off to sleep after inactivity while active and visible.
  useEffect(() => {
    if (!appActive || reduced || hidden || chatOpen || moreMenu.isOpen || dragging) {
      return;
    }
    const timer = setInterval(() => {
      if (Date.now() - lastTouchRef.current >= ITE_OWL_SLEEP_AFTER_MS) {
        setSleeping(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [appActive, chatOpen, dragging, hidden, moreMenu.isOpen, reduced]);

  const wake = useCallback(() => {
    lastTouchRef.current = Date.now();
    setSleeping((wasSleeping) => {
      if (wasSleeping) setWakeNonce((n) => n + 1);
      return false;
    });
  }, []);

  const onDragStart = useCallback(() => {
    wake();
    setDragging(true);
    setMenuOpen(false);
    tapHaptic('selection');
  }, [wake]);

  const onDragFinish = useCallback(
    (side: IteOwlEdge, clampedY: number) => {
      setDragging(false);
      tapHaptic('light');
      const snapped = snapOwlToEdge(
        side === 'left' ? bounds.minX : bounds.maxX,
        clampedY,
        bounds
      );
      useIteOwlStore.getState().saveSpot(user, { side: snapped.side, ratio: snapped.ratio });
    },
    [bounds, user]
  );

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    activeOffsetY: [-6, 6],
    maxPointers: 1,
    cancelsJSResponder: true,
    onBegin() {
      didDrag.value = false;
    },
    onActivate() {
      didDrag.value = true;
      start.value = { x: x.value, y: y.value };
      scheduleOnRN(onDragStart);
    },
    onUpdate({ translationX, translationY, velocityX }) {
      const b = boundsSV.value;
      x.value = Math.max(0, Math.min(b.width - b.size, start.value.x + translationX));
      y.value = Math.max(b.minY - 24, Math.min(b.maxY + 24, start.value.y + translationY));
      tilt.value = Math.max(-14, Math.min(14, velocityX / 90));
    },
    onDeactivate() {
      const b = boundsSV.value;
      const side: IteOwlEdge = x.value + b.size / 2 < b.width / 2 ? 'left' : 'right';
      const clampedY = Math.max(b.minY, Math.min(b.maxY, y.value));
      tilt.value = reduced ? 0 : withTiming(0, { duration: 180 });
      scheduleOnRN(onDragFinish, side, clampedY);
    },
  });

  const placedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  if (!spot || hidden || chatOpen || moreMenu.isOpen || keyboardVisible) {
    return null;
  }

  const mood: IteOwlMood = dragging
    ? 'drag'
    : owlStatus !== 'idle'
      ? owlStatus
      : sleeping
        ? 'sleep'
        : 'idle';

  const onRightEdge = spot.side === 'right';
  const accent = iteInk(theme.isDark);

  const handlePress = (event: { nativeEvent: object }) => {
    if (Platform.OS === 'web' && 'detail' in event.nativeEvent && didDrag.value) {
      return;
    }
    wake();
    setMenuOpen(false);
    tapHaptic('light');
    useIteOwlStore.getState().openChat();
  };

  const handleLongPress = () => {
    if (didDrag.value) return;
    wake();
    tapHaptic('selection');
    setMenuOpen((prev) => !prev);
  };

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View pointerEvents="box-none" style={[styles.dock, placedStyle]}>
        {menuOpen && (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(140)}
            exiting={reduced ? undefined : FadeOut.duration(120)}
            style={[
              styles.menu,
              onRightEdge ? { right: ITE_OWL_SIZE + 8 } : { left: ITE_OWL_SIZE + 8 },
              {
                backgroundColor: theme.colors.card,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Pressable
              accessibilityRole="menuitem"
              accessibilityLabel="Open ITE Owl Chat"
              onPress={() => {
                setMenuOpen(false);
                useIteOwlStore.getState().openChat();
              }}
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { backgroundColor: theme.colors.cardSecondary },
              ]}
            >
              <MessageCircle size={17} color={accent} aria-hidden />
              <Text style={[styles.menuText, { color: theme.colors.text }]}>
                Open Owl Chat
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="menuitem"
              accessibilityLabel="Hide Floating Owl"
              onPress={() => {
                setMenuOpen(false);
                useIteOwlStore.getState().setHidden(user, true);
              }}
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { backgroundColor: theme.colors.cardSecondary },
              ]}
            >
              <EyeOff size={17} color={theme.colors.textSecondary} aria-hidden />
              <Text style={[styles.menuText, { color: theme.colors.text }]}>
                Hide Owl
              </Text>
            </Pressable>
          </Animated.View>
        )}

        <GestureDetector gesture={pan}>
          <Pressable
            testID="ite-owl-dock-button"
            accessibilityRole="button"
            accessibilityLabel="ITE Owl Assistant"
            accessibilityHint="Double tap to open chat, hold for options, or drag to move."
            accessibilityActions={[
              { name: 'activate', label: 'Open Owl Chat' },
              { name: 'longpress', label: 'Show Owl Options' },
              { name: 'magicTap', label: 'Open Owl Chat' },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'longpress') {
                setMenuOpen(true);
              } else {
                wake();
                setMenuOpen(false);
                useIteOwlStore.getState().openChat();
              }
            }}
            onPress={handlePress}
            onLongPress={handleLongPress}
            delayLongPress={450}
            style={styles.hit}
          >
            <View
              pointerEvents="none"
              style={[
                styles.shadow,
                {
                  backgroundColor: theme.isDark
                    ? 'rgba(0, 0, 0, 0.38)'
                    : 'rgba(15, 23, 42, 0.14)',
                },
              ]}
            />
            <IteLazyOwl
              size={ITE_OWL_SIZE}
              mood={mood}
              wakeNonce={wakeNonce}
              tilt={tilt}
              isDark={theme.isDark}
            />
          </Pressable>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 11,
  },
  dock: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: ITE_OWL_SIZE,
    height: ITE_OWL_SIZE,
  },
  hit: {
    width: ITE_OWL_SIZE,
    height: ITE_OWL_SIZE,
  },
  shadow: {
    position: 'absolute',
    left: ITE_OWL_SIZE * 0.2,
    right: ITE_OWL_SIZE * 0.2,
    bottom: 1,
    height: 6,
    borderRadius: 6,
  },
  menu: {
    position: 'absolute',
    bottom: ITE_OWL_SIZE * 0.35,
    width: 196,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  menuText: {
    fontSize: 15,
    fontWeight: '500',
  },
});
