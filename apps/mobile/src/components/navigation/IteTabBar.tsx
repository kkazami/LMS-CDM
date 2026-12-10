import React, { useEffect, useRef, useState } from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart2,
  Bell,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  MoreHorizontal,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Text } from '../ui/Text';
import { SurfacePressable as Pressable } from '../motion/SurfacePressable';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import type { FloatingPillTabBarProps } from './FloatingPillTabBar';
import { useMoreMenu } from './MoreMenuDrawer';
import { useTheme } from '../../hooks/useTheme';
import { useAlertsStore } from '../../stores/alerts-store';
import { useAuthStore } from '../../stores/auth-store';
import { iteInk, tapHaptic } from '../../lib/ite-design';

const studentIcons = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  grades: GraduationCap,
  alerts: Bell,
  more: MoreHorizontal,
};

const teacherIcons = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  analytics: BarChart2,
  alerts: Bell,
  more: MoreHorizontal,
};

type IteTab = {
  name: string;
  label: string;
  selected: boolean;
  press: () => void;
  longPress?: () => void;
};

const SPRING = { damping: 20, stiffness: 240, mass: 0.7 };
const UNDERLINE = 22;
const LIFT = 6;

export function IteTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  role,
}: FloatingPillTabBarProps) {
  const tabs: IteTab[] = state.routes.flatMap((route, index) => {
    const options = descriptors[route.key].options;
    if (options.hidden || StyleSheet.flatten(options.tabBarItemStyle)?.display === 'none') {
      return [];
    }
    return [
      {
        name: route.name,
        label: options.title || route.name,
        selected: state.index === index,
        press: () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) navigateToTab(route.key);
        },
        longPress: () => emitter.emit({ type: 'tabLongPress', target: route.key }),
      },
    ];
  });
  return <IteFloatingNavigation tabs={tabs} teacher={role === 'TEACHER'} />;
}

export function IteCourseTabBar({ teacher }: { teacher: boolean }) {
  const router = useRouter();
  const role = teacher ? 'teacher' : 'student';
  const destinations = [
    ['dashboard', 'Dashboard'],
    ['courses', teacher ? 'Classes' : 'Courses'],
    teacher ? ['analytics', 'Analytics'] : ['grades', 'Grades'],
    ['alerts', 'Alerts'],
    ['more', 'More'],
  ] as const;

  return (
    <IteFloatingNavigation
      teacher={teacher}
      tabs={destinations.map(([name, label]) => ({
        name,
        label,
        selected: name === 'courses',
        press: () => router.navigate(`/${role}/(tabs)/${name}` as never),
      }))}
    />
  );
}

function IteFloatingNavigation({
  tabs,
  teacher,
}: {
  tabs: IteTab[];
  teacher: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { openMenu, isOpen } = useMoreMenu();
  const { toolsReturnFocus } = useMobilePresentation();
  const unread = useAlertsStore((s) => s.unreadCount);
  const fetchUnread = useAlertsStore((s) => s.fetchUnreadCount);
  const api = useAuthStore((s) => s.api);
  const tabRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});

  useEffect(() => {
    void fetchUnread(api);
  }, [api, fetchUnread]);

  const [rowWidth, setRowWidth] = useState(0);
  const activeIndex = tabs.findIndex((tab) =>
    tab.name === 'more' ? isOpen : !isOpen && tab.selected
  );
  const position = useSharedValue(Math.max(activeIndex, 0));
  const visible = useSharedValue(activeIndex >= 0 ? 1 : 0);

  useEffect(() => {
    if (activeIndex >= 0) {
      position.value = reduced ? activeIndex : withSpring(activeIndex, SPRING);
    }
    visible.value = reduced
      ? activeIndex >= 0
        ? 1
        : 0
      : withTiming(activeIndex >= 0 ? 1 : 0, { duration: 160 });
  }, [activeIndex, reduced, position, visible]);

  const slot = tabs.length ? rowWidth / tabs.length : 0;
  const underline = useAnimatedStyle(
    () => ({
      opacity: visible.value,
      transform: [{ translateX: position.value * slot + (slot - UNDERLINE) / 2 }],
    }),
    [slot]
  );

  const accent = iteInk(theme.isDark);
  const iconMap = teacher ? teacherIcons : studentIcons;

  return (
    <View
      testID="ite-tab-bar"
      pointerEvents="box-none"
      style={[floating.wrap, { paddingBottom: Math.max(insets.bottom, 10) + LIFT }]}
    >
      <View
        style={[
          floating.bar,
          {
            backgroundColor: theme.isDark ? '#1C1C1E' : '#FFFFFF',
            borderColor: theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
          },
        ]}
        onLayout={(e) => setRowWidth(e.nativeEvent.layout.width - 12)}
      >
        {rowWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[floating.underline, { backgroundColor: accent }, underline]}
          />
        )}
        {tabs.map(({ name, label, press, longPress }, index) => {
          const active = index === activeIndex;
          const color = active ? accent : theme.colors.textMuted;
          const Icon = iconMap[name as keyof typeof iconMap] || MoreHorizontal;
          return (
            <Pressable
              key={name}
              ref={(node) => {
                tabRefs.current[name] = node;
              }}
              accessibilityRole="tab"
              accessibilityLabel={`${label} tab`}
              accessibilityHint={
                name === 'alerts' ? `${unread} unread notifications` : undefined
              }
              accessibilityState={{ selected: active }}
              style={floating.tab}
              onPress={() => {
                tapHaptic('selection');
                if (name === 'more') {
                  toolsReturnFocus.current = tabRefs.current[name];
                  openMenu();
                  return;
                }
                press();
              }}
              onLongPress={longPress}
            >
              <View>
                <Icon size={22} color={color} strokeWidth={active ? 2.3 : 1.8} />
                {name === 'alerts' && unread > 0 && (
                  <View
                    style={[
                      floating.badge,
                      {
                        backgroundColor: theme.isDark ? '#FF453A' : '#FF3B30',
                        borderColor: theme.isDark ? '#1C1C1E' : '#FFFFFF',
                      },
                    ]}
                  >
                    <Text style={floating.badgeText}>
                      {unread > 99 ? '99+' : unread}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.2}
                style={[
                  floating.label,
                  {
                    color,
                    fontSize: width < 360 ? 10 : 11,
                    fontWeight: active ? '700' : '500',
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const floating = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    backgroundColor: 'transparent',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    borderRadius: 30,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  underline: {
    position: 'absolute',
    left: 6,
    bottom: 7,
    width: UNDERLINE,
    height: 3,
    borderRadius: 2,
  },
  tab: {
    flex: 1,
    minWidth: 48,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingBottom: 4,
  },
  label: {
    lineHeight: 14,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
});
