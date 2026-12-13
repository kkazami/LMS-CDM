import React, { useEffect, useRef } from 'react';
import Animated, {
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  BackHandler,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart2,
  Bell,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  MoreHorizontal,
  X,
  type LucideIcon,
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
import { useIteNavStore } from '../../stores/ite-nav-store';
import { iteInk, iteTint, tapHaptic } from '../../lib/ite-design';
import {
  ITE_NAV_CIRCLE_SIZE,
  ITE_NAV_LIFT,
  ITE_NAV_PILL_HEIGHT,
} from '../../lib/ite-nav-layout';

const studentIcons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  grades: GraduationCap,
  alerts: Bell,
  more: MoreHorizontal,
};

const teacherIcons: Record<string, LucideIcon> = {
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

const TAB_SPRING = { damping: 20, stiffness: 240, mass: 0.7, reduceMotion: ReduceMotion.System };
const EXPAND_SPRING = { damping: 18, stiffness: 220, mass: 0.75, reduceMotion: ReduceMotion.System };
const COLLAPSE_SPRING = { damping: 22, stiffness: 280, mass: 0.7, reduceMotion: ReduceMotion.System };
const UNDERLINE = 22;
const CLOSE_BUTTON_WIDTH = 44;
const CLOSE_SLOT_TOTAL = CLOSE_BUTTON_WIDTH + 6; // 44px touch target + hairline divider spacing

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

function IteExpandedTabSlot({
  tab,
  index,
  active,
  unread,
  accent,
  icon: Icon,
  isDark,
  textMuted,
  compact,
  progress,
  reduced,
  onRef,
  onSelect,
}: {
  tab: IteTab;
  index: number;
  active: boolean;
  unread: number;
  accent: string;
  icon: LucideIcon;
  isDark: boolean;
  textMuted: string;
  compact: boolean;
  progress: SharedValue<number>;
  reduced: boolean;
  onRef: (node: React.ComponentRef<typeof View> | null) => void;
  onSelect: () => void;
}) {
  const staggerStart = Math.min(0.42, 0.14 + index * 0.055);
  const staggerEnd = Math.min(1, staggerStart + 0.44);

  const itemAnimStyle = useAnimatedStyle(() => {
    const opacity = reduced
      ? progress.value > 0.5
        ? 1
        : 0
      : interpolate(
          progress.value,
          [staggerStart, staggerEnd],
          [0, 1],
          Extrapolation.CLAMP
        );
    const translateY = reduced
      ? 0
      : interpolate(
          progress.value,
          [staggerStart, staggerEnd],
          [6, 0],
          Extrapolation.CLAMP
        );
    return {
      opacity,
      transform: [{ translateY }],
    };
  }, [reduced, staggerEnd, staggerStart]);

  const color = active ? accent : textMuted;

  return (
    <Animated.View style={[floating.tabWrap, itemAnimStyle]}>
      <Pressable
        ref={onRef}
        accessibilityRole="tab"
        accessibilityLabel={`${tab.label} tab`}
        accessibilityHint={
          tab.name === 'alerts' ? `${unread} unread notifications` : undefined
        }
        accessibilityState={{ selected: active }}
        style={[floating.tab, compact && floating.tabCompact]}
        onPress={onSelect}
        onLongPress={tab.longPress}
      >
        <View>
          <Icon size={21} color={color} strokeWidth={active ? 2.3 : 1.8} />
          {tab.name === 'alerts' && unread > 0 && (
            <View
              style={[
                floating.badge,
                {
                  backgroundColor: isDark ? '#FF453A' : '#FF3B30',
                  borderColor: isDark ? '#1C1C1E' : '#FFFFFF',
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
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.15}
          style={[
            floating.label,
            {
              color,
              fontSize: compact ? 9.5 : 11,
              fontWeight: active ? '700' : '500',
            },
          ]}
        >
          {tab.label}
        </Text>
      </Pressable>
    </Animated.View>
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
  const expanded = useIteNavStore((s) => s.expanded);
  const dispatchNav = useIteNavStore((s) => s.dispatch);
  const tabRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});

  useEffect(() => {
    void fetchUnread(api);
  }, [api, fetchUnread]);

  // Collapse on Android hardware back button ONLY when expanded.
  useEffect(() => {
    if (Platform.OS !== 'android' || !expanded) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      return dispatchNav('androidBack');
    });
    return () => sub.remove();
  }, [dispatchNav, expanded]);

  const compact = width < 360;
  const horizontalMargin = compact ? 16 : 28;
  const expandedWidth = Math.max(
    ITE_NAV_CIRCLE_SIZE,
    Math.min(width - horizontalMargin, 520)
  );
  const tabsRowWidth = Math.max(0, expandedWidth - 12 - CLOSE_SLOT_TOTAL);

  const activeIndex = tabs.findIndex((tab) =>
    tab.name === 'more' ? isOpen : !isOpen && tab.selected
  );
  const safeActiveIndex = activeIndex >= 0 ? activeIndex : 0;

  const progress = useSharedValue(expanded ? 1 : 0);
  const position = useSharedValue(safeActiveIndex);
  const underlineVisible = useSharedValue(activeIndex >= 0 ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = expanded ? 1 : 0;
    } else {
      progress.value = withSpring(
        expanded ? 1 : 0,
        expanded ? EXPAND_SPRING : COLLAPSE_SPRING
      );
    }
  }, [expanded, progress, reduced]);

  useEffect(() => {
    if (activeIndex >= 0) {
      position.value = reduced ? activeIndex : withSpring(activeIndex, TAB_SPRING);
    }
    underlineVisible.value = reduced
      ? activeIndex >= 0
        ? 1
        : 0
      : withTiming(activeIndex >= 0 ? 1 : 0, { duration: 160 });
  }, [activeIndex, position, reduced, underlineVisible]);

  const slot = tabs.length ? tabsRowWidth / tabs.length : 0;

  const pillContainerStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      width: interpolate(
        p,
        [0, 1],
        [ITE_NAV_CIRCLE_SIZE, expandedWidth],
        Extrapolation.CLAMP
      ),
      height: interpolate(
        p,
        [0, 1],
        [ITE_NAV_CIRCLE_SIZE, ITE_NAV_PILL_HEIGHT],
        Extrapolation.CLAMP
      ),
      borderRadius: interpolate(
        p,
        [0, 1],
        [ITE_NAV_CIRCLE_SIZE / 2, 30],
        Extrapolation.CLAMP
      ),
    };
  }, [expandedWidth]);

  const circleIconStyle = useAnimatedStyle(() => ({
    opacity: reduced
      ? progress.value < 0.5
        ? 1
        : 0
      : interpolate(progress.value, [0, 0.28], [1, 0], Extrapolation.CLAMP),
    transform: [
      {
        scale: reduced
          ? 1
          : interpolate(progress.value, [0, 0.35], [1, 0.72], Extrapolation.CLAMP),
      },
    ],
  }), [reduced]);

  const closeBtnStyle = useAnimatedStyle(() => ({
    opacity: reduced
      ? progress.value > 0.5
        ? 1
        : 0
      : interpolate(progress.value, [0.45, 0.9], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        scale: reduced
          ? 1
          : interpolate(progress.value, [0.45, 0.9], [0.75, 1], Extrapolation.CLAMP),
      },
    ],
  }), [reduced]);

  const underlineStyle = useAnimatedStyle(
    () => ({
      opacity:
        underlineVisible.value *
        interpolate(progress.value, [0.55, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateX: position.value * slot + (slot - UNDERLINE) / 2 }],
    }),
    [slot]
  );

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const iconMap = teacher ? teacherIcons : studentIcons;
  const activeTab = tabs[safeActiveIndex] ?? tabs[0];
  const ActiveIcon =
    (activeTab ? iconMap[activeTab.name] : undefined) || LayoutDashboard;

  const surfaceBg = theme.isDark ? '#1C1C1E' : '#FFFFFF';
  const surfaceBorder = theme.isDark
    ? 'rgba(96, 165, 250, 0.24)'
    : 'rgba(29, 78, 216, 0.16)';
  const dividerColor = theme.isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(15, 23, 42, 0.1)';
  const bottomPadding = Math.max(insets.bottom, 10) + ITE_NAV_LIFT;

  return (
    <View
      testID="ite-tab-bar"
      pointerEvents="box-none"
      style={[floating.anchor, { paddingBottom: bottomPadding }]}
    >
      <Animated.View
        style={[
          floating.morphSurface,
          {
            backgroundColor: surfaceBg,
            borderColor: surfaceBorder,
          },
          pillContainerStyle,
        ]}
      >
        {/* Collapsed 56px Circle Button */}
        <Animated.View
          pointerEvents={expanded ? 'none' : 'auto'}
          accessibilityElementsHidden={expanded}
          importantForAccessibility={expanded ? 'no-hide-descendants' : 'yes'}
          style={[StyleSheet.absoluteFill, floating.circleCenter, circleIconStyle]}
        >
          <Pressable
            testID="ite-nav-circle-trigger"
            accessibilityRole="button"
            accessibilityLabel="Open navigation"
            accessibilityHint={
              unread > 0
                ? `${activeTab?.label || 'Active'} tab, ${unread} unread notifications`
                : `${activeTab?.label || 'Active'} tab`
            }
            accessibilityState={{ expanded: false }}
            onPress={() => {
              tapHaptic('selection');
              dispatchNav('toggle');
            }}
            style={floating.circleHit}
          >
            <View>
              <ActiveIcon size={24} color={accent} strokeWidth={2.2} />
              {unread > 0 && (
                <View
                  style={[
                    floating.circleBadge,
                    {
                      backgroundColor: theme.isDark ? '#FF453A' : '#FF3B30',
                      borderColor: surfaceBg,
                    },
                  ]}
                >
                  <Text style={floating.badgeText}>
                    {unread > 99 ? '99+' : unread}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        </Animated.View>

        {/* Expanded Full-Width Pill Tabs + Trailing Collapse Button */}
        <View
          pointerEvents={expanded ? 'auto' : 'none'}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'yes' : 'no-hide-descendants'}
          style={[floating.expandedRow, { width: expandedWidth }]}
        >
          <View style={floating.tabsContainer}>
            {tabsRowWidth > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[floating.underline, { backgroundColor: accent }, underlineStyle]}
              />
            )}
            {tabs.map((tab, index) => {
              const active = index === activeIndex;
              const Icon = iconMap[tab.name] || MoreHorizontal;
              return (
                <IteExpandedTabSlot
                  key={tab.name}
                  tab={tab}
                  index={index}
                  active={active}
                  unread={unread}
                  accent={accent}
                  icon={Icon}
                  isDark={theme.isDark}
                  textMuted={theme.colors.textMuted}
                  compact={compact}
                  progress={progress}
                  reduced={reduced}
                  onRef={(node) => {
                    tabRefs.current[tab.name] = node;
                  }}
                  onSelect={() => {
                    tapHaptic('selection');
                    dispatchNav('tabSelected');
                    if (tab.name === 'more') {
                      toolsReturnFocus.current = tabRefs.current[tab.name];
                      dispatchNav('moreSheetOpened');
                      openMenu();
                      return;
                    }
                    tab.press();
                  }}
                />
              );
            })}
          </View>

          <Animated.View style={[floating.closeWrap, closeBtnStyle]}>
            <View style={[floating.closeDivider, { backgroundColor: dividerColor }]} />
            <Pressable
              testID="ite-nav-collapse-button"
              accessibilityRole="button"
              accessibilityLabel="Close navigation"
              accessibilityState={{ expanded: true }}
              onPress={() => {
                tapHaptic('selection');
                dispatchNav('toggle');
              }}
              style={floating.closeHit}
            >
              <View style={[floating.closeCircle, { backgroundColor: tint }]}>
                <X size={18} color={accent} strokeWidth={2.4} aria-hidden />
              </View>
            </Pressable>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const floating = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
  },
  morphSurface: {
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 9,
  },
  circleCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleHit: {
    width: ITE_NAV_CIRCLE_SIZE,
    height: ITE_NAV_CIRCLE_SIZE,
    borderRadius: ITE_NAV_CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    height: ITE_NAV_PILL_HEIGHT,
  },
  tabsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: ITE_NAV_PILL_HEIGHT,
  },
  underline: {
    position: 'absolute',
    left: 0,
    bottom: 7,
    width: UNDERLINE,
    height: 3,
    borderRadius: 2,
  },
  tabWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tab: {
    width: '100%',
    minWidth: 44,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingBottom: 4,
  },
  tabCompact: {
    gap: 2,
    paddingHorizontal: 0,
  },
  label: {
    lineHeight: 13,
    textAlign: 'center',
  },
  closeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ITE_NAV_PILL_HEIGHT,
    paddingLeft: 2,
  },
  closeDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    marginRight: 3,
  },
  closeHit: {
    width: CLOSE_BUTTON_WIDTH,
    minWidth: 44,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBadge: {
    position: 'absolute',
    top: -7,
    right: -11,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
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
