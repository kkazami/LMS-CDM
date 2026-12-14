import React, { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Font from 'expo-font';
import Animated, { FadeIn, FadeInUp, FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, Trash2, XCircle } from 'lucide-react-native';
import { Text } from './Text';
import { useTheme } from '../../hooks/useTheme';
import { getOnPrimaryColor } from '../../lib/design-system';

export type DialogButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type DialogOptions = { cancelable?: boolean; onDismiss?: () => void };
export type ToastInput = { title: string; message?: string; preset?: 'done' | 'error' | 'none'; duration?: number; haptic?: string };

type Dialog = { id: number; title: string; message?: string; buttons: DialogButton[]; options?: DialogOptions };
type Toast = ToastInput & { id: number };

let nextId = 0;
let state: { dialogs: Dialog[]; toast: Toast | null } = { dialogs: [], toast: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => state;

/** In-app replacement for Alert.alert. Same arguments and button behaviour, drawn in the LMS theme. */
export function showAlert(title: string, message?: string, buttons?: DialogButton[], options?: DialogOptions) {
  set({ dialogs: [...state.dialogs, { id: ++nextId, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options }] });
}

/** Short, non-blocking confirmation of something that already happened. */
export function showToast(toast: ToastInput) {
  set({ toast: { ...toast, id: ++nextId } });
}

const close = (id: number) => set({ dialogs: state.dialogs.filter(dialog => dialog.id !== id) });
const FAILURE = /error|fail|unable|could not|couldn’t|couldn't|cannot|invalid|unavailable|denied|offline/i;
const CAUTION = /required|unsaved|attention|unclear|needed|first|no /i;
const font = (weight: 'Regular' | 'SemiBold' | 'Bold') => Font.isLoaded(`Manrope-${weight}`) ? { fontFamily: `Manrope-${weight}` } : null;

/** Draws above any open React Native modal: iOS needs a window overlay, elsewhere a later Modal wins. */
function Layer({ onRequestClose, children }: { onRequestClose: () => void; children: React.ReactNode }) {
  if (Platform.OS === 'ios') return <FullWindowOverlay><View style={StyleSheet.absoluteFill}>{children}</View></FullWindowOverlay>;
  return <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onRequestClose}>{children}</Modal>;
}

function DialogCard({ dialog }: { dialog: Dialog }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { id, title, message, buttons, options } = dialog;
  const destructive = buttons.some(button => button.style === 'destructive');
  const tone = destructive ? 'destructive' : FAILURE.test(title) ? 'error' : CAUTION.test(title) ? 'warning' : buttons.length > 1 ? 'question' : /saved|success|complete|created|cancelled/i.test(title) ? 'success' : 'info';
  const Icon = { destructive: Trash2, error: XCircle, warning: AlertTriangle, question: HelpCircle, success: CheckCircle2, info: Info }[tone];
  const accent = tone === 'destructive' || tone === 'error' ? theme.colors.danger : tone === 'warning' ? theme.colors.warning : tone === 'success' ? theme.colors.success : theme.colors.primary;
  const dismiss = () => { if (!options?.cancelable) return; close(id); options.onDismiss?.(); };

  useEffect(() => { AccessibilityInfo.announceForAccessibility(message ? `${title}. ${message}` : title); }, [title, message]);

  // Two buttons sit side by side (dismissive one first); three or more stack.
  const stacked = buttons.length > 2;
  const ordered = [...buttons].sort((a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel'));

  return (
    <Layer onRequestClose={dismiss}>
      <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessible={false} />
        <Animated.View
          entering={reduced ? undefined : ZoomIn.duration(180)}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
        >
          <View style={[styles.accent, { backgroundColor: theme.colors.primary }]} />
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} bounces={false}>
            <View style={[styles.badge, { backgroundColor: `${accent}1F` }]}>
              <Icon size={26} color={accent} />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }, font('Bold')]}>{title}</Text>
            {Boolean(message) && <Text style={[styles.message, { color: theme.colors.textSecondary }, font('Regular')]}>{message}</Text>}
          </ScrollView>
          <View style={[styles.actions, stacked && styles.actionsStacked]}>
            {(stacked ? [...ordered].reverse() : ordered).map((button, index) => {
              const quiet = button.style === 'cancel';
              const background = quiet ? (theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)') : button.style === 'destructive' ? (theme.isDark ? '#DC2626' : '#C81E1E') : theme.colors.primary;
              const color = quiet ? theme.colors.text : button.style === 'destructive' ? '#FFFFFF' : getOnPrimaryColor(theme.colors.primary);
              return (
                <Pressable
                  key={`${button.text}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={button.text ?? 'OK'}
                  onPress={() => { close(id); button.onPress?.(); }}
                  style={({ pressed }) => [styles.button, !stacked && styles.buttonRow, { backgroundColor: background, opacity: pressed ? 0.8 : 1 }]}
                >
                  <Text style={[styles.buttonText, { color }, font('SemiBold')]}>{button.text ?? 'OK'}</Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Layer>
  );
}

function ToastCard({ toast }: { toast: Toast }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const failed = toast.preset === 'error';
  const accent = failed ? theme.colors.danger : theme.colors.success;
  const Icon = failed ? XCircle : CheckCircle2;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(toast.message ? `${toast.title}. ${toast.message}` : toast.title);
    const timer = setTimeout(() => { if (state.toast?.id === toast.id) set({ toast: null }); }, (toast.duration ?? (failed ? 4 : 2.5)) * 1000);
    return () => clearTimeout(timer);
  }, [toast, failed]);

  const card = (
    <Animated.View
      entering={reduced ? undefined : FadeInUp.duration(220)}
      exiting={reduced ? undefined : FadeOut.duration(160)}
      pointerEvents="box-none"
      style={[styles.toastHost, { top: insets.top + 8 }]}
    >
      <Pressable
        accessibilityRole="alert"
        onPress={() => set({ toast: null })}
        style={[styles.toast, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
      >
        <View style={[styles.toastBar, { backgroundColor: theme.colors.primary }]} />
        <Icon size={20} color={accent} />
        <View style={styles.toastText}>
          <Text style={[styles.toastTitle, { color: theme.colors.text }, font('SemiBold')]}>{toast.title}</Text>
          {Boolean(toast.message) && <Text style={[styles.toastMessage, { color: theme.colors.textSecondary }, font('Regular')]}>{toast.message}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
  return Platform.OS === 'ios'
    ? <FullWindowOverlay><View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{card}</View></FullWindowOverlay>
    : card;
}

/** Mounted once in the root layout; every screen and role shares it. */
export function AppDialogHost() {
  const { dialogs, toast } = useSyncExternalStore(subscribe, snapshot, snapshot);
  const dialog = dialogs[dialogs.length - 1];
  return (
    <>
      {toast && <ToastCard key={toast.id} toast={toast} />}
      {dialog && <DialogCard key={dialog.id} dialog={dialog} />}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8,10,16,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, maxHeight: '85%', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', elevation: 12, shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  accent: { height: 4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 22, paddingBottom: 6, gap: 8 },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, padding: 18 },
  actionsStacked: { flexDirection: 'column' },
  button: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  buttonRow: { flex: 1 },
  buttonText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  toastHost: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 10000, elevation: 10000 },
  toast: { width: '100%', maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingRight: 16, paddingLeft: 18, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', elevation: 8, shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  toastBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  toastText: { flex: 1, gap: 2 },
  toastTitle: { fontSize: 14, fontWeight: '600' },
  toastMessage: { fontSize: 13, lineHeight: 18 },
});
