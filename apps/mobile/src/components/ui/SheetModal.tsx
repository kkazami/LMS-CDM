import React, { createContext, useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn, FadeOut, SlideInDown, SlideOutDown, ZoomIn, ZoomOut,
  useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

const EXIT_MS = 200;
const CLOSE_DISTANCE = 110;
const CLOSE_VELOCITY = 900;

type DragContext = { dragY: SharedValue<number>; onClose: () => void } | null;
const SheetDrag = createContext<DragContext>(null);

/**
 * Modal host with a dimmed backdrop that covers the whole screen (status and
 * navigation bars included), fades in, and closes when tapped. The content
 * slides up from the bottom (sheets) or zooms in (centered cards), and
 * animates out before the modal unmounts. Bottom sheets can be pulled down to
 * close from any area wrapped in <SheetDragHandle>.
 */
export function SheetModal({ visible, onClose, children, placement = 'bottom', closeAccessibilityLabel = 'Close', style, onShow }: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  placement?: 'bottom' | 'center';
  closeAccessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  onShow?: () => void;
}) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const dragY = useSharedValue(0);

  useEffect(() => {
    if (visible) { dragY.value = 0; setMounted(true); return; }
    if (!mounted) return;
    const timer = setTimeout(() => setMounted(false), reduced ? 0 : EXIT_MS);
    return () => clearTimeout(timer);
  }, [visible, mounted, reduced, dragY]);

  const bottom = placement === 'bottom';
  const enter = reduced ? undefined : bottom ? SlideInDown.duration(280) : ZoomIn.duration(200);
  const exit = reduced ? undefined : bottom ? SlideOutDown.duration(EXIT_MS) : ZoomOut.duration(160);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: dragY.value }] }));
  const dim = useAnimatedStyle(() => ({ opacity: 1 - Math.min(dragY.value / 500, 0.6) }));

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose} onShow={onShow}>
      <GestureHandlerRootView style={styles.fill}>
        {visible && (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(200)} exiting={reduced ? undefined : FadeOut.duration(EXIT_MS)} style={StyleSheet.absoluteFill}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, dim]}>
              <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={closeAccessibilityLabel} onPress={onClose} />
            </Animated.View>
          </Animated.View>
        )}
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.host, bottom ? styles.bottom : styles.center]}>
          {visible && (
            <Animated.View entering={enter} exiting={exit} style={[bottom ? styles.sheet : styles.card, style]}>
              <SheetDrag.Provider value={bottom ? { dragY, onClose } : null}>
                <Animated.View style={[styles.follow, bottom && follow]}>{children}</Animated.View>
              </SheetDrag.Provider>
            </Animated.View>
          )}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Wrap a sheet's grabber and header: dragging it down follows the finger and closes the sheet. */
export function SheetDragHandle({ children }: { children: React.ReactNode }) {
  const context = useContext(SheetDrag);
  if (!context) return <>{children}</>;
  return <DragArea context={context}>{children}</DragArea>;
}

function DragArea({ context: { dragY, onClose }, children }: { context: NonNullable<DragContext>; children: React.ReactNode }) {
  const lastVelocity = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    maxPointers: 1,
    cancelsJSResponder: true,
    onUpdate({ translationY, velocityY }) {
      // Follow the finger downwards; resist a little when pulled up.
      dragY.value = translationY > 0 ? translationY : translationY * 0.15;
      lastVelocity.value = velocityY;
    },
    onDeactivate() {
      if (dragY.value > CLOSE_DISTANCE || lastVelocity.value > CLOSE_VELOCITY) scheduleOnRN(onClose);
      else dragY.value = withSpring(0, { damping: 22, stiffness: 260 });
    },
  });
  return <GestureDetector gesture={pan}><Animated.View>{children}</Animated.View></GestureDetector>;
}

/** Full-screen tap target to put behind a hand-made modal card, so tapping outside closes it. */
export function ModalBackdropPress({ onPress, accessibilityLabel = 'Close' }: { onPress: () => void; accessibilityLabel?: string }) {
  return <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  // Absolute like the backdrop so the sheet always reaches the very bottom edge.
  host: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  bottom: { justifyContent: 'flex-end' },
  center: { justifyContent: 'center', alignItems: 'center', padding: 20 },
  sheet: { width: '100%', maxHeight: '92%', alignSelf: 'center' },
  follow: { flexShrink: 1 },
  card: { width: '100%', maxWidth: 380 },
});
