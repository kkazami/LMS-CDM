import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Image, Platform, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, LogOut, Moon, UserRound, type LucideIcon } from 'lucide-react-native';
import { GroupedSection, ListRow } from '../ui/GroupedList';
import { icsInk, icsTint, icsType } from '../../lib/ics-design';
import { Text } from '../ui/Text';
import { SheetModal, SheetDragHandle } from '../ui/SheetModal';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';
import { useThemeStore } from '../../stores/theme-store';
import { useReducedMotion } from '../../lib/design-system';
import type { MoreMenuContextType } from './MoreMenuDrawer';
import { API_BASE_URL } from '../../lib/constants';
import { courseCoverSource } from '../../lib/course-cover';

type Item = { icon: LucideIcon; title: string; description?: string; route: string };
function focus(target: React.ComponentRef<typeof View> | null) {
  if (!target) return;
  if (Platform.OS === 'web') target.focus();
  else { const handle = findNodeHandle(target); if (handle) AccessibilityInfo.setAccessibilityFocus(handle); }
}

export function IcsToolsMenu({ children, teacher, groups, context: Context }: {
  children: React.ReactNode; teacher: boolean; groups: { title: string; items: Item[] }[]; context: React.Context<MoreMenuContextType>;
}) {
  const theme = useTheme(), router = useRouter(), insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { toolsReturnFocus } = useMobilePresentation();
  const reduced = useReducedMotion();
  const [isOpen, setOpen] = useState(false);
  const user = useAuthStore(s => s.user), logout = useAuthStore(s => s.logout);
  const toggleTheme = useThemeStore(s => s.toggleTheme);
  const title = useRef<Text>(null);
  const restoreFocus = useRef(true);
  const wasOpen = useRef(false);
  const accent = icsInk(theme.isDark);
  const tint = icsTint(theme.isDark);
  // The same photo the header shows (private uploads need the session token).
  const token = useAuthStore(s => s.token);
  const avatar = courseCoverSource(user?.avatarUrl, API_BASE_URL, token);
  const initials = (user?.name || '').split(/\s+/).filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase();
  useEffect(() => {
    const closed = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!closed || !restoreFocus.current) return;
    const target = toolsReturnFocus.current;
    const timer = setTimeout(() => { if (restoreFocus.current && target === toolsReturnFocus.current) focus(target); }, reduced ? 0 : 240);
    return () => clearTimeout(timer);
  }, [isOpen, reduced, toolsReturnFocus]);
  // Stable so screens that open the menu from an effect (More tab) don't re-run it on every render.
  const open = useCallback(() => { restoreFocus.current = true; setOpen(true); }, []);
  const close = useCallback(() => setOpen(false), []);
  function navigate(route: string) { restoreFocus.current = false; close(); router.navigate(route as never); }
  function leave() { restoreFocus.current = false; close(); void logout(); router.replace('/(auth)/login'); }
  return <Context.Provider value={{ isOpen, openMenu: open, closeMenu: close, toggleMenu: () => { if (isOpen) close(); else open(); } }}>
    <View style={{ flex: 1 }} accessibilityElementsHidden={isOpen} importantForAccessibility={isOpen ? 'no-hide-descendants' : 'auto'}>{children}</View>
    <SheetModal visible={isOpen} onClose={close} onShow={() => focus(title.current)} closeAccessibilityLabel="Close tools menu">
        <View testID="ics-tools-sheet-v2" accessibilityViewIsModal onAccessibilityEscape={close}
          style={[styles.sheet, { backgroundColor: theme.colors.background, maxHeight: height - insets.top - 12, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <SheetDragHandle>
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
          <View style={styles.header}>
            <Text ref={title} accessible accessibilityRole="header" style={[icsType.title, { color: theme.colors.text, flex: 1 }]}>{teacher ? 'Instructor tools' : 'Your learning space'}</Text>
            <SurfacePressable accessibilityRole="button" accessibilityLabel="Close tools menu" onPress={close} hitSlop={10} style={styles.done}>
              <Text style={[icsType.headline, { color: accent }]}>Done</Text>
            </SurfacePressable>
          </View>
          </SheetDragHandle>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <GroupedSection>
              <SurfacePressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => navigate(teacher ? '/teacher/account' : '/student/account')}
                style={({ pressed }) => [styles.profile, pressed && { backgroundColor: theme.colors.cardSecondary }]}>
                <View style={[styles.avatar, { backgroundColor: tint }]}>
                  {avatar ? <Image source={avatar} style={styles.avatarImage} accessibilityIgnoresInvertColors /> : initials ? <Text style={[styles.initials, { color: accent }]}>{initials}</Text> : <UserRound size={24} color={accent} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[icsType.headline, { color: theme.colors.text }]}>{user?.name}</Text>
                  <Text numberOfLines={1} style={[icsType.footnote, { color: theme.colors.textSecondary }]}>{teacher ? 'Instructor' : 'Student'} · Institute of Computing Studies</Text>
                </View>
                <ChevronRight size={18} color={theme.colors.textMuted} aria-hidden />
              </SurfacePressable>
              <ListRow
                title="Dark appearance"
                icon={Moon}
                accessory={<Switch accessibilityLabel="Dark appearance" value={theme.isDark} onValueChange={() => { void toggleTheme(); }}
                  trackColor={{ false: theme.colors.border, true: theme.colors.primary }} thumbColor="#FFFFFF" />}
              />
            </GroupedSection>
            {groups.map(group => (
              <GroupedSection key={group.title} title={group.title}>
                {group.items.map(item => (
                  <ListRow key={item.title} title={item.title} icon={item.icon} accessibilityHint={item.description} onPress={() => navigate(item.route)} />
                ))}
              </GroupedSection>
            ))}
            <GroupedSection>
              <SurfacePressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={leave}
                style={({ pressed }) => [styles.signOut, pressed && { backgroundColor: theme.colors.cardSecondary }]}>
                <LogOut size={19} color={theme.colors.danger} aria-hidden />
                <Text style={[icsType.body, { color: theme.colors.danger, fontWeight: '600' }]}>Sign out</Text>
              </SurfacePressable>
            </GroupedSection>
          </ScrollView>
        </View>
    </SheetModal>
  </Context.Provider>;
}
const styles = StyleSheet.create({
  sheet: { width: '100%', flexShrink: 1, maxWidth: 640, alignSelf: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' },
  handle: { width: 36, height: 5, borderRadius: 3, marginTop: 6, alignSelf: 'center' },
  header: { paddingLeft: 20, paddingRight: 12, paddingTop: 10, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  done: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 8 },
  content: { paddingHorizontal: 16, paddingBottom: 8 },
  profile: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  initials: { fontSize: 18, fontWeight: '700' },
  signOut: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
