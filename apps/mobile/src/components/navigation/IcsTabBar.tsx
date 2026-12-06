import { Text } from '../ui/Text';
import React, { useEffect, useRef, useState } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SurfacePressable as Pressable } from '../motion/SurfacePressable';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, BookOpen, LayoutDashboard, BarChart2, Megaphone, MoreHorizontal, Trophy } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import type { FloatingPillTabBarProps } from './FloatingPillTabBar';
import { useMoreMenu } from './MoreMenuDrawer';
import { useTheme } from '../../hooks/useTheme';
import { useAlertsStore } from '../../stores/alerts-store';
import { useAuthStore } from '../../stores/auth-store';
import { useFloatingTabBarHeight } from '../../lib/design-system';
import { icsInk, icsSeparator, tapHaptic } from '../../lib/ics-design';

const icons = { dashboard: LayoutDashboard, courses: BookOpen, analytics: BarChart2, grades: Trophy, alerts: Megaphone, more: MoreHorizontal };
export function IcsTabBar({ state, descriptors, emitter, navigateToTab }: FloatingPillTabBarProps) {
  const tabs: IcsTab[] = state.routes.flatMap((route, index) => {
    const options = descriptors[route.key].options;
    if (options.hidden || StyleSheet.flatten(options.tabBarItemStyle)?.display === 'none') return [];
    return [{
      name: route.name,
      label: options.title || route.name,
      selected: state.index === index,
      press: () => {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!event.defaultPrevented) navigateToTab(route.key);
      },
      longPress: () => emitter.emit({ type: 'tabLongPress', target: route.key }),
    }];
  });
  return <IcsNavigation tabs={tabs} />;
}

export function IcsCourseTabBar({ teacher }: { teacher: boolean }) {
  const router = useRouter();
  const role = teacher ? 'teacher' : 'student';
  const destinations = [
    ['dashboard', 'Dashboard'], ['courses', teacher ? 'Classes' : 'Courses'],
    teacher ? ['analytics', 'Analytics'] : ['grades', 'Grades'], ['alerts', teacher ? 'Alerts' : 'Notifications'], ['more', 'More'],
  ] as const;
  return <IcsNavigation tabs={destinations.map(([name, label]) => ({
    name, label, selected: name === 'courses',
    press: () => router.navigate(`/${role}/(tabs)/${name}`),
  }))} />;
}

type IcsTab = { name: string; label: string; selected: boolean; press: () => void; longPress?: () => void };

function IcsNavigation({ tabs }: { tabs: IcsTab[] }) {
  const { isIcsV2, toolsReturnFocus } = useMobilePresentation();
  const tabRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});
  const theme = useTheme(), insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { barHeight } = useFloatingTabBarHeight();
  const { openMenu, isOpen } = useMoreMenu();
  const unread = useAlertsStore(s => s.unreadCount), fetchUnread = useAlertsStore(s => s.fetchUnreadCount);
  const api = useAuthStore(s => s.api);
  useEffect(() => { void fetchUnread(api); }, [api, fetchUnread]);
  if (isIcsV2) return <FloatingNavigation tabs={tabs} tabRefs={tabRefs} unread={unread} isOpen={isOpen} openMenu={openMenu} toolsReturnFocus={toolsReturnFocus} />;
  return <View testID={isIcsV2 ? 'ics-tab-bar-v2' : undefined} style={[styles.bar, { backgroundColor: theme.colors.card, borderColor: theme.colors.border, paddingBottom: insets.bottom },
    isIcsV2 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: icsSeparator(theme.isDark), backgroundColor: theme.isDark ? '#121214' : '#FBFBFD' }]}>
    {tabs.map(({ name, label, selected, press, longPress }) => {
      const active = name === 'more' ? isOpen : !isOpen && selected;
      const color = active ? icsInk(theme.isDark) : isIcsV2 ? theme.colors.textMuted : theme.colors.textSecondary;
      const Icon = label === 'Notifications' ? Bell : icons[name as keyof typeof icons] || MoreHorizontal;
      return <Pressable key={name} ref={node => { tabRefs.current[name] = node; }} accessibilityRole="tab" accessibilityLabel={`${label} tab`} accessibilityHint={name === 'alerts' ? `${unread} unread notifications` : undefined} accessibilityState={{ selected: active }} style={[styles.tab, { minHeight: barHeight }, isIcsV2 && { gap: 3, paddingTop: 8, paddingBottom: 4 }]} onPress={() => {
        if (isIcsV2) tapHaptic('selection');
        if (name === 'more') { if (isIcsV2) toolsReturnFocus.current = tabRefs.current[name]; openMenu(); return; }
        press();
      }} onLongPress={longPress}>
        <View><Icon size={isIcsV2 ? 24 : 21} color={color} strokeWidth={isIcsV2 ? (active ? 2.3 : 1.8) : 1.7} />{name === 'alerts' && unread > 0 && <View style={[styles.badge, isIcsV2 && { backgroundColor: theme.isDark ? '#FF453A' : '#FF3B30', minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', top: -5, right: -10, paddingHorizontal: 4 }]}><Text style={[styles.badgeText, isIcsV2 && { fontSize: 11, fontWeight: '700', lineHeight: 14 }]}>{unread > 99 ? '99+' : unread}</Text></View>}</View>
        <Text numberOfLines={isIcsV2 ? 1 : undefined} adjustsFontSizeToFit={isIcsV2 || undefined} minimumFontScale={isIcsV2 ? 0.85 : undefined} maxFontSizeMultiplier={isIcsV2 ? 1.2 : undefined}
          style={[styles.label, { color }, isIcsV2 && { fontSize: width < 360 ? 10 : 11, lineHeight: 14, fontWeight: '500' }, label === 'Notifications' && width < 360 && styles.compactLabel, isIcsV2 && active && { fontWeight: '700' }]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}
const SPRING = { damping: 20, stiffness: 240, mass: 0.7 };
const UNDERLINE = 22;
const LIFT = 6;

/**
 * ICS v2: a rounded bar that floats a little above the bottom edge on the page
 * background, with a soft tinted capsule that springs to the selected tab.
 */
function FloatingNavigation({ tabs, tabRefs, unread, isOpen, openMenu, toolsReturnFocus }: {
  tabs: IcsTab[]; tabRefs: React.RefObject<Record<string, React.ComponentRef<typeof View> | null>>; unread: number;
  isOpen: boolean; openMenu: () => void; toolsReturnFocus: React.RefObject<unknown>;
}) {
  const theme = useTheme(), insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [rowWidth, setRowWidth] = useState(0);
  const activeIndex = tabs.findIndex(tab => tab.name === 'more' ? isOpen : !isOpen && tab.selected);
  const position = useSharedValue(Math.max(activeIndex, 0));
  const visible = useSharedValue(activeIndex >= 0 ? 1 : 0);
  useEffect(() => {
    if (activeIndex >= 0) position.value = reduced ? activeIndex : withSpring(activeIndex, SPRING);
    visible.value = reduced ? (activeIndex >= 0 ? 1 : 0) : withTiming(activeIndex >= 0 ? 1 : 0, { duration: 160 });
  }, [activeIndex, reduced, position, visible]);
  const slot = tabs.length ? rowWidth / tabs.length : 0;
  const underline = useAnimatedStyle(() => ({ opacity: visible.value, transform: [{ translateX: position.value * slot + (slot - UNDERLINE) / 2 }] }), [slot]);
  const accent = icsInk(theme.isDark);

  // Floats over the content: nothing is painted around the pill.
  return <View testID="ics-tab-bar-v2" pointerEvents="box-none" style={[floating.wrap, { paddingBottom: Math.max(insets.bottom, 10) + LIFT }]}>
    <View style={[floating.bar, { backgroundColor: theme.isDark ? '#1C1C1E' : '#FFFFFF', borderColor: theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)' }]}
      onLayout={e => setRowWidth(e.nativeEvent.layout.width - 12)}>
      {rowWidth > 0 && <Animated.View pointerEvents="none" style={[floating.underline, { backgroundColor: accent }, underline]} />}
      {tabs.map(({ name, label, selected, press, longPress }, index) => {
        const active = index === activeIndex;
        const color = active ? accent : theme.colors.textMuted;
        const Icon = label === 'Notifications' ? Bell : icons[name as keyof typeof icons] || MoreHorizontal;
        return <Pressable key={name} ref={node => { tabRefs.current[name] = node; }} accessibilityRole="tab" accessibilityLabel={`${label} tab`}
          accessibilityHint={name === 'alerts' ? `${unread} unread notifications` : undefined} accessibilityState={{ selected: active }}
          style={floating.tab} onPress={() => {
            tapHaptic('selection');
            if (name === 'more') { toolsReturnFocus.current = tabRefs.current[name]; openMenu(); return; }
            press();
          }} onLongPress={longPress}>
          <View>
            <Icon size={22} color={color} strokeWidth={active ? 2.3 : 1.8} />
            {name === 'alerts' && unread > 0 && <View style={[floating.badge, { backgroundColor: theme.isDark ? '#FF453A' : '#FF3B30', borderColor: theme.isDark ? '#1C1C1E' : '#FFFFFF' }]}>
              <Text style={floating.badgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>}
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2}
            style={[floating.label, { color, fontSize: width < 360 ? 10 : 11, fontWeight: active ? '700' : '500' }]}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const floating = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, backgroundColor: 'transparent' },
  bar: {
    flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  underline: { position: 'absolute', left: 6, bottom: 7, width: UNDERLINE, height: 3, borderRadius: 2 },
  tab: { flex: 1, minWidth: 48, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3, paddingBottom: 4 },
  label: { lineHeight: 14, textAlign: 'center' },
  badge: { position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', lineHeight: 12 },
});

const styles = StyleSheet.create({
  bar: { flexShrink: 0, borderTopWidth: 1, flexDirection: 'row' },
  tab: { flex: 1, minWidth: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6 },
  label: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  compactLabel: { fontSize: 10 },
  badge: { position: 'absolute', top: -6, right: -12, backgroundColor: '#B42318', borderRadius: 8, paddingHorizontal: 3 },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 14 },
});
